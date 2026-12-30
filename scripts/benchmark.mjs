// Benchmark of the production build in a real Chrome window, with a virtual
// camera that streams a still portrait (optionally with simulated sensor noise).
//
// Usage (after `npm run build`):
//   node scripts/benchmark.mjs --chrome "<path to chrome>" --image portrait.jpg \
//     [--crop x,y,w,h] [--runs 5] [--seconds 24] [--avatar-seconds 15] [--out results.json]
//
// For each variant (clean image, image + noise) it opens a fresh browser profile
// (cold start: model files downloaded from the CDN), then reloads the page
// runs-1 times (warm start: files in the browser cache). On every run it reads
// the app's own performance meter (window.facemeshPerf) in the Face Mesh tab
// and in the 3D avatar tab, and records the landmarks for the stability analysis.

import http from 'http';
import os from 'os';
import path from 'path';
import { promises as fs } from 'fs';
import { fileURLToPath } from 'url';
import puppeteer from 'puppeteer-core';
import { EXERCISES, faceFrame, snapshot, averageSnapshots, measure, symmetry, percentile } from '../src/rehab/metrics.js';
import { WATCHED, watchedMovement, assessSynkinesis } from '../src/rehab/synkinesis.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WIDTH = 640, HEIGHT = 480, FPS = 30;
const NOISE_SIGMA = 3; // standard deviation of the simulated sensor noise, in 0-255 levels
const REST_S = 3, MOVE_S = 5; // timing of a rehabilitation session

function option(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// ---------- static server for build/ ----------

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain', '.svg': 'image/svg+xml' };

function serve(dir) {
  const server = http.createServer(async (req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    let file = path.join(dir, url);
    if (!file.startsWith(dir)) { res.writeHead(403).end(); return; }
    try {
      if ((await fs.stat(file)).isDirectory()) file = path.join(file, 'index.html');
    } catch { file = path.join(dir, 'index.html'); }
    try {
      const body = await fs.readFile(file);
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// ---------- virtual camera (Y4M video) ----------

async function loadPixels(browser, image, crop) {
  const page = await browser.newPage();
  const data = `data:image/jpeg;base64,${(await fs.readFile(image)).toString('base64')}`;
  const rgba = await page.evaluate(async (src, crop, width, height) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const [x, y, w, h] = crop || [0, 0, img.width, img.height];
    ctx.drawImage(img, x, y, w, h, 0, 0, width, height);
    return Array.from(ctx.getImageData(0, 0, width, height).data);
  }, data, crop, WIDTH, HEIGHT);
  await page.close();
  return Uint8ClampedArray.from(rgba);
}

function gaussian() {
  let u = 0;
  while (u === 0) u = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
}

function toI420(rgba) {
  const y = Buffer.alloc(WIDTH * HEIGHT), u = Buffer.alloc(WIDTH * HEIGHT / 4), v = Buffer.alloc(WIDTH * HEIGHT / 4);
  for (let row = 0; row < HEIGHT; row++) {
    for (let col = 0; col < WIDTH; col++) {
      const i = (row * WIDTH + col) * 4;
      y[row * WIDTH + col] = Math.round(0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]);
    }
  }
  for (let row = 0; row < HEIGHT; row += 2) {
    for (let col = 0; col < WIDTH; col += 2) {
      let r = 0, g = 0, b = 0;
      for (const [dr, dc] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
        const i = ((row + dr) * WIDTH + col + dc) * 4;
        r += rgba[i] / 4; g += rgba[i + 1] / 4; b += rgba[i + 2] / 4;
      }
      const j = (row / 2) * (WIDTH / 2) + col / 2;
      u[j] = Math.max(0, Math.min(255, Math.round(128 - 0.168736 * r - 0.331264 * g + 0.5 * b)));
      v[j] = Math.max(0, Math.min(255, Math.round(128 + 0.5 * r - 0.418688 * g - 0.081312 * b)));
    }
  }
  return Buffer.concat([y, u, v]);
}

async function writeVideo(file, rgba, noisy, frames) {
  const parts = [Buffer.from(`YUV4MPEG2 W${WIDTH} H${HEIGHT} F${FPS}:1 Ip A1:1 C420jpeg\n`)];
  const clean = noisy ? null : toI420(rgba);
  for (let f = 0; f < frames; f++) {
    let frame = clean;
    if (noisy) {
      const copy = new Uint8ClampedArray(rgba);
      for (let i = 0; i < copy.length; i++) if (i % 4 !== 3) copy[i] = rgba[i] + NOISE_SIGMA * gaussian();
      frame = toI420(copy);
    }
    parts.push(Buffer.from('FRAME\n'), frame);
  }
  await fs.writeFile(file, Buffer.concat(parts));
}

// ---------- measurement ----------

async function waitForModel(page, timeout = 120000) {
  await page.waitForFunction(() => window.facemeshPerf && window.facemeshPerf.initMs !== null, { timeout, polling: 200 });
  return page.evaluate(() => window.facemeshPerf.initMs);
}

async function sample(page, seconds, record) {
  await sleep(2000); // let the loop settle after initialization
  await page.evaluate(rec => {
    window.facemeshPerf.reset();
    window.facemeshPerf.recording = rec ? [] : null;
  }, record);
  await sleep(seconds * 1000);
  return page.evaluate(() => {
    const p = window.facemeshPerf;
    const times = p.resultTimes;
    const result = { summary: p.summary(), recording: p.recording, frames: times.length,
      spanMs: times.length > 1 ? times[times.length - 1] - times[0] : 0,
      longestGapMs: times.slice(1).reduce((gap, t, i) => Math.max(gap, t - times[i]), 0) };
    p.recording = null;
    return result;
  });
}

async function clickTab(page, label) {
  await page.evaluate(text => {
    // Forget the previous model so waitForModel() waits for the new tab's model.
    window.facemeshPerf.createdAt = null;
    window.facemeshPerf.initMs = null;
    const button = [...document.querySelectorAll('nav button')].find(b => b.textContent.trim() === text);
    button.click();
  }, label);
}

async function runVariant(chrome, url, video, runs, seconds, avatarSeconds) {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'facemesh-bench-'));
  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: false,
    userDataDir: profile,
    defaultViewport: null,
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-video-capture=${video}`,
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--window-size=1280,1000',
      '--no-first-run',
      '--no-default-browser-check',
    ],
  });
  const results = { browser: await browser.version(), runs: [], retries: [] };
  try {
    let page = (await browser.pages())[0] || await browser.newPage();
    for (let run = 0, attempt = 0; run < runs; run++) {
      try {
        if (run === 0 || attempt > 0) await page.goto(url);
        else await page.reload();
      } catch (error) {
        throw new Error(`Could not load the app: ${error.message}`);
      }
      try {
        await page.bringToFront();
        const initMs = await waitForModel(page);
        if (run === 0) {
          results.webgl = await page.evaluate(() => {
            const gl = document.createElement('canvas').getContext('webgl');
            const info = gl && gl.getExtension('WEBGL_debug_renderer_info');
            return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown';
          });
        }
        const mesh = await sample(page, seconds, true);
        await clickTab(page, '3D avatar');
        const avatarInitMs = await waitForModel(page);
        const avatar = await sample(page, avatarSeconds, false);
        results.runs.push({ cold: run === 0, initMs, mesh, avatarInitMs, avatar });
        console.log(`  run ${run + 1}/${runs}${run === 0 ? ' (cold)' : ''}: init ${(initMs / 1000).toFixed(2)} s, `
          + `mesh ${mesh.summary.fps.toFixed(1)} FPS / ${mesh.summary.latency.mean.toFixed(1)} ms, `
          + `avatar ${avatar.summary.fps.toFixed(1)} FPS / ${avatar.summary.latency.mean.toFixed(1)} ms`);
        attempt = 0;
      } catch (error) {
        // A run can fail if the page is detached (window closed, tab crashed...).
        // Retry it in a new tab, at most twice, and keep a trace in the report.
        if (run === 0 || attempt >= 2) throw error;
        attempt++;
        results.retries.push({ run: run + 1, error: error.message });
        console.log(`  run ${run + 1}/${runs} failed (${error.message}), retrying in a new tab`);
        page = await browser.newPage();
        run--;
      }
    }
  } finally {
    await browser.close();
    await fs.rm(profile, { recursive: true, force: true }).catch(() => {});
  }
  return results;
}

// ---------- analysis ----------

const mean = values => values.reduce((s, v) => s + v, 0) / values.length;
const sd = values => { const m = mean(values); return Math.sqrt(mean(values.map(v => (v - m) ** 2))); };
const toLandmarks = points => points.map(([x, y, z]) => ({ x, y, z }));

/** Per-landmark standard deviation of the face-frame position, in eye-distance units. */
function jitter(recording) {
  const frames = recording.map(r => snapshot(faceFrame(toLandmarks(r.points), WIDTH / HEIGHT)));
  const perLandmark = frames[0].map((_, i) => {
    const us = frames.map(f => f[i].u), vs = frames.map(f => f[i].v);
    return Math.sqrt(sd(us) ** 2 + sd(vs) ** 2);
  });
  return { median: percentile(perLandmark, 0.5), p95: percentile(perLandmark, 0.95), max: Math.max(...perLandmark) };
}

/** Simulated rehabilitation sessions (3 s rest + 5 s "movement") on the still face. */
function trials(recording) {
  const out = [];
  const t0 = recording[0].t, end = recording[recording.length - 1].t;
  for (let start = t0; start + (REST_S + MOVE_S) * 1000 <= end; start += (REST_S + MOVE_S) * 1000) {
    const inWindow = (a, b) => recording.filter(r => r.t >= a && r.t < b)
      .map(r => faceFrame(toLandmarks(r.points), WIDTH / HEIGHT));
    const restFrames = inWindow(start, start + REST_S * 1000);
    const moveFrames = inWindow(start + REST_S * 1000, start + (REST_S + MOVE_S) * 1000);
    const rest = averageSnapshots(restFrames.map(f => snapshot(f)));
    const trial = {};
    for (const exercise of EXERCISES) {
      const m = moveFrames.map(f => measure(exercise, rest, f));
      const left = percentile(m.map(x => x.left), 0.9), right = percentile(m.map(x => x.right), 0.9);
      const w = moveFrames.map(f => watchedMovement(WATCHED[exercise.id], rest, f));
      trial[exercise.id] = {
        left, right, threshold: exercise.threshold, ...symmetry(exercise, { left, right }),
        synkinesis: assessSynkinesis(WATCHED[exercise.id], {
          left: percentile(w.map(x => x.left), 0.9), right: percentile(w.map(x => x.right), 0.9),
        }),
      };
    }
    out.push(trial);
  }
  return out;
}

function analyse(variant) {
  const warm = variant.runs.filter(r => !r.cold);
  const all = variant.runs;
  const stat = values => ({ mean: mean(values), sd: sd(values), min: Math.min(...values), max: Math.max(...values) });
  const allTrials = all.flatMap(r => trials(r.mesh.recording));
  const exercises = Object.fromEntries(EXERCISES.map(e => {
    const t = allTrials.map(x => x[e.id]);
    return [e.id, {
      threshold: e.threshold,
      maxAmplitude: Math.max(...t.flatMap(x => [x.left, x.right])),
      meanAmplitude: mean(t.flatMap(x => [x.left, x.right])),
      insufficient: t.filter(x => x.status === 'insufficient').length,
      synkinesisFlags: t.filter(x => x.synkinesis.side).length,
      maxWatched: Math.max(...t.flatMap(x => [x.synkinesis.left, x.synkinesis.right])),
      trials: t.length,
    }];
  }));
  const jitters = all.map(r => jitter(r.mesh.recording));
  return {
    initColdMs: variant.runs.find(r => r.cold).initMs,
    initWarmMs: stat(warm.map(r => r.initMs)),
    avatarInitMs: stat(all.map(r => r.avatarInitMs)),
    meshFps: stat(all.map(r => r.mesh.summary.fps)),
    meshLatency: {
      mean: stat(all.map(r => r.mesh.summary.latency.mean)),
      median: stat(all.map(r => r.mesh.summary.latency.median)),
      p95: stat(all.map(r => r.mesh.summary.latency.p95)),
    },
    avatarFps: stat(all.map(r => r.avatar.summary.fps)),
    avatarLatency: { mean: stat(all.map(r => r.avatar.summary.latency.mean)), p95: stat(all.map(r => r.avatar.summary.latency.p95)) },
    framesPerRun: stat(all.map(r => r.mesh.frames)),
    jitter: { median: stat(jitters.map(j => j.median)), p95: stat(jitters.map(j => j.p95)), max: Math.max(...jitters.map(j => j.max)) },
    exercises,
    retries: variant.retries,
    runs: all.map(r => ({
      cold: r.cold, initMs: r.initMs, avatarInitMs: r.avatarInitMs,
      mesh: { fps: r.mesh.summary.fps, latencyMean: r.mesh.summary.latency.mean, latencyP95: r.mesh.summary.latency.p95,
        frames: r.mesh.frames, spanMs: r.mesh.spanMs, longestGapMs: r.mesh.longestGapMs },
      avatar: { fps: r.avatar.summary.fps, latencyMean: r.avatar.summary.latency.mean, frames: r.avatar.frames,
        spanMs: r.avatar.spanMs, longestGapMs: r.avatar.longestGapMs },
    })),
  };
}

// ---------- main ----------

async function main() {
  const chrome = option('chrome');
  const image = option('image');
  if (!chrome || !image) {
    console.error('Usage: node scripts/benchmark.mjs --chrome <chrome.exe> --image <portrait.jpg> [--crop x,y,w,h] [--runs 5] [--seconds 24] [--avatar-seconds 15] [--out results.json]');
    process.exit(1);
  }
  const crop = option('crop') ? option('crop').split(',').map(Number) : null;
  const runs = Number(option('runs', 5));
  const seconds = Number(option('seconds', 24));
  const avatarSeconds = Number(option('avatar-seconds', 15));
  const out = option('out', path.join(os.tmpdir(), 'facemesh-benchmark.json'));

  const server = await serve(path.join(ROOT, 'build'));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'facemesh-video-'));
  try {
    const helper = await puppeteer.launch({ executablePath: chrome, headless: true });
    const rgba = await loadPixels(helper, image, crop);
    await helper.close();
    const videos = { clean: path.join(work, 'clean.y4m'), noisy: path.join(work, 'noisy.y4m') };
    await writeVideo(videos.clean, rgba, false, FPS);
    await writeVideo(videos.noisy, rgba, true, 2 * FPS);

    const report = {
      date: new Date().toISOString(),
      machine: {
        cpu: os.cpus()[0].model.trim(), threads: os.cpus().length,
        ramGB: Math.round(os.totalmem() / 2 ** 30), os: `${os.type()} ${os.release()}`, node: process.version,
      },
      settings: { runs, seconds, avatarSeconds, crop, noiseSigma: NOISE_SIGMA, camera: `${WIDTH}x${HEIGHT} @ ${FPS} fps` },
      variants: {},
    };
    for (const [name, video] of Object.entries(videos)) {
      console.log(`Variant "${name}":`);
      const raw = await runVariant(chrome, url, video, runs, seconds, avatarSeconds);
      report.browser = raw.browser;
      report.webgl = raw.webgl;
      report.variants[name] = analyse(raw);
    }
    await fs.writeFile(out, JSON.stringify(report, null, 2));
    console.log(`\nResults written to ${out}`);
    console.log(JSON.stringify(report, null, 2));
  } finally {
    server.close();
    await fs.rm(work, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch(error => { console.error(error); process.exit(1); });

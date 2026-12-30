// Lightweight performance meter for the tracking loop.
//
// It measures:
// - initialization: time from creating the model to its first result (this
//   includes downloading and compiling the model files);
// - inference latency: duration of each model.send() call after the first one;
// - processed frames per second: results delivered per second.
//
// The meter is exposed as `window.facemeshPerf` so the benchmark script
// (scripts/benchmark.mjs) can read it. Nothing is sent anywhere.

const MAX_SAMPLES = 10000;
const RECENT = 60;

function stats(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const at = q => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  return { count: values.length, mean, median: at(0.5), p95: at(0.95), min: sorted[0], max: sorted[sorted.length - 1] };
}

function framesPerSecond(times) {
  if (times.length < 2) return null;
  return ((times.length - 1) * 1000) / (times[times.length - 1] - times[0]);
}

export function createPerfMeter(now = () => performance.now()) {
  const meter = {
    initMs: null,
    latencies: [],
    resultTimes: [],
    // Set to an array to record the landmarks of the first face on every result.
    recording: null,
    createdAt: null,

    /** Called when a new model is created. */
    start() {
      meter.createdAt = now();
      meter.initMs = null;
      meter.reset();
    },

    /** Clears the samples but keeps the initialization time. */
    reset() {
      meter.latencies = [];
      meter.resultTimes = [];
    },

    /** Duration of one model.send() call; the first call is the initialization. */
    inference(ms, first) {
      if (first) return;
      if (meter.latencies.length < MAX_SAMPLES) meter.latencies.push(ms);
    },

    /** Called on every model result. */
    result(faces) {
      const t = now();
      if (meter.initMs === null && meter.createdAt !== null) meter.initMs = t - meter.createdAt;
      if (meter.resultTimes.length < MAX_SAMPLES) meter.resultTimes.push(t);
      if (meter.recording && faces[0]) meter.recording.push({ t, points: faces[0].map(p => [p.x, p.y, p.z]) });
    },

    /** Statistics over all samples since the last reset. */
    summary() {
      return { initMs: meter.initMs, fps: framesPerSecond(meter.resultTimes), latency: stats(meter.latencies) };
    },

    /** Statistics over the most recent samples, for the live display. */
    recent() {
      return {
        initMs: meter.initMs,
        fps: framesPerSecond(meter.resultTimes.slice(-RECENT)),
        latency: stats(meter.latencies.slice(-RECENT)),
      };
    },
  };
  return meter;
}

export const perf = createPerfMeter();
if (typeof window !== 'undefined') window.facemeshPerf = perf;

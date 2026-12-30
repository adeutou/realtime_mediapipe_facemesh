/**
 * `timing(ms, first)` (optional) receives the duration of each model.send()
 * call; `first` is true for the first call, which includes initialization.
 */
export function track(video, model, draw, fail, timing) {
  let stopped = false;
  let sent = 0;
  let pending;
  let lastTime = -1;
  let handle;
  const native = typeof video.requestVideoFrameCallback === 'function';

  function schedule() {
    handle = native ? video.requestVideoFrameCallback(frame) : requestAnimationFrame(frame);
  }

  async function frame(_, metadata) {
    if (stopped) return;
    const time = metadata ? metadata.mediaTime : video.currentTime;
    if (!document.hidden && video.readyState >= 2 && time !== lastTime) {
      lastTime = time;
      try {
        const started = performance.now();
        pending = model.send({ image: video });
        await pending;
        if (timing && !stopped) timing(performance.now() - started, sent === 0);
        sent++;
      } catch (error) {
        if (!stopped) fail(error);
        return;
      }
    }
    // Only request the next available frame once the model is free.
    if (!stopped) schedule();
  }

  model.onResults(result => {
    if (!stopped) draw(result);
  });
  schedule();
  return () => {
    stopped = true;
    if (native) video.cancelVideoFrameCallback(handle);
    else cancelAnimationFrame(handle);
    Promise.resolve(pending).catch(() => {}).then(() => model.close()).catch(console.error);
  };
}

export function paint(ctx, faces, layers) {
  const {width, height} = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  for (const points of faces) {
    for (const [edges, color, weight] of layers) {
      ctx.beginPath();
      for (const [i, j] of edges) {
        const a = points[i], b = points[j];
        if (!a || !b) continue;
        ctx.moveTo(a.x * width, a.y * height);
        ctx.lineTo(b.x * width, b.y * height);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = weight;
      ctx.stroke();
    }
  }
}

/**
 * Draws landmarks as dots, in a single path per call. `indices` selects the
 * landmarks to draw (all of them when omitted).
 */
export function paintPoints(ctx, faces, { color, radius, indices }) {
  const { width, height } = ctx.canvas;
  ctx.beginPath();
  for (const points of faces) {
    for (const i of indices || points.keys()) {
      const p = points[i];
      if (!p) continue;
      const x = p.x * width, y = p.y * height;
      ctx.moveTo(x + radius, y);
      ctx.arc(x, y, radius, 0, 2 * Math.PI);
    }
  }
  ctx.fillStyle = color;
  ctx.fill();
}

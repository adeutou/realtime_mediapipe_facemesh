export function track(video, model, draw, fail) {
  let stopped = false;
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
        pending = model.send({ image: video });
        await pending;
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

// Progress chart drawn on a 2D canvas. Shared by the on-screen chart and the
// PDF export so both show exactly the same thing.
import { formatShortDate } from './format';

export const DARK = { surface: '#1f2229', grid: '#3a3f4b', text: '#c3c2b7', series: '#3987e5' };
export const LIGHT = { surface: '#ffffff', grid: '#e4e3df', text: '#52514e', series: '#2a78d6' };

const DAY = 24 * 60 * 60 * 1000;
const PAD = { left: 40, right: 14, top: 12, bottom: 24 };

/** points: [{ time, value }] sorted by time, value between 0 and 100. */
export function layoutChart(points, width, height) {
  let t0 = points.length ? points[0].time : Date.now();
  let t1 = points.length ? points[points.length - 1].time : t0;
  if (t1 - t0 < DAY) { t0 -= DAY; t1 += DAY; }
  const x = t => PAD.left + ((t - t0) / (t1 - t0)) * (width - PAD.left - PAD.right);
  const y = v => PAD.top + (1 - v / 100) * (height - PAD.top - PAD.bottom);
  return { t0, t1, x, y, positions: points.map(p => ({ ...p, px: x(p.time), py: y(p.value) })) };
}

export function drawProgressChart(ctx, width, height, points, theme, hoverIndex = -1) {
  const { t0, t1, y, positions } = layoutChart(points, width, height);
  ctx.fillStyle = theme.surface;
  ctx.fillRect(0, 0, width, height);

  ctx.font = '11px sans-serif';
  ctx.fillStyle = theme.text;
  ctx.strokeStyle = theme.grid;
  ctx.lineWidth = 1;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  for (const v of [0, 50, 100]) {
    const gy = Math.round(y(v)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(PAD.left, gy);
    ctx.lineTo(width - PAD.right, gy);
    ctx.stroke();
    ctx.fillText(`${v} %`, PAD.left - 6, gy);
  }
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillText(formatShortDate(t0), PAD.left, height - 6);
  ctx.textAlign = 'right';
  ctx.fillText(formatShortDate(t1), width - PAD.right, height - 6);

  if (positions.length > 1) {
    ctx.strokeStyle = theme.series;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    positions.forEach((p, i) => (i ? ctx.lineTo(p.px, p.py) : ctx.moveTo(p.px, p.py)));
    ctx.stroke();
  }
  positions.forEach((p, i) => {
    ctx.beginPath();
    ctx.arc(p.px, p.py, i === hoverIndex ? 6 : 4, 0, 2 * Math.PI);
    ctx.fillStyle = theme.series;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = theme.surface;
    ctx.stroke();
  });
}

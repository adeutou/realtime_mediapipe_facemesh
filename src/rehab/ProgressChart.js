import { useEffect, useRef, useState } from 'react';
import { drawProgressChart, layoutChart, DARK } from './chart';
import { formatDate, formatAmplitude } from './format';

const HEIGHT = 170;

/** sessions: scored sessions of one exercise, sorted by date. */
export default function ProgressChart({ sessions, label }) {
  const box = useRef(null);
  const canvas = useRef(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState(-1);
  const points = sessions.map(s => ({ time: Date.parse(s.date), value: s.index }));

  useEffect(() => {
    const element = box.current;
    const update = () => setWidth(element.clientWidth);
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = canvas.current;
    if (!width || !element) return;
    const scale = window.devicePixelRatio || 1;
    element.width = width * scale;
    element.height = HEIGHT * scale;
    const ctx = element.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawProgressChart(ctx, width, HEIGHT, points, DARK, hover);
  });

  const { positions } = layoutChart(points, width, HEIGHT);
  const onMove = event => {
    const x = event.clientX - canvas.current.getBoundingClientRect().left;
    let best = -1, distance = Infinity;
    positions.forEach((p, i) => {
      const d = Math.abs(p.px - x);
      if (d < distance) { best = i; distance = d; }
    });
    setHover(distance < 40 ? best : -1);
  };
  const active = hover >= 0 ? sessions[hover] : null;

  return (
    <div className="chart" ref={box}>
      <canvas ref={canvas} style={{ width: '100%', height: HEIGHT }}
        role="img" aria-label={`Évolution de l'indice de symétrie : ${label}`}
        onMouseMove={onMove} onMouseLeave={() => setHover(-1)} />
      {active && (
        <div className="tooltip" style={{
          left: Math.min(positions[hover].px, width - 150),
          top: Math.max(0, positions[hover].py - 70),
        }}>
          <strong>{active.index} %</strong>
          <span>{formatDate(active.date)}</span>
          <span>Gauche {formatAmplitude(active.left)} · Droite {formatAmplitude(active.right)}</span>
        </div>
      )}
    </div>
  );
}

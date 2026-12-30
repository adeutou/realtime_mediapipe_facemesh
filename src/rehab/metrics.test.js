import {
  EXERCISES, exerciseById, faceFrame, snapshot, averageSnapshots,
  poseChanged, measure, symmetry, percentile,
} from './metrics';
import { addSession, removeSession, clearHistory, loadHistory } from './history';

// A neutral face: eye corners 0.2 apart, nose bridge between them, every other
// landmark just below the nose bridge on the side it belongs to.
function neutralFace() {
  const points = Array.from({ length: 468 }, () => ({ x: 0.5, y: 0.55 }));
  for (const e of EXERCISES) {
    e.right.forEach(i => { points[i] = { x: 0.42, y: 0.55 }; });
    e.left.forEach(i => { points[i] = { x: 0.58, y: 0.55 }; });
  }
  points[33] = { x: 0.4, y: 0.45 };
  points[263] = { x: 0.6, y: 0.45 };
  points[168] = { x: 0.5, y: 0.45 };
  points[1] = { x: 0.5, y: 0.52 };
  return points;
}

const restOf = points => averageSnapshots([snapshot(faceFrame(points, 1))]);
const move = (points, indices, dx, dy = 0) => {
  const copy = points.map(p => ({ ...p }));
  indices.forEach(i => { copy[i] = { x: copy[i].x + dx, y: copy[i].y + dy }; });
  return copy;
};

test('measures each side against its own rest position, in eye-distance units', () => {
  const smile = exerciseById('smile');
  const face = neutralFace();
  const rest = restOf(face);
  const moved = move(move(face, smile.left, 0.02, -0.01), smile.right, -0.01);
  const m = measure(smile, rest, faceFrame(moved, 1));
  expect(m.left).toBeCloseTo(Math.hypot(0.02, 0.01) / 0.2);
  expect(m.right).toBeCloseTo(0.05);
  expect(symmetry(smile, m)).toEqual({ status: 'ok', index: 45, weaker: 'right' });
});

test('is unaffected by head roll and distance to the camera', () => {
  const frown = exerciseById('frown');
  const face = move(neutralFace(), frown.left, 0, -0.01);
  // Same face, twice as large and rotated by 30 degrees around the nose bridge.
  const a = Math.PI / 6;
  const transformed = face.map(({ x, y }) => {
    const dx = (x - 0.5) * 2, dy = (y - 0.45) * 2;
    return { x: 0.5 + dx * Math.cos(a) - dy * Math.sin(a), y: 0.45 + dx * Math.sin(a) + dy * Math.cos(a) };
  });
  // Rest measured on the upright face, movement on the rotated, larger one.
  const rest = restOf(neutralFace());
  const m = measure(frown, rest, faceFrame(transformed, 1));
  expect(m.left).toBeCloseTo(0.05);
  expect(m.right).toBeCloseTo(0);
});

test('reports insufficient movement instead of a false 100 %', () => {
  const smile = exerciseById('smile');
  expect(symmetry(smile, { left: 0.01, right: 0.01 })).toEqual({ status: 'insufficient', index: null, weaker: null });
  expect(symmetry(smile, { left: 0.1, right: 0.1 })).toEqual({ status: 'ok', index: 100, weaker: null });
});

test('cheeks only count the outward widening of the contour', () => {
  const cheeks = exerciseById('cheeks');
  const face = neutralFace();
  const rest = restOf(face);
  const puffed = move(move(face, cheeks.left, 0.01), cheeks.right, 0.01); // right side moves inward
  const m = measure(cheeks, rest, faceFrame(puffed, 1));
  expect(m.left).toBeCloseTo(0.05);
  expect(m.right).toBe(0);
});

test('detects a turned head', () => {
  const face = neutralFace();
  const rest = restOf(face);
  expect(poseChanged(rest, faceFrame(face, 1))).toBe(false);
  expect(poseChanged(rest, faceFrame(move(face, [1], 0.03), 1))).toBe(true);
});

test('percentile ignores isolated spikes', () => {
  const values = [...Array(19).fill(0.1), 5];
  expect(percentile(values, 0.9)).toBe(0.1);
  expect(percentile([], 0.9)).toBe(0);
});

test('history is stored locally and each session can be deleted', () => {
  localStorage.clear();
  let { list } = addSession([], { id: 'a' });
  ({ list } = addSession(list, { id: 'b' }));
  expect(loadHistory().map(s => s.id)).toEqual(['a', 'b']);
  ({ list } = removeSession(list, 'a'));
  expect(loadHistory().map(s => s.id)).toEqual(['b']);
  expect(clearHistory().list).toEqual([]);
  expect(loadHistory()).toEqual([]);
  localStorage.setItem('facemesh.rehab.history.v1', 'not json');
  expect(loadHistory()).toEqual([]);
});

// Regression tests for head rotation, on MediaPipe's canonical face.
//
// Before the 3D face frame, turning the head by only 3 degrees, without any
// facial movement, made the cheek measure report a one-sided puff 2.7 times
// above its threshold, and 15 degrees produced false 100 % indexes.

import {
  EXERCISES, exerciseById, faceFrame, snapshot, averageSnapshots, poseChanged, rotationBetween,
  measure, symmetry, MAX_HEAD_ROTATION_DEG,
} from './metrics';
import { WATCHED, watchedMovement } from './synkinesis';
import { mirrorPairs } from './asymmetry';
import { MIRROR_PAIRS } from './mirrorPairs';
import { CANONICAL_FACE } from './__fixtures__/canonicalFace';

const ASPECT = 4 / 3;
const SCALE = (0.4 * ASPECT) / 15; // face about 40 % of the image width
const centreZ = CANONICAL_FACE.reduce((sum, p) => sum + p[2], 0) / CANONICAL_FACE.length;
const rad = deg => (deg * Math.PI) / 180;

/** Canonical face (optionally deformed) rotated by yaw, pitch and roll, as MediaPipe landmarks. */
function landmarks({ yaw = 0, pitch = 0, roll = 0 } = {}, deform = vertices => vertices) {
  const [a, b, c] = [rad(yaw), rad(pitch), rad(roll)];
  return deform(CANONICAL_FACE.map(p => [...p])).map(([x, y, z]) => {
    z -= centreZ;
    const x1 = x * Math.cos(a) + z * Math.sin(a), z1 = -x * Math.sin(a) + z * Math.cos(a);
    const y1 = y * Math.cos(b) - z1 * Math.sin(b), z2 = y * Math.sin(b) + z1 * Math.cos(b);
    const x2 = x1 * Math.cos(c) - y1 * Math.sin(c), y2 = x1 * Math.sin(c) + y1 * Math.cos(c);
    return { x: (x2 * SCALE) / ASPECT + 0.5, y: 0.5 - y2 * SCALE, z: (-z2 * SCALE) / ASPECT };
  });
}

const frameOf = (pose, deform) => faceFrame(landmarks(pose, deform), ASPECT);
const rest = averageSnapshots([snapshot(frameOf())]);

const POSES = [
  { yaw: 3 }, { yaw: -5 }, { yaw: 10 }, { yaw: -12 }, { yaw: 15 },
  { pitch: 10 }, { pitch: -15 }, { roll: 15 }, { yaw: 10, pitch: 8 },
];

test.each(POSES)('a head rotation alone is not measured as facial movement (%o)', pose => {
  const frame = frameOf(pose);
  for (const exercise of EXERCISES) {
    const m = measure(exercise, rest, frame);
    expect(m.left).toBeLessThan(0.002);
    expect(m.right).toBeLessThan(0.002);
    expect(symmetry(exercise, m).status).toBe('insufficient');
    const w = watchedMovement(WATCHED[exercise.id], rest, frame);
    expect(Math.max(w.left, w.right)).toBeLessThan(0.01);
  }
});

test('a real movement is measured the same way whether the head is turned or not', () => {
  // Move the left mouth corners 0.5 cm outwards and 0.3 cm up, as in a smile.
  const smileLeft = vertices => {
    for (const i of exerciseById('smile').left) { vertices[i][0] += 0.5; vertices[i][1] += 0.3; }
    return vertices;
  };
  const smile = exerciseById('smile');
  const straight = measure(smile, rest, frameOf({}, smileLeft));
  const turned = measure(smile, rest, frameOf({ yaw: 12, pitch: 6 }, smileLeft));
  expect(straight.left).toBeGreaterThan(smile.threshold);
  expect(turned.left).toBeCloseTo(straight.left, 4);
  expect(turned.right).toBeLessThan(0.002);
});

test('frames are ignored once the head has rotated more than the limit', () => {
  expect(MAX_HEAD_ROTATION_DEG).toBe(15);
  expect(rotationBetween(rest.basis, frameOf({ yaw: 10 }).basis)).toBeCloseTo(10, 1);
  expect(rotationBetween(rest.basis, frameOf({ pitch: -12 }).basis)).toBeCloseTo(12, 1);
  expect(poseChanged(rest, frameOf({ yaw: 10 }))).toBe(false);
  expect(poseChanged(rest, frameOf({ yaw: 20 }))).toBe(true);
  expect(poseChanged(rest, frameOf({ pitch: 20 }))).toBe(true);
  expect(poseChanged(rest, frameOf({ roll: 20 }))).toBe(true);
});

test('the fixed mirror table matches the canonical face and pairs every landmark once', () => {
  expect(MIRROR_PAIRS).toEqual(mirrorPairs(rest));
  expect(MIRROR_PAIRS).toHaveLength(218);
  expect(new Set(MIRROR_PAIRS.map(([, l]) => l)).size).toBe(218);
  expect(MIRROR_PAIRS).toEqual(expect.arrayContaining([[33, 263], [61, 291], [93, 323], [70, 300]]));
});

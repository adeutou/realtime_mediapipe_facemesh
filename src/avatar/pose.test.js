import { avatarPositions, smoothTowards, triangleIndices } from './pose';
import { REGIONS, TRIANGLES } from './faceModel';

// A face in "avatar space" (X right, Y up, Z towards the camera): eye corners
// 0.2 apart, forehead above, chin below, a few other points.
function baseFace() {
  const points = Array.from({ length: 468 }, (_, i) => [((i % 7) - 3) * 0.03, ((i % 5) - 2) * 0.04, (i % 3) * 0.01]);
  points[33] = [-0.1, 0.05, 0];
  points[263] = [0.1, 0.05, 0];
  points[10] = [0, 0.2, 0.01];
  points[152] = [0, -0.2, 0.01];
  return points;
}

// Converts avatar-space points into MediaPipe landmarks for a 4:3 image.
const ASPECT = 4 / 3;
const toLandmarks = points => points.map(([x, y, z]) => ({ x: x / ASPECT + 0.5, y: 0.5 - y, z: -z / ASPECT }));

function rotate(points, yaw, roll) {
  return points.map(([x, y, z]) => {
    const x1 = x * Math.cos(yaw) + z * Math.sin(yaw), z1 = -x * Math.sin(yaw) + z * Math.cos(yaw);
    return [x1 * Math.cos(roll) - y * Math.sin(roll), x1 * Math.sin(roll) + y * Math.cos(roll), z1];
  });
}

const distance = (a, i, j) => Math.hypot(a[3 * i] - a[3 * j], a[3 * i + 1] - a[3 * j + 1], a[3 * i + 2] - a[3 * j + 2]);

test('centres the face and scales it to an eye distance of 1', () => {
  const p = avatarPositions(toLandmarks(baseFace()), ASPECT, { follow: true, mirror: false });
  expect(distance(p, 33, 263)).toBeCloseTo(1);
  let cx = 0, cy = 0;
  for (let i = 0; i < 468; i++) { cx += p[3 * i]; cy += p[3 * i + 1]; }
  expect(cx / 468).toBeCloseTo(0);
  expect(cy / 468).toBeCloseTo(0);
  expect(p[3 * 263]).toBeGreaterThan(p[3 * 33]); // left eye on the right of the image
});

test('expressions-only mode removes head rotation; follow mode keeps it', () => {
  const still = avatarPositions(toLandmarks(baseFace()), ASPECT, { follow: false, mirror: false });
  const turned = toLandmarks(rotate(baseFace(), 0.5, 0.3));
  const frontal = avatarPositions(turned, ASPECT, { follow: false, mirror: false });
  for (let i = 0; i < still.length; i++) expect(frontal[i]).toBeCloseTo(still[i], 5);
  const followed = avatarPositions(turned, ASPECT, { follow: true, mirror: false });
  expect(Math.abs(followed[3 * 33 + 1] - followed[3 * 263 + 1])).toBeGreaterThan(0.2); // eyes tilted
});

test('mirror mode flips left and right', () => {
  const plain = avatarPositions(toLandmarks(baseFace()), ASPECT, { mirror: false });
  const mirrored = avatarPositions(toLandmarks(baseFace()), ASPECT, { mirror: true });
  expect(mirrored[3 * 263]).toBeCloseTo(-plain[3 * 263]);
  expect(mirrored[3 * 263 + 1]).toBeCloseTo(plain[3 * 263 + 1]);
});

test('smoothing moves part of the way towards the target', () => {
  expect(Array.from(smoothTowards(new Float32Array([0, 10]), [10, 0], 0.6))).toEqual([6, 4]);
});

test('the face model covers all 468 landmarks with valid triangles', () => {
  const all = REGIONS.flatMap(r => TRIANGLES[r]);
  expect(all.length).toBe(898 * 3);
  expect(new Set(all).size).toBe(468);
  expect(Math.max(...all)).toBe(467);
  expect(REGIONS.map(r => TRIANGLES[r].length / 3)).toEqual([732, 108, 30, 28]);
});

test('mirroring reverses the winding of each triangle', () => {
  expect(Array.from(triangleIndices([1, 2, 3, 4, 5, 6], false))).toEqual([1, 2, 3, 4, 5, 6]);
  expect(Array.from(triangleIndices([1, 2, 3, 4, 5, 6], true))).toEqual([1, 3, 2, 4, 6, 5]);
});

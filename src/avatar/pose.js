// Converts MediaPipe landmarks into 3D vertex positions for the avatar.
//
// Landmarks come as x, y normalized to the image width and height, and z (depth)
// on roughly the same scale as x, smaller when closer to the camera. They are
// turned into an isotropic 3D space (X right, Y up, Z towards the camera),
// centred on the face and scaled so that the distance between the outer eye
// corners is 1. The avatar therefore keeps the same size and stays centred,
// whatever the distance to the camera.

const RIGHT_EYE_OUTER = 33;
const LEFT_EYE_OUTER = 263;
const FOREHEAD = 10;
const CHIN = 152;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = a => Math.sqrt(dot(a, a));
const normalize = a => { const l = length(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/**
 * Returns a Float32Array of x, y, z for every landmark.
 * - follow: keep the head rotation (true) or remove it so only the facial
 *   expression moves (false).
 * - mirror: flip left and right so the avatar behaves like a mirror.
 * `out` (optional) is reused to avoid allocating on every frame.
 */
export function avatarPositions(landmarks, aspect, { follow = true, mirror = true } = {}, out) {
  const n = landmarks.length;
  const result = out || new Float32Array(n * 3);
  const points = landmarks.map(p => [(p.x - 0.5) * aspect, 0.5 - p.y, -(p.z || 0) * aspect]);

  const centre = [0, 0, 0];
  for (const p of points) { centre[0] += p[0] / n; centre[1] += p[1] / n; centre[2] += p[2] / n; }

  const eyes = sub(points[LEFT_EYE_OUTER], points[RIGHT_EYE_OUTER]);
  const scale = length(eyes) || 1;
  const ex = normalize(eyes);
  const ez = normalize(cross(ex, sub(points[FOREHEAD], points[CHIN])));
  const ey = cross(ez, ex);

  points.forEach((p, i) => {
    const d = sub(p, centre);
    const q = follow ? d : [dot(d, ex), dot(d, ey), dot(d, ez)];
    result[3 * i] = (mirror ? -q[0] : q[0]) / scale;
    result[3 * i + 1] = q[1] / scale;
    result[3 * i + 2] = q[2] / scale;
  });
  return result;
}

/** Moves `current` a fraction of the way towards `target` (in place) to reduce jitter. */
export function smoothTowards(current, target, amount) {
  for (let i = 0; i < current.length; i++) current[i] += (target[i] - current[i]) * amount;
  return current;
}

/**
 * Index buffer for a list of counter-clockwise triangles. Mirroring flips the
 * handedness of the geometry, so the winding is reversed to keep the faces
 * pointing outwards.
 */
export function triangleIndices(triangles, mirror) {
  const result = new Uint16Array(triangles.length);
  for (let i = 0; i < triangles.length; i += 3) {
    result[i] = triangles[i];
    result[i + 1] = mirror ? triangles[i + 2] : triangles[i + 1];
    result[i + 2] = mirror ? triangles[i + 1] : triangles[i + 2];
  }
  return result;
}

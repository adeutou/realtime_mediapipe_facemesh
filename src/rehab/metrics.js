// Facial symmetry measures computed from MediaPipe Face Mesh landmarks.
//
// "Left" and "right" are the person's anatomical sides. In an unmirrored
// camera image the person's right side appears on the image's left.
//
// Every measure compares each side with its own position at rest, in a 3D
// face-aligned frame built from the landmarks' x, y and depth z: the origin is
// the nose bridge, the u axis runs from the right outer eye corner to the left
// one, the v axis from the forehead down to the chin, and distances are in
// units of the distance between the outer eye corners. Measures use the (u, v)
// coordinates in that frame, so turning, nodding or tilting the head and moving
// closer to the camera do not change them.

const RIGHT_EYE_OUTER = 33;
const LEFT_EYE_OUTER = 263;
const NOSE_BRIDGE = 168;
const FOREHEAD = 10;
const CHIN = 152;

export const EXERCISES = [
  {
    id: 'smile',
    label: 'Smile',
    instruction: 'Smile widely with your lips closed, and hold.',
    kind: 'displacement',
    // Outer and inner mouth corners.
    right: [61, 78],
    left: [291, 308],
    threshold: 0.04,
  },
  {
    id: 'frown',
    label: 'Frown',
    instruction: 'Frown, drawing your eyebrows together, and hold.',
    kind: 'displacement',
    // Upper eyebrow outline, outer to inner.
    right: [70, 63, 105, 66, 107],
    left: [300, 293, 334, 296, 336],
    threshold: 0.025,
  },
  {
    id: 'cheeks',
    label: 'Puff cheeks',
    instruction: 'Puff out your cheeks with your mouth closed, and hold.',
    kind: 'widening',
    // Face contour at cheek level. Only the visible widening of the contour is
    // measured: a webcam cannot see how much the cheek itself is inflated.
    right: [93, 132, 58, 172],
    left: [323, 361, 288, 397],
    threshold: 0.015,
  },
];

export const exerciseById = id => EXERCISES.find(e => e.id === id);

export const LANDMARK_COUNT = 468;

// Frames where the head has rotated more than this since the rest measurement
// are ignored: beyond it, landmarks on the far side of the face get less reliable.
export const MAX_HEAD_ROTATION_DEG = 15;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scaled = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const unit = a => scaled(a, 1 / (Math.sqrt(dot(a, a)) || 1));

/** Orthonormal head axes from the u axis and an approximate v axis. */
function axes(eyes, down) {
  const ex = unit(eyes);
  let ey = sub(down, scaled(ex, dot(down, ex)));
  // Without a usable forehead-chin direction, fall back to the image plane.
  if (dot(ey, ey) < 1e-12) ey = [-ex[1], ex[0], 0];
  ey = unit(ey);
  return { ex, ey, ez: cross(ex, ey) };
}

/**
 * Returns a function mapping a landmark index to face-frame coordinates {u, v}.
 * Landmarks are {x, y, z} as returned by MediaPipe (x, y normalized to the image
 * width and height, z on the same scale as x); a missing z counts as 0.
 * The function also carries the head orientation, as `basis`.
 */
export function faceFrame(points, aspect = 4 / 3) {
  const at = i => [points[i].x * aspect, points[i].y, (points[i].z || 0) * aspect];
  const r = at(RIGHT_EYE_OUTER), l = at(LEFT_EYE_OUTER), o = at(NOSE_BRIDGE);
  const eyes = sub(l, r);
  const scale = Math.sqrt(dot(eyes, eyes)) || 1;
  const basis = axes(eyes, sub(at(CHIN), at(FOREHEAD)));
  const frame = i => {
    const d = sub(at(i), o);
    return { u: dot(d, basis.ex) / scale, v: dot(d, basis.ey) / scale };
  };
  frame.basis = basis;
  return frame;
}

/** Face-frame coordinates of every landmark (index -> {u, v}), plus the head orientation. */
export function snapshot(frame, count = LANDMARK_COUNT) {
  const result = [];
  for (let i = 0; i < count; i++) result.push(frame(i));
  result.basis = frame.basis;
  return result;
}

/** Averages several snapshots into a single rest position (and rest head orientation). */
export function averageSnapshots(snapshots) {
  const result = [];
  for (let i = 0; i < snapshots[0].length; i++) {
    let u = 0, v = 0;
    for (const s of snapshots) { u += s[i].u; v += s[i].v; }
    result[i] = { u: u / snapshots.length, v: v / snapshots.length };
  }
  if (snapshots.every(s => s.basis)) {
    const sum = key => snapshots.reduce((acc, s) => [acc[0] + s.basis[key][0], acc[1] + s.basis[key][1], acc[2] + s.basis[key][2]], [0, 0, 0]);
    result.basis = axes(sum('ex'), sum('ey'));
  }
  return result;
}

/** Angle, in degrees, of the head rotation between two orientations. */
export function rotationBetween(a, b) {
  const trace = dot(a.ex, b.ex) + dot(a.ey, b.ey) + dot(a.ez, b.ez);
  return (Math.acos(Math.max(-1, Math.min(1, (trace - 1) / 2))) * 180) / Math.PI;
}

/** True when the head has turned, nodded or tilted too much since the rest measurement. */
export function poseChanged(rest, frame) {
  if (!rest.basis || !frame.basis) return false;
  return rotationBetween(rest.basis, frame.basis) > MAX_HEAD_ROTATION_DEG;
}

function sideMovement(exercise, indices, rest, frame) {
  let total = 0;
  for (const i of indices) {
    const now = frame(i), then = rest[i];
    total += exercise.kind === 'widening'
      ? Math.abs(now.u) - Math.abs(then.u)
      : Math.hypot(now.u - then.u, now.v - then.v);
  }
  return Math.max(0, total / indices.length);
}

/** Movement of each side relative to its own rest position. */
export function measure(exercise, rest, frame) {
  return {
    left: sideMovement(exercise, exercise.left, rest, frame),
    right: sideMovement(exercise, exercise.right, rest, frame),
  };
}

/**
 * Symmetry index: the weaker side's movement as a percentage of the stronger
 * side's. When neither side moves past the exercise threshold the index is not
 * computed, so that two motionless sides never score a false 100 %.
 */
export function symmetry(exercise, { left, right }) {
  const strongest = Math.max(left, right);
  if (strongest < exercise.threshold) return { status: 'insufficient', index: null, weaker: null };
  const index = Math.round((100 * Math.min(left, right)) / strongest);
  return { status: 'ok', index, weaker: index === 100 ? null : left < right ? 'left' : 'right' };
}

/** Value below which the given fraction of the samples fall (e.g. 0.9). */
export function percentile(values, fraction) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(fraction * sorted.length))];
}

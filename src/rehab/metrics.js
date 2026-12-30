// Facial symmetry measures computed from MediaPipe Face Mesh landmarks.
//
// "Left" and "right" are the person's anatomical sides. In an unmirrored
// camera image the person's right side appears on the image's left.
//
// Every measure compares each side with its own position at rest, in a
// face-aligned frame: the origin is the nose bridge, the x axis runs from the
// right outer eye corner to the left one, and distances are expressed in units
// of the distance between the outer eye corners. This removes the effect of
// head roll and of distance to the camera.

const RIGHT_EYE_OUTER = 33;
const LEFT_EYE_OUTER = 263;
const NOSE_BRIDGE = 168;
const NOSE_TIP = 1;

export const EXERCISES = [
  {
    id: 'smile',
    label: 'Sourire',
    instruction: 'Souriez largement, lèvres fermées, et tenez la position.',
    kind: 'displacement',
    // Outer and inner mouth corners.
    right: [61, 78],
    left: [291, 308],
    threshold: 0.04,
  },
  {
    id: 'frown',
    label: 'Froncer les sourcils',
    instruction: 'Froncez les sourcils en les rapprochant, et tenez la position.',
    kind: 'displacement',
    // Upper eyebrow outline, outer to inner.
    right: [70, 63, 105, 66, 107],
    left: [300, 293, 334, 296, 336],
    threshold: 0.025,
  },
  {
    id: 'cheeks',
    label: 'Gonfler les joues',
    instruction: 'Gonflez les joues, bouche fermée, et tenez la position.',
    kind: 'widening',
    // Face contour at cheek level. Only the visible widening of the contour is
    // measured: a webcam cannot see how much the cheek itself is inflated.
    right: [93, 132, 58, 172],
    left: [323, 361, 288, 397],
    threshold: 0.015,
  },
];

export const exerciseById = id => EXERCISES.find(e => e.id === id);

const TRACKED = [...new Set([NOSE_TIP, ...EXERCISES.flatMap(e => [...e.left, ...e.right])])];

// Maximum change of the nose tip position (in face-frame units) before the
// head is considered to have turned or tilted since the rest measurement.
const POSE_TOLERANCE = { u: 0.08, v: 0.12 };

/** Returns a function mapping a landmark index to face-frame coordinates {u, v}. */
export function faceFrame(points, aspect = 4 / 3) {
  const at = i => ({ x: points[i].x * aspect, y: points[i].y });
  const r = at(RIGHT_EYE_OUTER), l = at(LEFT_EYE_OUTER), o = at(NOSE_BRIDGE);
  const dx = l.x - r.x, dy = l.y - r.y;
  const scale = Math.hypot(dx, dy) || 1;
  const ex = dx / scale, ey = dy / scale;
  return i => {
    const q = at(i);
    const x = q.x - o.x, y = q.y - o.y;
    return { u: (x * ex + y * ey) / scale, v: (y * ex - x * ey) / scale };
  };
}

/** Face-frame coordinates of every landmark used by the exercises. */
export function snapshot(frame) {
  const result = {};
  for (const i of TRACKED) result[i] = frame(i);
  return result;
}

/** Averages several snapshots into a single rest position. */
export function averageSnapshots(snapshots) {
  const result = {};
  for (const i of TRACKED) {
    let u = 0, v = 0;
    for (const s of snapshots) { u += s[i].u; v += s[i].v; }
    result[i] = { u: u / snapshots.length, v: v / snapshots.length };
  }
  return result;
}

/** True when the head has turned or tilted too much since the rest measurement. */
export function poseChanged(rest, frame) {
  const now = frame(NOSE_TIP), then = rest[NOSE_TIP];
  return Math.abs(now.u - then.u) > POSE_TOLERANCE.u || Math.abs(now.v - then.v) > POSE_TOLERANCE.v;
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

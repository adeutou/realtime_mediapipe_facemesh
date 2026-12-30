// Detection of possible synkinesis: an involuntary movement of one part of the
// face while another part is moved on purpose (for example the eye narrowing
// while smiling). Each exercise watches a region that should stay still.
//
// This is a wellness indicator, not a diagnosis: the app only reports that a
// watched region moved clearly more on one side than on the other.

const EYES = {
  id: 'eyes',
  kind: 'closure',
  // Upper and lower eyelid, used to measure how open each eye is.
  right: [159, 145],
  left: [386, 374],
  // Eye contour, highlighted on the face when a movement is detected.
  outline: {
    right: [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246],
    left: [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466],
  },
};

const MOUTH = {
  id: 'mouth',
  kind: 'displacement',
  right: [61, 78],
  left: [291, 308],
  outline: { right: [61, 78, 146, 91, 185, 40], left: [291, 308, 375, 321, 409, 270] },
};

/** Region watched during each exercise. */
export const WATCHED = { smile: EYES, frown: MOUTH, cheeks: EYES };

/**
 * A side is flagged when its involuntary movement reaches `min` and exceeds the
 * other side by at least `gap`. Some eye narrowing during a wide smile is
 * normal on both sides, which is why the gap between sides matters.
 */
export const LIMITS = {
  closure: { min: 0.3, gap: 0.15 },        // share of the rest eye opening lost
  displacement: { min: 0.03, gap: 0.02 },  // eye-distance units
};

function distance(a, b) {
  return Math.hypot(a.u - b.u, a.v - b.v);
}

function sideMovement(region, indices, rest, frame) {
  if (region.kind === 'closure') {
    const [upper, lower] = indices;
    const open = distance(rest[upper], rest[lower]);
    if (open < 1e-6) return 0;
    return Math.max(0, 1 - distance(frame(upper), frame(lower)) / open);
  }
  let total = 0;
  for (const i of indices) total += distance(frame(i), rest[i]);
  return total / indices.length;
}

/** Involuntary movement of the watched region on each side, for one frame. */
export function watchedMovement(region, rest, frame) {
  return {
    left: sideMovement(region, region.left, rest, frame),
    right: sideMovement(region, region.right, rest, frame),
  };
}

export function assessSynkinesis(region, { left, right }) {
  const limit = LIMITS[region.kind];
  const strong = left >= right ? 'left' : 'right';
  const high = Math.max(left, right), low = Math.min(left, right);
  const side = high >= limit.min && high - low >= limit.gap ? strong : null;
  return { region: region.id, left, right, side };
}

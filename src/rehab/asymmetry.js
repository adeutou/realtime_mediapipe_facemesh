// Colour map of facial asymmetry.
//
// Every landmark on the right half of the face is paired with its mirror
// landmark on the left half (found once, from the rest position). During a
// movement, each landmark's displacement from rest is compared with its
// mirror's. The landmark that moves less is coloured by how much less it moves,
// so the zones that lag behind light up on the side that lags.

// Landmarks closer than this to the midline (in eye-distance units) are not paired.
const MIDLINE = 0.03;
// A mirror candidate further than this from the mirrored position is rejected.
const MAX_MIRROR_DISTANCE = 0.06;

/** Deficit bins: share of movement missing on the weaker side of a pair. */
export const DEFICIT_LEVELS = [
  { min: 0.7, color: '#e34948', label: 'Moves > 70 % less' },
  { min: 0.4, color: '#eb6834', label: 'Moves 40–70 % less' },
  { min: 0.15, color: '#eda100', label: 'Moves 15–40 % less' },
];

/**
 * Pairs each right-side landmark with the left-side landmark closest to its
 * mirror image (u -> -u). `rest` is an array of face-frame points {u, v}.
 * The app uses the fixed table MIRROR_PAIRS (mirrorPairs.js), computed with
 * this function from MediaPipe's symmetric canonical face.
 */
export function mirrorPairs(rest) {
  const left = [];
  rest.forEach((p, i) => { if (p.u > MIDLINE) left.push(i); });
  const pairs = [];
  rest.forEach((p, r) => {
    if (p.u >= -MIDLINE) return;
    let best = -1, distance = Infinity;
    for (const l of left) {
      const d = Math.hypot(rest[l].u + p.u, rest[l].v - p.v);
      if (d < distance) { best = l; distance = d; }
    }
    if (distance <= MAX_MIRROR_DISTANCE) pairs.push([r, best]);
  });
  return pairs;
}

/** Displacement of every landmark from its rest position. */
export function displacements(rest, current) {
  return rest.map((p, i) => Math.hypot(current[i].u - p.u, current[i].v - p.v));
}

/**
 * For each pair where at least one side moved more than `noise`, returns the
 * landmark that moved less and its deficit (0 = symmetric, 1 = did not move).
 */
export function asymmetryMap(pairs, moved, noise) {
  const result = [];
  for (const [r, l] of pairs) {
    const strongest = Math.max(moved[r], moved[l]);
    if (strongest < noise) continue;
    const weak = moved[r] < moved[l] ? r : l;
    result.push({ index: weak, deficit: 1 - moved[weak] / strongest });
  }
  return result;
}

export function levelOf(deficit) {
  return DEFICIT_LEVELS.find(level => deficit >= level.min) || null;
}

/** Draws the coloured landmarks over the mesh. `points` are the raw landmarks. */
export function paintAsymmetry(ctx, points, map) {
  const { width, height } = ctx.canvas;
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
  // Strongest deficits last, so they stay on top.
  for (const level of [...DEFICIT_LEVELS].reverse()) {
    ctx.fillStyle = level.color;
    for (const { index, deficit } of map) {
      if (levelOf(deficit) !== level) continue;
      const p = points[index];
      ctx.beginPath();
      ctx.arc(p.x * width, p.y * height, 3.5, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
    }
  }
}

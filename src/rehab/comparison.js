// Comparison of two sessions of the same exercise.

const DAY = 24 * 60 * 60 * 1000;

/** Orders two sessions chronologically and computes the changes from the first to the second. */
export function compareSessions(first, second) {
  const [a, b] = first.date <= second.date ? [first, second] : [second, first];
  const scored = a.status === 'ok' && b.status === 'ok';
  return {
    a,
    b,
    days: Math.round((Date.parse(b.date) - Date.parse(a.date)) / DAY),
    index: scored ? b.index - a.index : null,
    left: b.left - a.left,
    right: b.right - a.right,
  };
}

/** Default pair to compare: the oldest and the newest session. */
export function defaultPair(sessions) {
  if (sessions.length < 2) return null;
  const sorted = [...sessions].sort((x, y) => x.date.localeCompare(y.date));
  return [sorted[0].id, sorted[sorted.length - 1].id];
}

/** Signed change, ASCII only so it also prints in the PDF's standard fonts. */
export function formatDelta(value, digits = 1) {
  if (value === null || value === undefined) return '-';
  const rounded = Number(value.toFixed(digits));
  if (rounded === 0) return (0).toFixed(digits);
  return `${rounded > 0 ? '+' : '-'}${Math.abs(rounded).toFixed(digits)}`;
}

/** One-sentence summary of a comparison. */
export function comparisonSummary(c) {
  const period = c.days === 0 ? 'on the same day' : `over ${c.days} day${c.days > 1 ? 's' : ''}`;
  if (c.index === null) {
    return `At least one of the two sessions has insufficient movement, so the symmetry indexes cannot be compared (${period}).`;
  }
  if (c.index === 0) return `The symmetry index stayed at ${c.b.index} % ${period}.`;
  const direction = c.index > 0 ? 'rose' : 'fell';
  return `The symmetry index ${direction} from ${c.a.index} % to ${c.b.index} % (${formatDelta(c.index, 0)} points) ${period}.`;
}

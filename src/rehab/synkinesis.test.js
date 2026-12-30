import { WATCHED, watchedMovement, assessSynkinesis } from './synkinesis';
import { compareSessions, defaultPair, formatDelta, comparisonSummary } from './comparison';
import { synkinesisShort, synkinesisDetail } from './format';

// Rest position: both eyes open by 0.10, mouth corners in place.
function restPoints() {
  const rest = Array.from({ length: 468 }, () => ({ u: 0, v: 0 }));
  rest[159] = { u: -0.3, v: -0.05 }; rest[145] = { u: -0.3, v: 0.05 };
  rest[386] = { u: 0.3, v: -0.05 }; rest[374] = { u: 0.3, v: 0.05 };
  rest[61] = { u: -0.25, v: 0.6 }; rest[78] = { u: -0.2, v: 0.6 };
  rest[291] = { u: 0.25, v: 0.6 }; rest[308] = { u: 0.2, v: 0.6 };
  return rest;
}
const frameOf = points => i => points[i];

test('measures how much each eye closes compared with rest', () => {
  const now = restPoints();
  now[386] = { u: 0.3, v: -0.01 }; // left eye opening 0.10 -> 0.06
  now[159] = { u: -0.3, v: -0.04 }; // right eye opening 0.10 -> 0.09
  const m = watchedMovement(WATCHED.smile, restPoints(), frameOf(now));
  expect(m.left).toBeCloseTo(0.4);
  expect(m.right).toBeCloseTo(0.1);
  expect(assessSynkinesis(WATCHED.smile, m)).toMatchObject({ region: 'eyes', side: 'left' });
});

test('does not flag the normal, symmetric eye narrowing of a wide smile', () => {
  expect(assessSynkinesis(WATCHED.smile, { left: 0.35, right: 0.3 }).side).toBeNull();
  expect(assessSynkinesis(WATCHED.smile, { left: 0.2, right: 0.0 }).side).toBeNull();
});

test('measures mouth corner movement during the frown', () => {
  const now = restPoints();
  now[61] = { u: -0.25, v: 0.56 }; now[78] = { u: -0.2, v: 0.56 }; // right corners move 0.04
  const m = watchedMovement(WATCHED.frown, restPoints(), frameOf(now));
  expect(m.right).toBeCloseTo(0.04);
  expect(m.left).toBeCloseTo(0);
  const s = assessSynkinesis(WATCHED.frown, m);
  expect(s.side).toBe('right');
  expect(synkinesisShort({ synkinesis: s })).toBe('Right mouth corner moves');
  expect(synkinesisDetail({ synkinesis: s })).toBe('Right mouth corner moves 4.0 (left side: 0.0).');
});

test('describes associated movements, including sessions saved before the feature', () => {
  const eyes = { synkinesis: { region: 'eyes', left: 0.42, right: 0.08, side: 'left' } };
  expect(synkinesisShort(eyes)).toBe('Left eye narrows');
  expect(synkinesisDetail(eyes)).toBe('Left eye narrows by 42 % of its opening (right eye: 8 %).');
  expect(synkinesisShort({ synkinesis: { region: 'eyes', left: 0, right: 0, side: null } })).toBe('None');
  expect(synkinesisShort({})).toBe('-');
  expect(synkinesisDetail({})).toBe('');
});

const session = (id, date, index, left, right) =>
  ({ id, date, exercise: 'smile', status: index === null ? 'insufficient' : 'ok', index, left, right });

test('compares two sessions in chronological order', () => {
  const early = session('a', '2026-11-01T10:00:00.000Z', 50, 0.11, 0.055);
  const late = session('b', '2026-12-06T10:00:00.000Z', 81, 0.108, 0.088);
  const c = compareSessions(late, early);
  expect(c.a).toBe(early);
  expect(c.days).toBe(35);
  expect(c.index).toBe(31);
  expect(c.right).toBeCloseTo(0.033);
  expect(formatDelta(c.right * 100)).toBe('+3.3');
  expect(formatDelta(c.left * 100)).toBe('-0.2');
  expect(formatDelta(0.01)).toBe('0.0');
  expect(comparisonSummary(c)).toBe('The symmetry index rose from 50 % to 81 % (+31 points) over 35 days.');
});

test('does not compare indexes when a session has insufficient movement', () => {
  const c = compareSessions(session('a', '2026-11-01T10:00:00.000Z', null, 0.01, 0.01),
    session('b', '2026-11-01T18:00:00.000Z', 60, 0.1, 0.06));
  expect(c.index).toBeNull();
  expect(comparisonSummary(c)).toMatch(/cannot be compared \(on the same day\)/);
});

test('defaults to the oldest and newest sessions', () => {
  const list = [session('b', '2026-11-05', 60, 0, 0), session('a', '2026-11-01', 50, 0, 0), session('c', '2026-11-09', 70, 0, 0)];
  expect(defaultPair(list)).toEqual(['a', 'c']);
  expect(defaultPair(list.slice(0, 1))).toBeNull();
});

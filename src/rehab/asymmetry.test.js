import { mirrorPairs, displacements, asymmetryMap, levelOf, paintAsymmetry } from './asymmetry';

// Face-frame rest points: 0 and 1 mirror each other, 2 and 3 too, 4 is on the midline.
const rest = [
  { u: -0.3, v: 0.5 }, { u: 0.31, v: 0.5 },
  { u: -0.2, v: -0.1 }, { u: 0.2, v: -0.12 },
  { u: 0, v: 0.2 },
];

test('pairs each right-side landmark with its mirror on the left', () => {
  expect(mirrorPairs(rest)).toEqual([[0, 1], [2, 3]]);
});

test('rejects mirror candidates that are too far away', () => {
  expect(mirrorPairs([{ u: -0.3, v: 0.5 }, { u: 0.3, v: 0.9 }])).toEqual([]);
});

test('colours the side that moves less, by how much less it moves', () => {
  const current = rest.map(p => ({ ...p }));
  current[0] = { u: -0.3, v: 0.525 }; // right: 0.025
  current[1] = { u: 0.31, v: 0.6 };  // left: 0.10
  current[2] = { u: -0.2, v: -0.101 }; // both below noise
  const moved = displacements(rest, current);
  const map = asymmetryMap(mirrorPairs(rest), moved, 0.02);
  expect(map).toHaveLength(1);
  expect(map[0].index).toBe(0);
  expect(map[0].deficit).toBeCloseTo(0.75);
  expect(levelOf(map[0].deficit).label).toBe('Moves > 70 % less');
  expect(levelOf(0.5).label).toBe('Moves 40–70 % less');
  expect(levelOf(0.1)).toBeNull();
});

test('draws one dot per coloured landmark, nothing for symmetric ones', () => {
  const ctx = { canvas: { width: 640, height: 480 }, beginPath: jest.fn(), arc: jest.fn(), fill: jest.fn(), stroke: jest.fn() };
  const points = [{ x: 0.5, y: 0.5 }, { x: 0.25, y: 0.5 }];
  paintAsymmetry(ctx, points, [{ index: 0, deficit: 0.8 }, { index: 1, deficit: 0.05 }]);
  expect(ctx.arc).toHaveBeenCalledTimes(1);
  expect(ctx.arc).toHaveBeenCalledWith(320, 240, 3.5, 0, 2 * Math.PI);
});

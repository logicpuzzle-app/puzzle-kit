import { expect, it } from 'vitest';
import { faceMesh } from '../constraints/helpers/faceMesh';
import { polygonBoards, type PolygonFormat } from '../constraints/helpers/polygonBoards';
import { boardPlan } from '../rule-kit/boardPlan';
import { faceLayout, faceSample } from '../rule-kit/faceMesh';
import { collectionExchange } from '../rule-kit/ringProblem';
import type { Constraint } from '../rule-kit/sets';

const rules = (geometry: PolygonFormat): Constraint[] => [
  { type: 'tool', tool: 'ring-runs' },
  { type: 'rule', rule: { type: 'tapaBoard', geometry, grid: 'poly' } },
  { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
];

function blank(format: PolygonFormat, size: number) {
  const { side } = polygonBoards(format).find(d => d.size === size)!;
  const { active } = faceMesh(format, side, side);
  const sample = { h: side, w: side, cells: Array.from({ length: side * side }, (_, i) => active.has(i) ? null : 'unused') };
  const constraints = rules(format);
  const plan = boardPlan(constraints, sample);
  expect(plan?.ring).toBe(format);
  expect(plan?.sample).toEqual(sample);
  const { puzzle } = collectionExchange({ puzzle: sample, constraints }).payload;
  expect(faceSample(format, puzzle)).toEqual(sample);
  if (!('adj' in puzzle) || !puzzle.adj || !('poly' in puzzle) || !puzzle.poly) throw Error('Missing geometry');
  return { sample, constraints, puzzle };
}

it('connects the top of a cube to both walls and only draws a shared edge once per face', () => {
  for (const size of [3, 4]) {
    const { puzzle } = blank('cube-faces', size);
    const area = size * size;
    expect(puzzle).toMatchObject({ size, h: 2 * size, w: 2 * size });
    expect(puzzle.poly).toHaveLength(3 * area);
    expect(puzzle.poly![0]).toEqual([[size, 0], [size + 1, .5], [size, 1], [size - 1, .5]]);
    expect(puzzle.adj![0]).toEqual([1, size]);
    expect(puzzle.adj![area - 1]).toEqual([area - size - 1, area - 2, area + size - 1, 2 * area]);
    for (const [i, neighbors] of puzzle.adj!.entries()) {
      expect(new Set(neighbors).size).toBe(neighbors.length);
      for (const neighbor of neighbors) expect(puzzle.adj![neighbor]).toContain(i);
    }
  }
});

it('keeps a clue and shades on separate folded faces across the provider boundary', () => {
  const { puzzle, constraints } = blank('cube-faces', 3);
  const doc = { ...puzzle, clues: [[8, [1, 1]], [9, [0]], [18, [3, 1]]] };
  const sample = faceSample('cube-faces', doc);
  const map = faceLayout('cube-faces', sample);
  const shade = Array<number>(27).fill(0).with(10, 1).with(23, 1);
  const reply = map.result({ facts: { shade } }) as { facts: { shade: number[] } };
  const query = collectionExchange({ constraints, puzzle: sample, state: reply.facts }).payload;
  expect(query.puzzle).toEqual(doc);
  expect(query.state).toEqual({ shade });
  expect(() => faceSample('cube-faces', { ...doc, clues: [[8, [7, 1]]] })).toThrow();
  expect(() => faceSample('outlined-cells', doc)).toThrow();
  expect(() => faceSample('cube-faces', { ...doc, adj: doc.adj!.with(8, [5, 7]) })).toThrow();
});

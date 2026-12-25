import { expect, it } from 'vitest';
import { faceMesh } from '../constraints/helpers/faceMesh';
import { polygonBoards, type PolygonFormat } from '../constraints/helpers/polygonBoards';
import { boardPlan } from '../rule-kit/boardPlan';
import { faceLayout, faceSample } from '../rule-kit/faceMesh';
import { collectionExchange } from '../rule-kit/ringProblem';
import { nativeShape } from '../rule-kit/nativeProgram';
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

it('keeps four drawn corners and connects all eight subedges of a two-by-two cell', () => {
  for (const size of [5, 7]) {
    const { puzzle } = blank('merged-squares', size);
    expect(puzzle.poly).toHaveLength(size === 5 ? 22 : 43);
    const x = size - 3;
    expect(puzzle.poly![0]).toEqual([[x, 1], [x + 2, 1], [x + 2, 3], [x, 3]]);
    expect(puzzle.adj![0]).toEqual(size === 5 ? [3, 4, 7, 8, 10, 11, 14, 15] : [6, 7, 12, 13, 17, 18, 23, 24]);
    for (const neighbor of puzzle.adj![0]) expect(puzzle.adj![neighbor]).toContain(0);
    if (size === 7) expect(puzzle.adj![1]).toEqual([20, 21, 26, 27, 31, 32, 37, 38]);
  }
});

it('distinguishes eleven consecutive cells from two isolated ones in a twelve-site ring', () => {
  const { puzzle } = blank('merged-squares', 7);
  const format = 'merged-squares';
  for (const digits of [[10], [11], [1, 1], [7, 3], [12]]) {
    const doc = { ...puzzle, clues: [[0, digits]] };
    expect(faceLayout(format, faceSample(format, doc)).puzzle).toEqual(doc);
  }
  for (const digits of [[13], [10, 1], [1, 0]])
    expect(() => faceSample(format, { ...puzzle, clues: [[0, digits]] })).toThrow();
});

it('reconstructs each perspective strip in the collection precision with no open inside edge', () => {
  for (const size of [3, 4]) {
    const { puzzle } = blank('perspective-projection', size);
    const back = size * size;
    const span = size === 3 ? 15 : 27;
    expect(puzzle).toMatchObject({ w: span, h: span });
    expect(puzzle.poly).toHaveLength(5 * back);
    expect(puzzle.adj![0]).toEqual([1, size, back, back + 4 * size - 1]);
    expect(puzzle.poly!.at(-1)).toEqual(size === 3 ?
      [[0, 5], [0, 0], [2, 2], [2, 5.667]] : [[0, 6.667], [0, 0], [3.333, 3.333], [3.333, 8.333]]);
    for (const [slot, edges] of puzzle.adj!.entries()) {
      expect(edges).toHaveLength(slot < 5 * back - 4 * size ? 4 : 3);
      for (const other of edges) expect(puzzle.adj![other]).toContain(slot);
    }
  }
});

it('keeps the eight external links separate from the square-grid clue neighborhood', () => {
  const format = 'arched-strips';
  const constraints = [...rules(format), { type: 'tool', tool: 'tapa:cut' } as const];
  expect(boardPlan(rules(format))).toBeUndefined();
  expect(boardPlan([...constraints, constraints.at(-1)!])).toBeUndefined();
  expect(boardPlan(constraints.toReversed())?.ring).toBe(format);
  expect(nativeShape(constraints)?.tools).toEqual(new Set(['ring-runs']));
  expect(nativeShape(rules(format))).toBeNull();
  expect(nativeShape([...rules('cube-faces'), constraints.at(-1)!])).toBeNull();
  for (const { side, size, faces, bridges } of polygonBoards(format)) {
    const { active } = faceMesh(format, side, side);
    const cells = Array.from({ length: side * side }, (_, slot) => active.has(slot) ? null : 'unused');
    const sample = { h: side, w: side, cells };
    const { puzzle } = faceLayout(format, sample);
    expect(faceSample(format, puzzle)).toEqual(sample);
    expect(faces).toHaveLength(4 * size * size);
    expect(bridges).toHaveLength(8);
    expect(puzzle.items).toHaveLength(16);
    expect(puzzle.items[0]).toEqual({ k: 'cut', c: size === 3 ? [1, 14, 1, 21] : [1, 18, 1, 27], v: 0 });
    if (!('adj' in puzzle)) throw Error('Missing adjacency');
    for (const [id, { ends: [a, b], path }] of bridges.entries()) {
      expect(puzzle.adj![a]).toContain(b);
      expect(puzzle.adj![b]).toContain(a);
      expect(Math.floor(a / size ** 2)).not.toBe(Math.floor(b / size ** 2));
      for (const [index, p] of [[a, path[0]], [b, path[2]]] as const) {
        const [x, y] = faces[index].center;
        expect(Math.abs(p[0] - x) + Math.abs(p[1] - y)).toBe(1);
      }
      const first = puzzle.items[id * 2];
      const displaced = { ...first, c: first.c.with(0, first.c[0] + 1) };
      expect(() => faceSample(format, { ...puzzle, items: puzzle.items.with(id * 2, displaced) })).toThrow();
    }
    expect(() => faceSample(format, { ...puzzle, items: [] })).toThrow();
  }
});

it('uses face contacts in all three dimensions, independent of gaps in the drawing', () => {
  const format = 'stacked-cubes';
  const constraints: Constraint[] = rules(format).map(c => c.type === 'rule' && c.rule.type === 'ringRuns'
    ? { type: 'rule', rule: { type: 'readClue', operator: 'face-components' } } : c);
  constraints.push({ type: 'rule', rule: { type: 'placement', operator: 'stacked-faces' } });
  expect(boardPlan(constraints)?.ring).toBe(format);
  expect(boardPlan(rules(format))).toBeUndefined();
  expect(nativeShape(constraints)?.tools).toEqual(new Set(['ring-runs']));
  expect(boardPlan(constraints.slice(0, -1))).toBeUndefined();
  for (const { size, side, adj, faces } of polygonBoards(format)) {
    expect(faces).toHaveLength(size ** 3);
    for (const [i, neighbors] of adj.entries()) {
      const p = faces[i].cube!;
      const incident = faces.flatMap(({ cube: q }, j) =>
        q && Math.abs(p.x - q.x) + Math.abs(p.y - q.y) + Math.abs(p.z - q.z) === 1 ? [j] : []);
      expect(neighbors).toEqual(incident);
    }
    const { active } = faceMesh(format, side, side);
    const cells = Array.from({ length: side ** 2 }, (_, i) => active.has(i) ? null : 'unused');
    const { puzzle } = faceLayout(format, { h: side, w: side, cells });
    if (!('adj' in puzzle)) throw Error('Missing volume contacts');
    const front = 1 + size, center = front + size ** 2;
    expect(puzzle.adj![center]).toHaveLength(6);
    expect(puzzle.adj![center]).toContain(front);
    const flat = puzzle.adj!.with(center, puzzle.adj![center].filter(i => i !== front));
    expect(() => faceSample(format, { ...puzzle, adj: flat })).toThrow();
    for (const digits of [[26], [2, 11], [1, 1, 1, 2], [0]]) {
      const doc = { ...puzzle, clues: [[center, digits]] };
      expect(faceLayout(format, faceSample(format, doc)).puzzle).toEqual(doc);
    }
    for (const digits of [[27], [24, 3], [1, 0]])
      expect(() => faceSample(format, { ...puzzle, clues: [[center, digits]] })).toThrow();
  }
});

it('joins matching tabs and keeps the reference dots separate from writable clues', () => {
  const format = 'irregular-tiling';
  const constraints: Constraint[] = rules(format).map(c => c.type === 'rule' && c.rule.type === 'ringRuns'
    ? { type: 'rule', rule: { type: 'readClue', operator: 'touching-groups' } } : c);
  constraints.push({ type: 'rule', rule: { type: 'placement', operator: 'merged-cells' } });
  expect(boardPlan(constraints)).toBeUndefined();
  constraints.push({ type: 'tool', tool: 'tapa:node' });
  expect(boardPlan(constraints)).toMatchObject({ ring: format, vertices: [] });
  expect(nativeShape(constraints)?.tools).toEqual(new Set(['ring-runs']));
  for (const { size, side, adj, faces, markers } of polygonBoards(format)) {
    const { active } = faceMesh(format, side, side);
    const cells = Array.from({ length: side ** 2 }, (_, i) => active.has(i) ? null : 'unused');
    const sample = { h: side, w: side, cells };
    const { puzzle } = faceLayout(format, sample);
    expect(faceSample(format, puzzle)).toEqual(sample);
    expect(faces.length).toBe(size === 5 ? 18 : 38);
    expect(markers.length).toBe((size - 1) ** 2);
    expect(puzzle.items).toEqual(markers.map(([x, y]) => ({ k: 'node', c: [y, x], t: '·', v: 0 })));
    expect(puzzle.items.at(-1)?.c).toEqual([size * 2 - 2, size * 2 - 2]);
    expect(faces[0].points).toHaveLength(48);
    expect(faces[0].points[20]).toEqual([3.56, 1.06]);
    expect(faces[1].points).toContainEqual([3.56, 1.06]);
    expect(adj[0]).toContain(1);
    expect(new Set(adj[0]).size).toBe(3);
    const [dot] = puzzle.items;
    for (const item of [{ ...dot, c: [1, 2] }, { ...dot, t: '2' }, { ...dot, v: 1 }, { ...dot, k: 'cut' }])
      expect(() => faceSample(format, { ...puzzle, items: puzzle.items.with(0, item) })).toThrow();
    expect(() => faceSample(format, { ...puzzle, items: [] })).toThrow();
    expect(() => faceSample(format, { ...puzzle, clues: [[2, [11]]] })).toThrow();
  }
});

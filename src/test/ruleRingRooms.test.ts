import { expect, it } from 'vitest';
import { createPuzzleStore } from '../store/puzzleStore';
import { digitLimits } from '../rule-kit/answerPlan';
import { boardPlan } from '../rule-kit/boardPlan';
import { nativeShape } from '../rule-kit/nativeProgram';
import { ringSample, ringProblem } from '../rule-kit/ringProblem';
import { IncompleteRoomBoundary, orderedAdjacencies, sampleBorders, sampleRooms } from '../rule-kit/rooms';
import type { Constraint, RulePredicate } from '../rule-kit/sets';

const quota = { type: 'quota', groups: ['room'], count: 5 };
const placement = (operator: string) => ({ type: 'placement', operator });
const constraints = (...rules: RulePredicate[]): Constraint[] => [
  { type: 'tool', tool: 'tapa:region' },
  { type: 'output', layer: 'shade' }, { type: 'action', action: 'shade' },
  { type: 'rule', rule: { type: 'ringRuns' } }, { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'tool', tool: 'ring-runs' }, ...rules.map(rule => ({ type: 'rule' as const, rule })),
];
const region = (c: number[]) => ({ k: 'region', c, v: 0 });
const puzzle = { topo: 'square', size: 2, h: 2, w: 3, clues: [[1, [2, 1]]], m: 'shade',
  items: [region([5, 4, 2, 1]), region([3, 0])], params: [] };
const board = boardPlan(constraints(quota))!;
const sample = { h: 2, w: 3, cells: [null, 'seq:2,1', null, null, null, null], borders: [1, 0, 1, 0, 0, 0, 0] };

it('resolves a complete partition by the tools and predicates, independently of name and order', () => {
  for (const rule of [quota, { ...quota, count: 2 },
    ...['matching-regions', 'inverted-regions', 'two-visits', 'dual-region-hints'].map(placement)]) {
    const set = constraints(rule).reverse();
    expect(boardPlan(set, sample)).toMatchObject({ ring: 'runs', region: true, sample });
    expect(nativeShape(set)?.tools).toEqual(new Set(['region', 'ring-runs']));
    expect(ringSample(puzzle, boardPlan(set)!)).toEqual(sample);
    expect(ringProblem(set, sample)).toEqual({ ...puzzle, items: [region([0, 3]), region([1, 2, 4, 5])] });
  }
});

it('reserves partial regions for their installed providers and refuses ambiguous inputs', () => {
  for (const set of [constraints(), constraints(quota, quota), constraints({ ...quota, count: -1 }),
    constraints({ ...quota, groups: ['room', 'row'] }), constraints({ ...placement('incremental-regions'), extra: true }),
    constraints(placement('distinct-regions')), constraints(placement('unknown')),
    constraints(placement('two-visits'), quota), constraints({ ...placement('two-visits'), extra: true })]) {
    expect(boardPlan(set)).toBeUndefined();
    expect(nativeShape(set)).toBeNull();
  }
  expect(boardPlan(constraints(placement('two-visits')).slice(1))).toBeUndefined();
  expect(() => ringProblem(constraints(quota), { ...sample, borders: undefined })).toThrow();
  expect(() => ringSample(puzzle, boardPlan(constraints().slice(1))!)).toThrow();
});

it('never loses metadata, detached pieces or unassigned cells in the conversion to borders', () => {
  const [a, b] = puzzle.items;
  for (const items of [[], [a], [a, region([])], [a, b, b], [a, region([3, 0, 3])],
    [a, region([3, 0, 6])], [a, region([0, 3.5])], [a, region([0, -1])],
    [a, { ...b, k: 'grey' }], [a, { ...b, v: 1 }], [a, { ...b, color: 'green' }],
    [region([0, 5]), region([1, 2, 3, 4])], [a, { ...b, c: [0, '3'] }], [a, null]]) {
    expect(() => ringSample({ ...puzzle, items }, board)).toThrow();
  }
  const loose = { ...sample, borders: [1, 0, 0, 0, 0, 0, 0] };
  expect(() => ringProblem(constraints(quota), loose)).toThrow(IncompleteRoomBoundary);
  // Number puzzles support unfinished strokes. They use connected area.
  const spec = { min: 1, limit: 'roomSize', marks: [] } as const;
  expect(digitLimits(spec, loose)).toEqual([6, 6, 6, 6, 6, 6]);
  expect(digitLimits(spec, sample)).toEqual([2, 4, 4, 2, 4, 4]);
});

it('uses supplied row geometry even for opaque and misleading references', () => {
  expect(orderedAdjacencies([['cell-9-3', '42'], ['a|b', 'cell-0-0']])).toEqual([
    ['cell-9-3', '42'], ['a|b', 'cell-0-0'], ['cell-9-3', 'a|b'], ['42', 'cell-0-0'],
  ]);
  for (const [h, w] of [[1, 1], [1, 4], [4, 1], [2, 3], [3, 2]]) {
    const total = h * (w - 1) + (h - 1) * w;
    for (let mask = 0; mask < 2 ** total; mask++) {
      const borders = Array.from({ length: total }, (_, i) => mask >> i & 1);
      const rebuilt = sampleBorders(h, w, sampleRooms(h, w, borders));
      if (rebuilt.some((v, i) => v !== borders[i]))
        expect(() => sampleRooms(h, w, borders, true)).toThrow(IncompleteRoomBoundary);
      else expect(sampleBorders(h, w, sampleRooms(h, w, borders, true))).toEqual(borders);
    }
  }
});

const partitionRule = placement('incremental-regions');
const divided = constraints(partitionRule);
const bands = boardPlan(divided)!;
const four = { ...puzzle, h: 2, size: 2, w: 4,
  items: [region([6, 7]), region([3, 2]), region([5, 4]), region([0, 1])] };

it('derives equal bands from the constraint and checks every cell of the supplied partition', () => {
  expect(bands).toMatchObject({ partition: { down: 2, across: 2 }, region: false, ring: 'runs' });
  expect(nativeShape(divided)?.tools).toEqual(new Set(['ring-runs']));
  expect(boardPlan(divided.slice(1))).toBeUndefined();
  expect(boardPlan(constraints(quota, partitionRule))).toBeUndefined();
  const loaded = ringSample(four, bands);
  expect(loaded).not.toHaveProperty('borders');
  expect(ringProblem([...divided].reverse(), loaded).items)
    .toEqual([[0, 1], [2, 3], [4, 5], [6, 7]].map(region));
  expect(() => ringSample({ ...four, items: [[0, 4], [1, 5], [2, 6], [3, 7]].map(region) }, bands)).toThrow();
  expect(() => ringSample({ ...four, items: [] }, bands)).toThrow();
  expect(() => ringSample(puzzle, bands)).toThrow();
  expect(() => ringProblem(divided, { ...loaded, borders: Array(10).fill(0) })).toThrow();
  expect(() => ringProblem(divided, { ...sample, borders: undefined })).toThrow();
  expect(boardPlan(divided, { h: 3, w: 4, cells: Array(12).fill(null) })?.sample).toBeUndefined();
});

it('limits a fixed partition to its own board through resize, undo and new drafts', () => {
  const store = createPuzzleStore().useStore;
  const read = () => store.getState().grid;
  store.setState({ workspacePartition: bands.partition });
  const api = store.getState();
  api.newPuzzle({ rows: 6, cols: 8 });
  const initial = read();
  expect(initial).toMatchObject({ rows: 6, cols: 8, gridStyle: 'sudoku', blockRows: 3, blockCols: 4 });
  api.resizeGrid({ rows: 5 });
  api.newPuzzle({ rows: 5, cols: 8 });
  api.setGrid({ gridType: 'hex' });
  expect(read()).toBe(initial);
  api.setGrid({ showGrid: false, gridStyle: 'dashed', blockCols: 2 });
  expect(read()).toMatchObject({ showGrid: true, gridStyle: 'sudoku', blockCols: 4 });
  api.resizeGrid({ rows: 10, cols: 6 });
  expect(read()).toMatchObject({ rows: 10, cols: 6, blockRows: 5, blockCols: 3 });
  api.undo();
  expect(read()).toMatchObject({ rows: 6, cols: 8, blockRows: 3, blockCols: 4 });
  api.redo();
  expect(read()).toMatchObject({ rows: 10, cols: 6, blockRows: 5, blockCols: 3 });
  const other = createPuzzleStore().useStore;
  other.getState().newPuzzle({ rows: 5, cols: 7 });
  expect(other.getState().grid).toMatchObject({ rows: 5, cols: 7, gridStyle: 'normal' });
});

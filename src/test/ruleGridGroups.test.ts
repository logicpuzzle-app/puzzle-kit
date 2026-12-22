import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { lattice } from '../constraints/helpers/lattice';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { collectionExchange, exampleFile, ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const constraints: Constraint[] = [
  { type: 'tool', tool: 'ring-runs' },
  { type: 'rule', rule: { type: 'placement', operator: 'four-boards' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'cells', geometry: 'four-grids' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
];
const pos = [0, 5, 10, 15].flatMap(left => Array.from({ length: 16 },
  (_, i) => [Math.floor(i / 4), left + i % 4]));
const strip = { topo: 'cells', size: 4, h: 4, w: 19, m: 'shade', params: [], items: [], pos,
  clues: [[4, [2]], [12, [0]], [19, [2]], [31, [2]], [56, [1]], [59, [2]]] };
const plan = boardPlan(constraints)!;
const sample = ringSample(strip, plan);
const program = { ...base, constraints, board: boardPlan(constraints, sample),
  collection: { no: 1, category: 'test', author: 'A' } };
const open = () => createProgramSession(program, 'Unnamed', true).store;
const file = (store: ReturnType<typeof open>) =>
  ringProblem(constraints, programRequest(program, store.getState(), 'check').puzzle);

it('selects separate grids only for a complete geometry and placement combination in any order', () => {
  expect(boardPlan([...constraints].reverse())).toEqual(plan);
  expect(plan.bounds.squareSides).toEqual([8]);
  expect(plan.partition).toEqual({ down: 2, across: 2 });
  expect(plan.numberClues).toBe('white');
  for (const i of [0, 1, 5, 6, 7]) expect(boardPlan(constraints.filter((_, j) => i !== j))).toBeUndefined();
  const replace = (i: number, rule: { type: string; [key: string]: string }) =>
    boardPlan(constraints.with(i, { type: 'rule', rule }));
  expect(replace(1, { type: 'placement', operator: 'paired-boards' })).toBeUndefined();
  expect(replace(2, { type: 'tapaBoard', grid: 'cells', geometry: 'sheets' })).toBeUndefined();
  expect(replace(7, { type: 'noSquare', color: 'white' })).toBeUndefined();
  expect(boardPlan(constraints, { h: 4, w: 4, cells: Array(16).fill(null) })?.sample).toBeUndefined();
});

it('uses the worker’s strip dimensions for its descriptor and verifies every position', () => {
  const desc = { id: program.doc.id, key: 'abc', constraints, modes: 'shade', composite: false,
    shapes: [[4, 4, 19]], paintClues: false };
  expect(exampleFile(program, desc)).toBe('/rule-tapa/data/abc.json');
  for (const shape of [[4, 4, 4], [4, 4, 20], [8, 8, 8]]) expect(() => exampleFile(program, { ...desc, shapes: [shape] })).toThrow();
  for (const change of [
    { pos: undefined }, { pos: pos.slice(1) }, { pos: pos.with(16, pos[15]) },
    { pos: pos.with(17, [0, 4]) }, { pos: pos.toReversed() }, { pos: pos.with(42, [2, 12, 0]) },
    { topo: 'square' }, { size: 400 }, { h: 8 }, { w: 16 }, { pc: 1 }, { params: [1] }, { items: [{}] },
    { clues: [[0, [1]], [0, [2]]] }, { clues: [[63.1, [1]]] }, { clues: [[64, [2]]] }, { clues: [['4', [2]]] },
    { clues: [[1, [10]]] }, { cells: [] },
  ]) expect(() => ringSample({ ...strip, ...change }, plan)).toThrow();
});

it('keeps hints and unknown answer cells in the right grid across both permutations', () => {
  expect([sample.h, sample.w]).toEqual([8, 8]);
  expect(sample.cells.flatMap((c, i) => c ? [[i, c]] : [])).toEqual([
    [7, 'seq:2'], [8, 'seq:2'], [24, 'seq:0'], [31, 'seq:2'], [52, 'seq:1'], [55, 'seq:2'],
  ]);
  expect(ringProblem(constraints, sample)).toEqual(strip);
  const shade = Array.from({ length: 64 }, (_, i) => [null, 0, 1][i % 3]);
  const { payload, receive } = collectionExchange({ constraints, puzzle: sample, op: 'check', state: { shade } });
  const wire = [0, 4, 32, 36].flatMap(first => [0, 8, 16, 24].flatMap(d => shade.slice(first + d, first + d + 4)));
  expect(payload.state).toEqual({ shade: wire });
  expect(receive({ status: 'multiple', facts: { shade: wire } })).toEqual({ status: 'multiple', facts: { shade } });
  expect(receive({ status: 'none' })).toEqual({ status: 'none' });
  expect(receive({ ok: false })).toEqual({ ok: false });
  expect(() => receive({ facts: { shade: wire.slice(1) } })).toThrow();
  expect(() => collectionExchange({ constraints, puzzle: sample, state: { shade: [] } })).toThrow();
});

it('rebuilds positions from the open board after changing references across the two right grids', () => {
  const store = open(), state = store.getState();
  const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' })!;
  const top = board.cell(0, 4)!.id, bottom = board.cell(4, 4)!.id;
  const data = state.exportPuzzle().replaceAll(JSON.stringify(top), '"opaque-x"').replaceAll(JSON.stringify(bottom), '"30006"');
  expect(state.importPuzzle(data)).toBe(true);
  const current = store.getState();
  expect(current.setRingClue(top, '1')).toBe(false);
  expect(current.setRingClue('opaque-x', '1')).toBe(true);
  expect(current.setRingClue('30006', '1,1')).toBe(true);
  const clues = new Map(file(store).clues);
  expect(clues.get(16)).toEqual([1]);
  expect(clues.get(48)).toEqual([1, 1]);
  expect(current.addSurface({ layer: 'answer', cellId: 'opaque-x', color: '#000000' })).toBe('');
  current.undo();
  current.undo();
  expect(file(store)).toEqual(strip);
});

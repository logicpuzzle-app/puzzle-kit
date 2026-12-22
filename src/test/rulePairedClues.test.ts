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
  { type: 'rule', rule: { type: 'placement', operator: 'paired-boards' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'cells', geometry: 'two-grids' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'rule', rule: { type: 'readClue', operator: 'distinct-neighborhoods' } },
  { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
];
const pos = [0, 4].flatMap(left => Array.from({ length: 9 },
  (_, i) => [Math.floor(i / 3), left + i % 3]));
const strip = { topo: 'cells', size: 3, h: 3, w: 7, m: 'shade', params: [], items: [], pos,
  clues: [[5, [1, 2]]] };
const plan = boardPlan(constraints)!;
const sample = ringSample(strip, plan);
const program = { ...base, constraints, board: boardPlan(constraints, sample),
  collection: { no: 1, category: 'test', author: 'A' } };
const open = () => createProgramSession(program, 'Unnamed', true).store;
const file = (store: ReturnType<typeof open>) =>
  ringProblem(constraints, programRequest(program, store.getState(), 'check').puzzle);

const view = (store: ReturnType<typeof open>) => {
  const state = store.getState();
  return lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' })!;
};

it('binds the interpretation only to its declared geometry and placement', () => {
  const other = constraints
    .with(1, { type: 'rule', rule: { type: 'placement', operator: 'two-walls' } })
    .with(2, { type: 'rule', rule: { type: 'tapaBoard', grid: 'cells', geometry: 'paired-shades' } })
    .with(5, { type: 'rule', rule: { type: 'readClue', operator: 'paired-inversion' } });
  expect(boardPlan(other.toReversed())?.grids?.shared).toBe('paired-inversion');
  expect(boardPlan(other)?.bounds.sizes).toEqual([{ rows: 4, cols: 8 }, { rows: 5, cols: 10 }]);
  expect(boardPlan(constraints.toReversed())).toEqual(plan);
  expect(plan.bounds.sizes).toEqual([{ rows: 3, cols: 6 }, { rows: 4, cols: 8 }]);
  expect(plan.partition).toEqual({ down: 1, across: 2 });
  expect(plan.cluePair).toBe('adjacent-grids');
  for (const i of [1, 2, 5]) {
    expect(boardPlan(constraints.with(i, other[i]))).toBeUndefined();
    expect(boardPlan(other.with(i, constraints[i]))).toBeUndefined();
  }
  for (const dims of [[3, 3], [4, 6], [6, 12], [6, 3]])
    expect(boardPlan(constraints, { h: dims[0], w: dims[1], cells: Array(dims[0] * dims[1]).fill(null) })?.sample).toBeUndefined();
});

it('represents each clue once on the wire and twice in the workspace', () => {
  const desc = { id: program.doc.id, key: 'abc', constraints, modes: 'shade', composite: false,
    shapes: [[3, 3, 7], [4, 4, 9]], paintClues: false };
  expect(exampleFile(program, desc)).toBe('/rule-tapa/data/abc.json');
  expect(() => exampleFile(program, { ...desc, shapes: [[3, 3, 6]] })).toThrow();
  for (const change of [
    { pos: pos.with(9, [0, 3]) }, { w: 6 }, { items: [{}] }, { clues: [[9, [2]]] },
    { clues: [[5, [1]], [14, [1]]] }, { clues: [[5, [1]], [5, [2]]] }, { clues: [[2, [1, 0]]] },
  ]) expect(() => ringSample({ ...strip, ...change }, plan)).toThrow();
  expect([sample.h, sample.w]).toEqual([3, 6]);
  expect(sample.cells.flatMap((c, i) => c ? [[i, c]] : [])).toEqual([[8, 'seq:1,2'], [11, 'seq:1,2']]);
  expect(ringProblem(constraints, sample)).toEqual(strip);
  for (const bad of [null, 'seq:2'])
    expect(() => ringProblem(constraints, { ...sample, cells: sample.cells.with(11, bad) })).toThrow();
  const shade = Array.from({ length: 18 }, (_, i): number | null => i % 2 === 1 ? 0 : null).with(3, 1);
  const { payload, receive } = collectionExchange({ constraints, puzzle: sample, op: 'check', state: { shade } });
  const wire = [0, 3].flatMap(first => [0, 6, 12].flatMap(d => shade.slice(first + d, first + d + 3)));
  expect(payload.state).toEqual({ shade: wire });
  expect(receive({ facts: { shade: wire } })).toEqual({ facts: { shade } });
});

it('updates both copies atomically through fresh references and keeps the two answers independent', () => {
  const store = open(), state = store.getState(), board = view(store);
  const l = board.cell(1, 2)!.id, r = board.cell(1, 5)!.id;
  expect(state.importPuzzle(state.exportPuzzle().replaceAll(JSON.stringify(l), '"ref-X"')
    .replaceAll(JSON.stringify(r), '"000010"'))).toBe(true);
  expect(state.setRingClue(l, '2')).toBe(false);
  expect(state.setRingClue('000010', '1,1')).toBe(true);
  expect(file(store).clues).toEqual([[5, [1, 1]]]);
  expect(state.setRingClue('ref-X', '')).toBe(true);
  expect(file(store).clues).toEqual([]);
  for (const cellId of ['ref-X', '000010'])
    expect(state.addSurface({ layer: 'answer', cellId, color: '#000000' })).toBeTruthy();
  expect(state.setRingClue('000010', '2')).toBe(true);
  expect(Object.keys(store.getState().puzzle.answer.surfaces)).toHaveLength(0);
  state.undo();
  expect(Object.keys(store.getState().puzzle.answer.surfaces)).toHaveLength(2);
  state.redo();
  expect(file(store).clues).toEqual([[5, [2]]]);
});

it('resizes within each grid, including trial layers, and drops cropped cells before shifting the seam', () => {
  const store = open(), state = store.getState();
  const mark = (col: number) => state.addSurface({ layer: 'answer', cellId: view(store).cell(0, col)!.id, color: '#000000' });
  const columns = (layer = store.getState().puzzle.answer) => Object.values(layer.surfaces)
    .map(m => view(store).cells.get(m.cellId)!.col - view(store).left).sort();
  expect(mark(3)).toBeTruthy();
  state.enterTrial();
  expect(mark(2)).toBeTruthy();
  state.resizeGrid({ rows: 4, cols: 8 });
  expect(file(store).clues).toEqual([[6, [1, 2]]]);
  expect(columns()).toEqual([2, 4]);
  expect(columns(store.getState().trialStack[0])).toEqual([4]);
  expect(mark(3)).toBeTruthy();
  expect(mark(7)).toBeTruthy();
  state.resizeGrid({ rows: 3, cols: 6 });
  expect(file(store)).toEqual(strip);
  expect(columns()).toEqual([2, 3]);
  expect(columns(store.getState().trialStack[0])).toEqual([3]);
  state.undo();
  expect(columns()).toEqual([2, 3, 4, 7]);
  state.redo();
  expect(columns()).toEqual([2, 3]);
});

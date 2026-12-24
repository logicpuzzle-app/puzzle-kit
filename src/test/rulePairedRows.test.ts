import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { lattice } from '../constraints/helpers/lattice';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { exampleFile, ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const constraints: Constraint[] = [
  { type: 'tool', tool: 'ring-runs' }, { type: 'tool', tool: 'tapa:out' },
  { type: 'rule', rule: { type: 'placement', operator: 'paired-rows' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'cells', geometry: 'paired-grids' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
];
const pos = [0, 5].flatMap(left => Array.from({ length: 16 },
  (_, i) => [Math.floor(i / 4), left + i % 4]));
const items = [0, 1, 2, 3].map(row => ({ k: 'out', c: [1, row], v: 0 }));
const strip = { topo: 'cells', size: 4, h: 4, w: 9, m: 'shade', params: [], items, pos,
  clues: [[4, [1]], [9, [2]], [17, [4]], [19, [1]], [30, [3]]] };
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

it('uses row counts only with two separate grids and two clue inputs', () => {
  expect(boardPlan(constraints.toReversed())).toEqual(plan);
  expect(plan.bounds.sizes).toEqual([4, 6, 7].map(rows => ({ rows, cols: rows * 2 })));
  expect(plan.grids).toMatchObject({ countRows: 'paired-rows', partition: { down: 1, across: 2 } });
  expect(plan.runCount).toBe('paired-rows');
  expect(plan.cluePair).toBeUndefined();
  expect(plan.outside).toBe(true);
  for (const i of [0, 1, 2, 3, 6, 7, 8]) expect(boardPlan(constraints.filter((_, j) => i !== j))).toBeUndefined();
  expect(boardPlan(constraints.with(2, { type: 'rule', rule: { type: 'placement', operator: 'paired-boards' } }))).toBeUndefined();
  expect(boardPlan(constraints.with(3, { type: 'rule', rule: { type: 'tapaBoard', grid: 'cells', geometry: 'two-grids' } }))).toBeUndefined();
  const desc = { id: program.doc.id, key: 'abc', constraints, modes: 'shade', composite: false,
    shapes: [[4, 4, 9], [6, 6, 13], [7, 7, 15]], paintClues: false };
  expect(exampleFile(program, desc)).toBe('/rule-tapa/data/abc.json');
  expect(() => exampleFile(program, { ...desc, shapes: [[5, 5, 11]] })).toThrow();
});

it('keeps zero, absence, side and row distinct and rejects invalid counts', () => {
  expect(ringProblem(constraints, sample)).toEqual(strip);
  expect(sample.cells.flatMap((c, i) => c ? [i] : [])).toEqual([5, 7, 8, 17, 30]);
  expect(sample.outside!.slice(8, 12)).toEqual([0, 0, 0, 0]);
  const store = open(), state = store.getState();
  expect(file(store)).toEqual(strip);
  expect(state.setOutsideClue('row', 0, '', 'right')).toBe(true);
  expect(file(store).items).toEqual(items.slice(1));
  expect(state.setOutsideClue('row', 0, '４', 'left')).toBe(true);
  expect(file(store).items).toEqual([...items.slice(1), { k: 'out', c: [3, 0], v: 4 }]);
  expect(state.setOutsideClue('row', 0, '5', 'left')).toBe(false);
  expect(state.setOutsideClue('col', 0, '1', 'top')).toBe(false);
  expect(state.setOutsideClue('col', 0, '0', 'bottom')).toBe(false);
  state.undo();
  state.undo();
  expect(file(store)).toEqual(strip);
  for (const bad of [{ c: [0, 0] }, { c: [2, 0] }, { c: [1, 4] }, { c: [3, -1] }, { c: [1, 0, 0] },
    { v: 5 }, { v: 1.5 }, { v: -1 }, { v: '4' }, { t: '0' }, { k: 'region' }])
    expect(() => ringSample({ ...strip, items: [{ ...items[0], ...bad }] }, plan)).toThrow();
  expect(() => ringSample({ ...strip, items: [...items, items[0]] }, plan)).toThrow();
});

it('moves each diagram independently, preserves trial marks and drops oversized counts and cropped cells', () => {
  const store = open(), state = store.getState();
  const site = (row: number, col: number) => view(store).cell(row, col)!.id;
  const mark = (col: number) => state.addSurface({ layer: 'answer', cellId: site(0, col), color: '#000000' });
  const columns = (layer = store.getState().puzzle.answer) => Object.values(layer.surfaces)
    .map(m => view(store).cells.get(m.cellId)!.col - view(store).left).sort((a, b) => a - b);
  expect(mark(4)).toBeTruthy();
  state.enterTrial();
  expect(mark(3)).toBeTruthy();
  state.resizeGrid({ rows: 6, cols: 12 });
  expect(file(store).clues).toEqual([[6, [1]], [13, [2]], [37, [4]], [39, [1]], [56, [3]]]);
  expect(columns()).toEqual([3, 6]);
  expect(columns(store.getState().trialStack[0])).toEqual([6]);
  expect(mark(4)).toBeTruthy();
  expect(state.setRingClue(site(0, 5), '1')).toBe(true);
  expect(state.setRingClue(site(2, 11), '2')).toBe(true);
  expect(state.setOutsideClue('row', 1, '6', 'left')).toBe(true);
  expect(state.setOutsideClue('row', 4, '3', 'right')).toBe(true);
  state.resizeGrid({ rows: 4, cols: 8 });
  expect(file(store)).toEqual(strip);
  expect(columns()).toEqual([3, 4]);
  expect(columns(store.getState().trialStack[0])).toEqual([4]);
  state.undo();
  expect(columns()).toEqual([3, 4, 6]);
  expect(file(store).items).toHaveLength(6);
  state.redo();
  expect(file(store)).toEqual(strip);
});

it('uses the current right grid after opaque cell references replace the original ones', () => {
  const store = open(), state = store.getState(), b = view(store);
  const a = b.cell(0, 1)!.id, z = b.cell(0, 5)!.id;
  expect(state.importPuzzle(state.exportPuzzle().replaceAll(JSON.stringify(a), '"right-looking-87"')
    .replaceAll(JSON.stringify(z), '"1"'))).toBe(true);
  expect(state.setRingClue(z, '3')).toBe(false);
  expect(state.setRingClue('1', '3')).toBe(true);
  expect(state.setRingClue('right-looking-87', '0')).toBe(true);
  const hints = new Map(file(store).clues);
  expect(hints.get(1)).toEqual([0]);
  expect(hints.get(17)).toEqual([3]);
  expect(file(store).items).toEqual(items);
});

import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { transferCell } from '../constraints/helpers/gridTransfer';
import { solverBoard } from '../rule-kit/solverBoard';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { lattice } from '../constraints/helpers/lattice';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const constraints: Constraint[] = [
  { type: 'tool', tool: 'ring-runs' },
  { type: 'rule', rule: { type: 'placement', operator: 'chain-copy' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'cells', geometry: 'chain-grids' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'tool', tool: 'tapa:grey' }, { type: 'tool', tool: 'tapa:region' },
];
const pos = [0, 5, 10, 15].flatMap(left => Array.from({ length: 16 },
  (_, i) => [Math.floor(i / 4), left + i % 4]));
const pair = (from: number, to: number) => [{ k: 'grey', v: 0, c: [from] }, { k: 'region', v: 0, c: [to] }];
const items = [...pair(10, 26), ...pair(21, 37), ...pair(36, 52)];
const strip = { topo: 'cells', size: 4, h: 4, w: 19, m: 'shade', params: [], items, pos,
  clues: [[4, [2]], [12, [0]], [19, [2]], [31, [2]], [57, [1]], [59, [2]]] };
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

it('selects a complete set, with a return to the first grid only for the cyclic placement', () => {
  expect(boardPlan([...constraints].reverse())).toEqual(plan);
  expect(plan.bounds.squareSides).toEqual([8, 10]);
  expect(plan.background).toBe('chain-copy');
  expect(plan.partition).toEqual({ down: 2, across: 2 });
  for (const i of [0, 1, 2, 5, 6, 7, 8, 9]) expect(boardPlan(constraints.filter((_, j) => i !== j))).toBeUndefined();
  const changed = constraints.with(1, { type: 'rule', rule: { type: 'placement', operator: 'cyclic-copy' } });
  expect(boardPlan(changed)).toBeUndefined();
  const cycle = changed.with(2, { type: 'rule', rule: { type: 'tapaBoard', grid: 'cells', geometry: 'cyclic-grids' } });
  const cyclic = boardPlan(cycle)!;
  const last = { ...strip, items: [...items, ...pair(54, 6)] };
  expect(() => ringSample(last, plan)).toThrow();
  const wrap = ringSample(last, cyclic);
  expect(ringProblem(cycle, wrap)).toEqual(last);
  expect(boardPlan(constraints, wrap)?.sample).toBeUndefined();
  expect(() => ringProblem(constraints, wrap)).toThrow();
  const board = view(open());
  expect(transferCell(board, 'chain-copy', board.cell(5, 6)!.id)).toBeUndefined();
  expect(transferCell(board, 'cyclic-copy', board.cell(5, 6)!.id)).toEqual(board.cell(1, 2));
});

it('derives targets from placement, rejecting mismatched endpoints and dangling references', () => {
  expect(sample.background?.flatMap((marked, i) => marked ? [i] : [])).toEqual([13, 18, 40]);
  expect(ringProblem(constraints, ringSample({ ...strip, items: items.toReversed() }, plan))).toEqual(strip);
  for (const invalid of [items.slice(1), items.slice(0, -1), [...items, items[3]], [...items, items[0]],
    pair(10, 27), pair(37, 21), pair(0, 64), pair(-1, 15), pair(1.5, 17), pair(15, 16)])
    expect(() => ringSample({ ...strip, items: invalid }, plan)).toThrow();
  for (const extra of [{ k: 'gray' }, { c: ['10'] }, { c: [10, 11] }, { t: '1' }, { v: 2 }])
    expect(() => ringSample({ ...strip, items: items.with(0, { ...items[0], ...extra }) }, plan)).toThrow();
  expect(boardPlan(constraints, { ...sample, background: sample.background!.with(63, true) })?.sample).toBeUndefined();
  expect(ringProblem(constraints, ringSample({ ...strip, items: [] }, plan)).items).toEqual([]);
});

it('blocks shading either end in the player, submitted files and solver projections', () => {
  const store = open(), state = store.getState(), board = view(store);
  const data = solverBoard(state);
  const { result } = prepareRuleBoard(program, data.grid, data.problem);
  for (const slot of [13, 18, 40, 22, 41, 44]) {
    const cellId = board.cell(Math.floor(slot / 8), slot % 8)!.id;
    const mark = { id: 'mark', cellId, layer: 'answer' as const, color: '#000000' };
    expect(state.addSurface(mark)).toBe('');
    const answer = { ...state.puzzle.answer, surfaces: { mark } };
    const puzzle = { ...state.puzzle, answer };
    for (const op of ['check', 'judge'] as const)
      expect(() => programRequest(program, { ...state, puzzle }, op)).toThrow();
    const shade = Array(64).fill(0).with(slot, 1);
    expect(() => result({ status: 'unique', facts: { shade } })).toThrow('Shaded white clue');
  }
});

it('places a gray clue and removes both obscured answers in a single undo step', () => {
  const store = open(), state = store.getState(), b = view(store);
  const cellId = b.cell(0, 0)!.id, partner = b.cell(0, 4)!.id;
  for (const id of [cellId, partner])
    expect(state.addSurface({ layer: 'answer', color: '#000000', cellId: id })).toBeTruthy();
  expect(state.addSurface({ layer: 'problem', color: '#d4d4d4', cellId })).toBeTruthy();
  expect(file(store).items).toEqual([...pair(0, 16), ...items]);
  expect(store.getState().puzzle.answer.surfaces).toEqual({});
  state.undo();
  expect(file(store)).toEqual(strip);
  expect(Object.values(store.getState().puzzle.answer.surfaces)).toHaveLength(2);
  state.redo();
  expect(store.getState().puzzle.answer.surfaces).toEqual({});
  expect(state.addSurface({ layer: 'problem', cellId: b.cell(4, 4)!.id, color: '#d4d4d4' })).toBe('');
  expect(state.setRingClue(partner, '3')).toBe(true);
  expect(new Map(file(store).clues).get(16)).toEqual([3]);
  expect(file(store).items).toEqual([...pair(0, 16), ...items]);
});

it('recomputes both endpoints after a resize, crops each grid separately and keeps trial marks', () => {
  const store = open(), state = store.getState();
  const cell = (row: number, col: number) => view(store).cell(row, col)!.id;
  const mark = (row: number, col: number) => state.addSurface({ layer: 'answer', cellId: cell(row, col), color: '#000000' });
  const gray = (row: number, col: number) => state.addSurface({ layer: 'problem', cellId: cell(row, col), color: '#d4d4d4' });
  expect(mark(4, 2)).toBeTruthy();
  state.enterTrial();
  expect(mark(4, 6)).toBeTruthy();
  state.resizeGrid({ rows: 10, cols: 10 });
  expect(file(store).items).toEqual([...pair(12, 37), ...pair(31, 56), ...pair(55, 80)]);
  expect(mark(2, 7)).toBe('');
  expect(mark(6, 1)).toBe('');
  expect(mark(6, 5)).toBe('');
  expect(Object.values(store.getState().trialStack[0].surfaces)[0].cellId).toBe(cell(5, 2));
  expect(gray(4, 9)).toBeTruthy();
  expect(gray(9, 4)).toBeTruthy();
  expect(file(store).items).toHaveLength(10);
  state.resizeGrid({ rows: 8, cols: 8 });
  expect(file(store)).toEqual(strip);
  expect(Object.values(store.getState().puzzle.answer.surfaces).map(s => s.cellId))
    .toEqual(expect.arrayContaining([cell(4, 2), cell(4, 6)]));
  state.undo();
  expect(file(store).items).toHaveLength(10);
  state.redo();
  expect(file(store)).toEqual(strip);
});

it('resolves opaque keys on the current grid, including a shared vertex key and moved cells', () => {
  const store = open(), state = store.getState(), b = view(store);
  const a = b.cell(1, 5)!.id, z = b.cell(5, 1)!.id, other = b.cell(0, 4)!.id;
  const shared = state.topology!.vertices.values().next().value!.id;
  const data = state.exportPuzzle();
  const rename = (s: string, from: string, to: string) => s.replaceAll(JSON.stringify(from), JSON.stringify(to));
  expect(view(store).cells.has('cell-99-97')).toBe(false);
  expect(state.importPuzzle(rename(rename(data, a, shared), z, '0004'))).toBe(true);
  expect(file(store)).toEqual(strip);
  expect(transferCell(view(store), 'chain-copy', shared)?.id).toBe('0004');
  for (const id of [a, 'cell-99-97']) {
    expect(transferCell(view(store), 'chain-copy', id)).toBeUndefined();
    expect(state.addSurface({ layer: 'problem', cellId: id, color: '#d4d4d4' })).toBe('');
  }
  expect(state.importPuzzle(rename(rename(data, a, 'another'), other, a))).toBe(true);
  expect(transferCell(view(store), 'chain-copy', a)?.id).toBe(view(store).cell(4, 0)!.id);
  expect(file(store)).toEqual(strip);
});

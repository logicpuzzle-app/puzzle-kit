import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { lattice } from '../constraints/helpers/lattice';
import { listIssue, readListInput } from '../constraints/helpers/boardLists';
import { boardPlan } from '../rule-kit/boardPlan';
import { readFleet, fleetItem } from '../rule-kit/fleet';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { nativeShape, prepareRuleBoard } from '../rule-kit/nativeProgram';
import { solverBoard } from '../rule-kit/solverBoard';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const constraints: Constraint[] = [
  { type: 'tool', tool: 'tapa:grey' }, { type: 'tool', tool: 'tapa:panel' },
  { type: 'tool', tool: 'ring-runs' },
  { type: 'rule', rule: { type: 'placement', operator: 'fleet-in-white' } },
  { type: 'rule', rule: { type: 'whiteClues' } }, { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
];
const grey = (c: number[]) => ({ k: 'grey', c, v: 0 });
const fleet = fleetItem(['3', '1', '3']);
const sheet = { topo: 'square', size: 6, h: 6, w: 6, m: 'shade', params: [],
  items: [grey([4, 11, 20]), fleet], clues: [[11, [2]], [20, [1, 2]]] };
const plan = boardPlan(constraints)!;
const sample = ringSample(sheet, plan);
const program = { ...base, constraints, board: boardPlan(constraints, sample),
  collection: { no: 1, category: 'test', author: 'A' } };
const open = () => createProgramSession(program, 'Unnamed', true).store;
const file = (store: ReturnType<typeof open>) =>
  ringProblem(constraints, programRequest(program, store.getState(), 'check').puzzle);

it('selects a fleet and reserved cells by placement, even when the tools are shuffled', () => {
  expect(boardPlan([...constraints].reverse())).toEqual(plan);
  expect(plan.bounds.squareSides).toEqual([6, 8, 10]);
  expect(plan.background).toBe('reserved');
  expect(plan.list).toBe('fleet');
  expect(nativeShape(constraints)?.tools.has('fleet')).toBe(true);
  for (const i of [0, 1, 2, 3, 4, 5]) expect(boardPlan(constraints.filter((_, j) => j !== i))).toBeUndefined();
  for (const i of [0, 1, 2, 3]) expect(boardPlan([...constraints, constraints[i]])).toBeUndefined();
  expect(boardPlan([...constraints, { type: 'tool', tool: 'tapa:region' }])).toBeUndefined();
  expect(boardPlan(constraints.with(3, { type: 'rule', rule: { type: 'placement', operator: 'cover-pentominoes' } }))).toBeUndefined();
});

it('checks each ship row and its exact extent, without imposing an order on the supplied cells', () => {
  const panel = JSON.parse(fleet.t);
  const item = (p: object) => ({ ...fleet, t: JSON.stringify({ ...panel, ...p }) });
  expect(readFleet([item({ black: panel.black.toReversed() })], 36)).toEqual(['3', '1', '3']);
  expect(readListInput('fleet', '３、1, 3', 7)).toEqual(['3', '1', '3']);
  expect(listIssue('fleet', ['3', '1', '3'], 6)).toEqual({ message: 'grid.fleetArea', actual: 7, max: 6 });
  for (const list of [[], ['5'], [''], ['01'], ['03'], ['0'], ['-1']]) expect(() => fleetItem(list)).toThrow();
  for (const patch of [{ title: '' }, { h: 0 }, { w: 4 }, { h: 4 }, { w: 5 }, { extra: true }, { clues: [[0, 0, [1]]] },
    { black: panel.black.with(1, [0, 0]) }, { black: panel.black.with(1, [0, 3]) }, { black: panel.black.with(0, [0.1, 1]) },
    { black: panel.black.with(3, [1, 1]) }, { black: panel.black.slice(1) }])
    expect(() => readFleet([item(patch)], 36)).toThrow();
  expect(() => readFleet([fleet], 6)).toThrow();
  expect(() => readFleet([fleet, fleet], 36)).toThrow();
});

it('keeps empty gray cells white, rejects a missing reservation and preserves repeated lengths', () => {
  const store = open(), state = store.getState();
  expect(file(store)).toEqual(sheet);
  const { grid, problem } = solverBoard(state);
  const { result } = prepareRuleBoard(constraints, grid, problem);
  for (const slot of [4, 11, 20])
    expect(() => result({ status: 'unique', facts: { shade: Array(36).fill(0).with(slot, 1) } })).toThrow();
  const background = [...sample.background!];
  background[11] = false;
  expect(boardPlan(constraints, { ...sample, background })?.sample).toBeUndefined();
  for (const cells of [[11, 4], [11, 4, 11, 20], [4, 11, 20, 36]])
    expect(() => ringSample({ ...sheet, items: [grey(cells), fleet] }, plan)).toThrow();
  const bad = structuredClone(problem);
  bad.surfaces = {};
  expect(() => prepareRuleBoard(constraints, grid, bad)).toThrow();
});

it('creates a number and the gray cell together, restores obscured answers and keeps gray after erasing a number', () => {
  const store = open(), state = store.getState();
  const b = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' })!;
  const cellId = b.cell(1, 2)!.id;
  expect(state.setRingClue('missing-cell', '1')).toBe(false);
  expect(state.addSurface({ layer: 'answer', cellId, color: '#000000' })).toBeTruthy();
  expect(state.setRingClue(cellId, '1,1')).toBe(true);
  expect(file(store).items[0].c).toEqual([4, 8, 11, 20]);
  expect(Object.keys(store.getState().puzzle.answer.surfaces)).toHaveLength(0);
  state.undo();
  expect(file(store)).toEqual(sheet);
  expect(Object.keys(store.getState().puzzle.answer.surfaces)).toHaveLength(1);
  state.redo();
  expect(state.setRingClue(cellId, '')).toBe(true);
  expect(file(store).items[0].c).toEqual([4, 8, 11, 20]);
  expect(file(store).clues).toEqual(sheet.clues);
  state.undo();
  const mark = Object.values(store.getState().puzzle.problem.surfaces).find(s => s.cellId === cellId)!;
  state.removeSurface(mark.id);
  expect(file(store)).toEqual(sheet);
  state.undo();
  expect(file(store).items[0].c).toEqual([4, 8, 11, 20]);
  expect(file(store).clues).toContainEqual([8, [1, 1]]);
});

it('binds both the number and its gray surface to the current cell across renames and swaps', () => {
  const store = open(), state = store.getState();
  const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' })!;
  const a = board.cell(1, 2)!.id, b = board.cell(2, 3)!.id;
  const raw = state.exportPuzzle();
  for (const [from, to, slot] of [[a, b, 8], [b, a, 15]] as const) {
    const source = raw.replaceAll(JSON.stringify(from), '"9901"').replaceAll(JSON.stringify(to), '"t|p"');
    expect(store.getState().importPuzzle(source)).toBe(true);
    const current = store.getState();
    expect(current.setRingClue(from, '2')).toBe(false);
    expect(current.setRingClue('9901', '2')).toBe(true);
    expect(file(store).items[0].c).toEqual([4, slot, 11, 20].sort((x, y) => x - y));
    expect(file(store).clues).toContainEqual([slot, [2]]);
    current.undo();
    expect(file(store)).toEqual(sheet);
  }
});

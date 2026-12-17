import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { sizeIssue } from '../constraints/helpers/boardBounds';
import { lattice } from '../constraints/helpers/lattice';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { solverBoard } from '../rule-kit/solverBoard';
import { exampleFile, ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const constraints: Constraint[] = [
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'ring-runs' },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'torus' } },
  { type: 'rule', rule: { type: 'ringRuns' } }, { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
];
const standard: Constraint[] = constraints.with(3, { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } });
const sheet = { topo: 'torus', size: 3, h: 3, w: 4, m: 'shade', params: [], items: [],
  clues: Array.from({ length: 11 }, (_, i) => [i, [i % 4 === 1 ? 0 : 1]]) };
const plan = boardPlan(constraints)!;
const sample = ringSample(sheet, plan);
const program = { ...base, constraints, board: boardPlan(constraints, sample),
  collection: { no: 1, category: 'test', author: 'A' } };

it('distinguishes unlabelled constraint sets by grid and clue type, independent of order', () => {
  expect(boardPlan([...constraints].reverse())).toEqual(plan);
  expect(plan.ringGrid).toBe('torus');
  expect(boardPlan(standard)?.ringGrid).toBeUndefined();
  for (const i of [2, 4, 5]) expect(boardPlan(constraints.filter((_, j) => i !== j))).toBeUndefined();
  for (const rule of [{ type: 'tapaBoard', grid: 'square' }, { type: 'placement', operator: 'second-ring' },
    { type: 'annotation', operator: 'single-cycle' }, { type: 'readClue', operator: 'counts' }])
    expect(boardPlan([...constraints, { type: 'rule', rule }])).toBeUndefined();
  for (const grid of ['cylinder', 'triangle', 'TORUS'])
    expect(boardPlan(constraints.with(3, { type: 'rule', rule: { type: 'tapaBoard', grid } }))).toBeUndefined();
});

it('requires at least three rows and columns only where the two neighbors must be distinct', () => {
  for (const [r, c] of [[2, 4], [3, 1], [4, 2], [51, 3], [2.5, 5], [41, 40]]) {
    expect(sizeIssue(plan.bounds, r, c)).toBeDefined();
    expect(() => ringSample({ ...sheet, size: r, h: r, w: c, clues: [] }, plan)).toThrow();
  }
  for (const [r, c] of [[3, 3], [3, 4], [4, 3], [32, 50], [40, 40]])
    expect(sizeIssue(plan.bounds, r, c)).toBeUndefined();
  expect(sizeIssue(boardPlan(standard)!.bounds, 1, 2)).toBeUndefined();
});

it('rejects a different grid in a sample and in the provider description', () => {
  for (const topo of ['square', 'hex', null, undefined]) expect(() => ringSample({ ...sheet, topo }, plan)).toThrow();
  expect(() => ringSample(sheet, boardPlan(standard)!)).toThrow();
  const description = { id: base.doc.id, key: 'sample', shapes: [], paintClues: false,
    composite: false, modes: 'shade', constraints: [...constraints].reverse() };
  expect(exampleFile(program, description)).toBe('/rule-tapa/data/sample.json');
  for (const bad of [{ shapes: [[6, 6, 6]] }, { composite: true }, { constraints: standard }, { paintClues: true }])
    expect(() => exampleFile(program, { ...description, ...bad })).toThrow();
});

it('preserves the wrapped corners, grid and shape when editing, undoing and reading solver marks', () => {
  const { store } = createProgramSession(program, 'Example', true);
  const state = store.getState();
  const exportProblem = () => ringProblem(constraints, programRequest(program, store.getState(), 'judge').puzzle);
  expect(state.workspaceWrap).toBe(true);
  expect(exportProblem()).toEqual(sheet);
  const first = lattice({ ...state, referenceMode: 'topology' })!.cell(0, 0)!.id;
  expect(state.setRingClue(first, '0')).toBe(true);
  expect(exportProblem().clues).toContainEqual([0, [0]]);
  state.undo();
  expect(exportProblem()).toEqual(sheet);
  const view = solverBoard(store.getState());
  const { result } = prepareRuleBoard(constraints, view.grid, view.problem);
  expect(() => result({ status: 'unique', facts: { shade: Array(12).fill(0).with(0, 1) } })).toThrow('Shaded white clue');
  expect(() => result({ status: 'unique', facts: { shade: Array(12).fill(0).with(11, 1) } })).not.toThrow();
  const ordinary = createProgramSession({ ...program, constraints: standard, board: boardPlan(standard) }, 'Square');
  expect(ordinary.store.getState().workspaceWrap).toBe(false);
});

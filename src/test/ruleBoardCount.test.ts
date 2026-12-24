import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import stars from '../../e2e/fixtures/star-counts.json';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { nativeShape } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import type { Constraint } from '../rule-kit/sets';
import { solverBoard } from '../rule-kit/solverBoard';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const constraints: Constraint[] = [
  { type: 'rule', rule: { type: 'placement', operator: 'wall-endpoints' } },
  { type: 'tool', tool: 'tapa:label' }, { type: 'tool', tool: 'ring-runs' },
  { type: 'rule', rule: { type: 'whiteClues' } }, { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
];
const plan = boardPlan(constraints)!;
const label = (v: number) => ({ k: 'label', c: [], v, t: '地雷 ' + v + ' 個' });
const sheet = { h: 6, w: 6, size: 6, topo: 'square', m: 'shade', params: [], clues: [[2, [2]]], items: [label(3)] };
const session = (example = true) => createProgramSession({ ...base, constraints, board:
  boardPlan(constraints, ringSample(sheet, plan)) }, 'Another name', example).store;

it('resolves a board count from its placement and tool together, regardless of the name or rule order', () => {
  expect(boardPlan([...constraints].reverse())).toMatchObject({ count: 'wallEndpoints', clusterSize: false });
  expect(nativeShape(constraints)?.tools).toEqual(new Set(['ring-runs', 'wallEndpoints']));
  for (const bad of [constraints.slice(1), ...[1, 2, 3, 4].map(i => constraints.filter((_, j) => i !== j)),
    [constraints[0], ...constraints], [constraints[1], ...constraints]]) {
    expect(boardPlan(bad)).toBeUndefined();
    expect(nativeShape(bad)).toBeNull();
  }
  const sample = ringSample(sheet, plan);
  expect(ringProblem(constraints, sample)).toEqual(sheet);
  expect(sample).toMatchObject({ wallEndpoints: 3 });
  expect(sample.cells[2]).toBe('seq:2');
  expect(boardPlan(constraints.slice(2), sample)?.sample).toBeUndefined();
  expect(boardPlan(constraints, { ...sample, clusterSize: 1 })?.sample).toBeUndefined();
});

it('rejects missing or duplicated labels, conflicting display text, cell references and invalid quantities', () => {
  const a = label(3);
  for (const items of [[], [a, a], [null], [{ ...a, k: 'sym' }], [{ ...a, c: [0] }], [{ ...a, c: undefined }],
    [{ ...a, t: label(4).t }], [{ ...a, extra: true }], [label(-1)], [label(1.5)], [label(37)]])
    expect(() => ringSample({ ...sheet, items }, plan)).toThrow();
  for (const n of [5, 7, 9, 11]) expect(() => ringSample({ ...sheet, size: n, h: n, w: n }, plan)).toThrow();
  const original = ringSample(sheet, plan);
  for (const wallEndpoints of [undefined, null, false, '3', 1.1, -1, 37, Infinity])
    expect(boardPlan(constraints, { ...original, wallEndpoints })?.sample).toBeUndefined();
  for (const n of [0, 36]) {
    const data = { ...sheet, items: [label(n)] };
    expect(ringProblem(constraints, ringSample(data, plan))).toEqual(data);
  }
});

it('keeps zero through history, replaces stale solver input and restricts changes to the right editor', () => {
  const store = session();
  const state = store.getState();
  const read = () => programRequest(constraints, store.getState(), 'check').puzzle;
  expect(state.canUndo()).toBe(false);
  expect(state.setClusterSize(1)).toBe(false);
  for (const n of [-1, 37, 1.5, NaN]) expect(state.setRuleCount('wallEndpoints', n)).toBe(false);
  expect(state.setRuleCount('wallEndpoints', 3)).toBe(true);
  expect(state.canUndo()).toBe(false);
  const before = solverBoard(state);
  expect(state.setRuleCount('wallEndpoints', 0)).toBe(true);
  expect(before.matches(store.getState())).toBe(false);
  expect(ringProblem(constraints, read())).toEqual({ ...sheet, items: [label(0)] });
  state.undo();
  expect(ringProblem(constraints, read())).toEqual(sheet);
  state.redo();
  expect(read().wallEndpoints).toBe(0);
  state.setActiveLayer('answer');
  expect(state.setRuleCount('wallEndpoints', 1)).toBe(false);
  const [star] = readRuleRuntime(stars, puzzleKitHost).programs;
  const old = createProgramSession(star, 'Third label', true).store.getState();
  expect(old.setRuleCount('wallEndpoints', 2)).toBe(false);
  expect(old.setRuleCount('clusterSize', 0)).toBe(false);
  expect(old.setClusterSize(144)).toBe(true);
});

it('validates parameters again when preparing an imported board, even without a sample', () => {
  const state = session(false).getState();
  const read = () => programRequest(constraints, state, 'judge').puzzle;
  expect(read().wallEndpoints).toBe(0);
  for (const params of [undefined, null, [], {}, { wallEndpoints: null }, { wallEndpoints: '3' },
    { clusterSize: 1 }, { wallEndpoints: 3, clusterSize: 1 }, { wallEndpoints: 65 }]) {
    state.puzzle.problem.ruleParameters = params as typeof state.puzzle.problem.ruleParameters;
    expect(read).toThrow();
  }
});

it('does not truncate a count or redraw a smaller problem when the count would exceed its area', () => {
  const store = session(false);
  const state = store.getState();
  expect(state.setRuleCount('wallEndpoints', 37)).toBe(true);
  state.resizeGrid({ rows: 6, cols: 6 });
  expect(store.getState().grid.rows).toBe(8);
  expect(store.getState().puzzle.problem.ruleParameters).toEqual({ wallEndpoints: 37 });
  expect(state.setRuleCount('wallEndpoints', 2)).toBe(true);
  state.resizeGrid({ rows: 6, cols: 6 });
  expect(store.getState().grid.rows).toBe(6);
  expect(store.getState().puzzle.problem.ruleParameters).toEqual({ wallEndpoints: 2 });
  state.newPuzzle({ rows: 10, cols: 10 });
  expect(store.getState().puzzle.problem.ruleParameters).toEqual({ wallEndpoints: 0 });
});

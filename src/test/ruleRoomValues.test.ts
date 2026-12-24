import { expect, it } from 'vitest';
import fixture from '../../e2e/fixtures/room-values.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { inputDomain } from '../constraints/helpers/numberDomain';
import { lattice } from '../constraints/helpers/lattice';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import { createEmptyElements } from '../store/slices/elements/state';

const [program] = readRuleRuntime(fixture, puzzleKitHost).programs;
const { constraints } = program;
const sample = fixture.records[0].boardSample;
const example = () => createProgramSession(program, 'Another name', true).store;
const digit = { layer: 'answer', position: 'center', color: '#1155aa', size: 'large' } as const;

it('binds a number action to a value output and requires exactly one supported range', () => {
  const plan = boardPlan([...constraints].reverse(), sample)!;
  expect(plan.answer).toBe('number');
  expect(plan.sample).toEqual(sample);
  const without = constraints.filter(c => c.type !== 'rule' || c.rule.type !== 'numberRange');
  expect(boardPlan(without)).toBeUndefined();
  expect(boardPlan(constraints.filter(c => c.type !== 'tool' || c.tool !== 'region'))).toBeUndefined();
  expect(boardPlan([...constraints, { type: 'rule', rule: { type: 'numberRange', max: 3 } }])).toBeUndefined();
  expect(boardPlan(constraints.map(c => c.type === 'output' ? { ...c, layer: 'shade' } : c))).toBeUndefined();
  for (const max of [0, -1, 1.5, 2501, 'unknown', 'sudoku']) {
    expect(boardPlan([...without, { type: 'rule', rule: { type: 'numberRange', max } }])).toBeUndefined();
  }
  const given = (value: number) => ({ ...sample, cells: [value, null, null, null] });
  for (const max of [3, 'longSide']) {
    const rule = { type: 'rule', rule: { type: 'numberRange', max } } as const;
    const limit = typeof max === 'number' ? 3 : 2;
    expect(boardPlan([...without, rule], given(limit))?.sample).toEqual(given(limit));
    expect(boardPlan([...without, rule], given(limit + 1))?.sample).toBeUndefined();
  }
  for (const n of [0, 3]) expect(boardPlan(constraints, given(n))?.sample).toBeUndefined();
  const split = { ...sample, h: 1, w: 4, borders: [1, 0, 0], cells: [1, 3, null, null] };
  expect(boardPlan(constraints, split)?.sample).toEqual(split);
  expect(boardPlan(constraints, { ...split, cells: [2, 3, null, null] })?.sample).toBeUndefined();
});

it('recomputes room limits, protects the givens, and restores the displaced answer with the same record ID', () => {
  const store = example();
  const state = store.getState();
  const b = lattice({ ...state, referenceMode: 'topology' })!;
  const cellId = b.cell(0, 1)!.id;
  const limit = () => inputDomain(store.getState(), 'answer', cellId)?.max;
  const check = () => programRequest(constraints, store.getState(), 'check');
  expect(check().state.value).toEqual([1, null, null, 1]);
  expect(programRequest(constraints, state, 'judge').state.value).toEqual([1, 0, 0, 1]);
  expect(limit()).toBe(2);
  expect(inputDomain(state, 'answer', 'cell-99-99')?.max).toBe(0);
  expect(state.addNumber({ ...digit, value: '1', cellId: b.cell(0, 0)!.id })).toBe('');
  expect(state.addNumber({ ...digit, value: '3', cellId })).toBe('');
  expect(state.canUndo()).toBe(false);
  const answer = state.addNumber({ ...digit, value: '2', cellId });
  expect(check().state.value).toEqual([1, 2, null, 1]);
  state.addNumber({ ...digit, layer: 'problem', value: '1', cellId });
  expect(check().state.value).toEqual([1, 1, null, 1]);
  expect(Object.keys(store.getState().puzzle.answer.numbers)).toEqual([]);
  state.undo();
  expect(store.getState().puzzle.answer.numbers[answer]).toMatchObject({ cellId, value: '2' });
  state.redo();
  expect(limit()).toBe(0);
  state.undo();
  for (const line of Object.values(state.puzzle.problem.lines)) state.removeLine(line.id);
  expect(limit()).toBe(4);
  state.setActiveLayer('answer');
  state.updateNumber(answer, '4');
  expect(check().state.value).toEqual([1, 4, null, 1]);
  state.undo();
  state.undo();
  state.undo();
  expect(limit()).toBe(2);
  expect(check().state.value).toEqual([1, 2, null, 1]);
});

it('submits a value at the resolved cell even with a colliding vertex and rejects missing and duplicate references', () => {
  const store = example();
  expect(store.getState().importPuzzle(JSON.stringify(opaque))).toBe(true);
  const { grid, topology, useTopology } = store.getState();
  const problem = createEmptyElements(), answer = createEmptyElements();
  const state = { grid, topology, useTopology, currentSchemaId: null, puzzle: { problem, answer } };
  const request = () => programRequest(constraints, state, 'check').state.value;
  problem.numbers.g = { ...digit, layer: 'problem', cellId: 'cell-0-0', value: '2', id: 'g' };
  answer.numbers.a = { ...digit, cellId: 'a|b', value: '4', id: 'a' };
  expect(request()).toEqual([4, 2, null, null]);
  for (const cellId of ['a|b', 'cell-0-0', 'cell-88-99']) {
    answer.numbers.b = { ...digit, cellId, value: '1', id: 'b' };
    expect(request).toThrow();
  }
  delete answer.numbers.b;
  for (const value of ['0', '5', '02', '?', '1.0']) {
    answer.numbers.a.value = value;
    expect(request).toThrow();
  }
  answer.numbers.a.value = '1';
  problem.numbers.g.value = '5';
  expect(request).toThrow();
});

it('restores only the open cells and rejects solver digits that disagree with the problem or range', () => {
  const state = example().getState();
  const view = solverBoard(state);
  const { result } = prepareRuleBoard(constraints, view.grid, view.problem);
  const read = (value: number[]) => view.result(result({ status: 'unique', facts: { value } })).answer!;
  const answer = read([1, 2, 2, 1]);
  expect(Object.values(answer.numbers)).toHaveLength(2);
  expect(programRequest(constraints, { ...state, puzzle: { ...state.puzzle, answer } }, 'judge').state.value)
    .toEqual([1, 2, 2, 1]);
  for (const bad of [[1, 3, 2, 1], [1, 0, 2, 1], [2, 2, 2, 1]]) expect(() => read(bad)).toThrow();
});

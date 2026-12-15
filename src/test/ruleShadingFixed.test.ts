import { expect, it } from 'vitest';
import fixture from '../../e2e/fixtures/fixed-circles.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { puzzleKitHost } from '../rule-kit/host';
import { shadingRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { fixedAppearance, shadingPlan } from '../rule-kit/shadingPlan';
import { createEmptyElements } from '../store/slices/elements/state';
import type { Constraint } from '../rule-kit/sets';

const [program] = readRuleRuntime(fixture, puzzleKitHost).programs;
const { constraints } = program;
const example = () => createProgramSession(program, 'Renamed', true).store;
const surface = { layer: 'answer', color: '#000' } as const;
const symbol = { pointType: 'cell', layer: 'problem', color: '#000', size: 'large', rotation: 0 } as const;

it('requires each fixed clue to have an installed rule, with no fallback for unknown samples', () => {
  const sample = fixture.records[0].boardSample;
  expect(shadingPlan(constraints, sample)?.sample).toEqual(sample);
  const missing = constraints.filter(c => c.type !== 'rule' || c.rule.type !== 'givenColors');
  expect(shadingPlan(missing, sample)).toBeUndefined();
  for (const clue of ['gray', 'sea', 1, 'question', 'circle']) {
    expect(shadingPlan(constraints, { ...sample, cells: sample.cells.map(() => clue) })?.sample).toBeUndefined();
  }
  for (const tool of ['gray', 'sea']) expect(shadingPlan([...constraints, { type: 'tool', tool }])).toBeUndefined();
});

it('answers only the open cells and leaves a conflicting imported answer visible to the checker', () => {
  const store = example();
  const state = store.getState();
  expect(state.canUndo()).toBe(false);
  expect(shadingRequest(constraints, state, 'check').state.shade).toEqual([1, null, 1, 0, 0, 0, 0, 0, 0]);
  expect(shadingRequest(constraints, state, 'judge').state.shade).toEqual([1, 0, 1, 0, 0, 0, 0, 0, 0]);
  for (const { cellId } of Object.values(state.puzzle.problem.symbols)) {
    expect(state.addSurface({ ...surface, cellId })).toBe('');
    expect(state.addSymbol({ ...symbol, cellId, layer: 'answer', symbolType: 'cross' })).toBe('');
  }
  const answer = createEmptyElements();
  const white = Object.values(state.puzzle.problem.symbols).find(s => s.symbolType === 'circle')!;
  answer.surfaces.import = { ...surface, id: 'import', cellId: white.cellId };
  const changed = { ...state, puzzle: { ...state.puzzle, answer } };
  expect(shadingRequest(constraints, changed, 'check').state.shade.filter(v => v === 1)).toHaveLength(3);
});

it('binds circles to current cells and rejects unknown, overlapping and wrong-kind marks', () => {
  const store = example();
  expect(store.getState().importPuzzle(JSON.stringify(opaque))).toBe(true);
  const problem = createEmptyElements(), answer = createEmptyElements();
  const state = { ...store.getState(), currentSchemaId: null, puzzle: { problem, answer } };
  const mark = { ...symbol, id: 'mark', cellId: 'a|b', symbolType: 'circle-filled' };
  const check = () => shadingRequest(constraints, state, 'check');
  problem.symbols.mark = mark;
  expect(check().state.shade).toEqual([1, null, null, null]);
  for (const patch of [{ cellId: 'a|b ' }, { cellId: 'cell-1-1' }, { pointType: 'vertex' as const },
    { symbolType: 'square' }]) {
    problem.symbols.mark = { ...mark, ...patch };
    expect(check).toThrow();
  }
  problem.symbols.mark = mark;
  problem.symbols.copy = { ...mark, id: 'copy', symbolType: 'circle' };
  expect(check).toThrow();
});

it.each(['gray', 'sea'] as const)('replaces %s, numbers and player marks in one undoable edit', clue => {
  const store = example();
  const state = store.getState();
  const cs: Constraint[] = [
    { type: 'tool', tool: 'number' }, { type: 'tool', tool: clue },
    { type: 'rule', rule: clue === 'gray' ? { type: 'whiteClues' } : { type: 'islands', target: 'white' } },
    { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  ];
  const { cellId } = Object.values(state.puzzle.problem.symbols)[0];
  store.setState({ puzzle: { ...state.puzzle, problem: createEmptyElements() } });
  const check = () => shadingRequest(cs, store.getState(), 'check');
  const numeric = { layer: 'problem', cellId, color: '#000', position: 'center', size: 'large', value: '3' } as const;
  state.addNumber(numeric);
  state.addSurface({ ...surface, cellId });
  expect(check().puzzle.cells).toContain(3);
  state.addSurface({ layer: 'problem', color: fixedAppearance(clue).color, cellId });
  expect(check().puzzle.cells).toContain(clue);
  expect(check().state.shade.filter(v => v !== null)).toEqual([clue === 'gray' ? 0 : 1]);
  expect(store.getState().puzzle.answer.surfaces).toEqual({});
  expect(state.addSurface({ ...surface, cellId })).toBe('');
  state.undo();
  expect(check().puzzle.cells).toContain(3);
  expect(check().state.shade).toContain(1);
  state.redo();
  expect(check().puzzle.cells).toContain(clue);
  state.addNumber(numeric);
  expect(check().puzzle.cells).toContain(3);
  expect(state.addSurface({ ...surface, cellId })).not.toBe('');
});

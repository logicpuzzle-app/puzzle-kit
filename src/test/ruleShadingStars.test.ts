import { expect, it } from 'vitest';
import fixture from '../../e2e/fixtures/star-counts.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { puzzleKitHost } from '../rule-kit/host';
import { shadingRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { shadingPlan } from '../rule-kit/shadingPlan';
import { solverBoard } from '../rule-kit/solverBoard';
import { createEmptyElements } from '../store/slices/elements/state';
import { lattice } from '../constraints/helpers/lattice';

const [program] = readRuleRuntime(fixture, puzzleKitHost).programs;
const { constraints } = program;
const { boardSample } = fixture.records[0];
const example = () => createProgramSession(program, 'A second label', true).store;
const mark = { symbolType: 'star-filled', layer: 'answer', pointType: 'cell',
  rotation: 0, color: '#000', size: 'large' } as const;

it('reads the quota from the board and gates it by the action and count parameter', () => {
  const plan = shadingPlan([...constraints].reverse(), boardSample);
  expect(plan).toMatchObject({ answer: 'star', clusterSize: true, sample: boardSample });
  const legacy = { ...boardSample, clusterSize: undefined };
  expect(shadingPlan(constraints, legacy)?.sample?.clusterSize).toBe(1);
  for (const clusterSize of [0, null, '1', -1, 1.5, 145, Number.NaN]) {
    expect(shadingPlan(constraints, { ...boardSample, clusterSize })?.sample).toBeUndefined();
  }
  const cs = constraints.map(c => c.type === 'rule' ? { ...c, rule: { ...c.rule, count: 2 } } : c);
  expect(shadingPlan(cs, boardSample)?.sample).toBeUndefined();
  expect(shadingPlan(constraints.map(c => c.type === 'action' ? { ...c, action: 'shade' } : c))).toBeUndefined();
});

it('invalidates a running solver, restores the count in history, and reads it back from an export', () => {
  const store = example();
  const state = store.getState();
  const check = () => shadingRequest(constraints, store.getState(), 'check');
  expect(check().puzzle).toEqual(boardSample);
  const view = solverBoard(state);
  expect(state.canUndo()).toBe(false);
  for (const n of [-1, 0, 1.1, 145]) expect(state.setClusterSize(n)).toBe(false);
  expect(state.setClusterSize(1)).toBe(true);
  expect(view.matches(store.getState())).toBe(false);
  expect(check().puzzle.clusterSize).toBe(1);
  state.undo();
  expect(check().puzzle.clusterSize).toBe(2);
  state.redo();
  expect(check().puzzle.clusterSize).toBe(1);
  state.setActiveLayer('answer');
  expect(state.setClusterSize(2)).toBe(false);
  const fresh = example();
  expect(fresh.getState().importPuzzle(state.exportPuzzle())).toBe(true);
  expect(shadingRequest(constraints, fresh.getState(), 'check').puzzle.clusterSize).toBe(1);
  expect(shadingRequest(constraints, example().getState(), 'check').puzzle.clusterSize).toBe(2);
});

it('replaces a star with an exclusion and restores the full mark in a single undo', () => {
  const store = example();
  const state = store.getState();
  const cellId = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' })!.cell(0, 0)!.id;
  state.setActiveLayer('answer');
  const check = () => shadingRequest(constraints, store.getState(), 'check').state.shade;
  expect(check().every(v => v === null)).toBe(true);
  state.addSymbol({ ...mark, cellId });
  expect(check()[0]).toBe(1);
  state.addSymbol({ ...mark, cellId, symbolType: 'cross' });
  expect(check()[0]).toBe(0);
  expect(check()[1]).toBeNull();
  expect(shadingRequest(constraints, store.getState(), 'judge').state.shade).toEqual(Array(9).fill(0));
  state.undo();
  expect(check()[0]).toBe(1);
  state.redo();
  expect(check()[0]).toBe(0);
});

it('keeps star answers on current cells and rejects foreign, duplicate or unsupported values', () => {
  const store = example();
  expect(store.getState().importPuzzle(JSON.stringify(opaque))).toBe(true);
  const problem = createEmptyElements(), answer = createEmptyElements();
  const state = { ...store.getState(), currentSchemaId: null, puzzle: { problem, answer } };
  const check = () => shadingRequest(constraints, state, 'check');
  const given = { ...mark, id: 'mark', cellId: 'a|b' };
  answer.symbols.mark = given;
  expect(check().state.shade).toEqual([1, null, null, null]);
  for (const patch of [{ cellId: 'a|b ' }, { cellId: 'cell-1-1' }, { pointType: 'vertex' as const },
    { symbolType: 'circle' }]) {
    answer.symbols.mark = { ...given, ...patch };
    expect(check).toThrow();
  }
  answer.symbols.mark = given;
  answer.symbols.copy = { ...given, id: 'copy' };
  expect(check).toThrow();
  delete answer.symbols.copy;
  problem.ruleParameters = { clusterSize: 0 };
  expect(check).toThrow();
});

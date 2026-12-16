import { expect, it } from 'vitest';
import fixture from '../../e2e/fixtures/tile-boundaries.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { puzzleKitHost } from '../rule-kit/host';
import { shadingRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { shadingPlan } from '../rule-kit/shadingPlan';
import { solverBoard } from '../rule-kit/solverBoard';
import { createEmptyElements } from '../store/slices/elements/state';
import { gridSlots } from '../utils/gridReferences';
import { isInteriorEdge } from '../utils/lineUtils';
import { mergeLineOverlaps } from '../utils/lineOverlap';
import type { LineElement } from '../types';

const [program] = readRuleRuntime(fixture, puzzleKitHost).programs;
const { constraints } = program;
const sample = fixture.records[0].boardSample;
const example = () => createProgramSession(program, 'Other label', true).store;

it('requires both boundary tools, the matching rule and one typed slot per shared edge', () => {
  expect(shadingPlan([...constraints].reverse(), sample)).toMatchObject({ typedEdges: true, sample });
  for (const tool of ['edge-room-wall', 'edge-tile-seam']) {
    expect(shadingPlan(constraints.filter(c => c.type !== 'tool' || c.tool !== tool))).toBeUndefined();
  }
  expect(shadingPlan(constraints.filter(c => c.type !== 'rule' || c.rule.check !== 'oneTile'))).toBeUndefined();
  expect(shadingPlan([...constraints, { type: 'tool', tool: 'region' }])).toBeUndefined();
  expect(shadingPlan(constraints, { ...sample, borders: [] })?.sample).toBeUndefined();
  for (const edgeClues of [[], undefined, new Array(12), sample.edgeClues.slice(1),
    [...sample.edgeClues, null], ...[0, 'wall', '?'].map(t => [t, ...sample.edgeClues.slice(1)])]) {
    expect(shadingPlan(constraints, { ...sample, edgeClues })?.sample).toBeUndefined();
  }
});

it('preserves semantic boundaries in history and exports, independently of color and thickness', () => {
  const store = example();
  const state = store.getState();
  const read = () => shadingRequest(constraints, store.getState(), 'check').puzzle;
  const view = solverBoard(state);
  expect(state.canUndo()).toBe(false);
  expect(read()).toEqual(sample);
  const [line] = Object.values(state.puzzle.problem.lines);
  expect(line).toMatchObject({ boundaryClue: 'tile-seam', style: 'dashed' });
  state.removeLine(line.id);
  expect(view.matches(store.getState())).toBe(false);
  expect(read().edgeClues!.filter(Boolean)).toHaveLength(2);
  state.undo();
  expect(read()).toEqual(sample);
  state.redo();
  const { boundaryClue, edgeId, from, to, fromType, toType, lineTarget } = line;
  state.addLine({ boundaryClue, edgeId, from, to, fromType, toType, lineTarget,
    layer: 'problem', color: '#000', style: 'solid', thickness: 'thick' });
  expect(read()).toEqual(sample);
  const next = example();
  expect(next.getState().importPuzzle(state.exportPuzzle())).toBe(true);
  expect(shadingRequest(constraints, next.getState(), 'check').puzzle).toEqual(sample);
  expect(mergeLineOverlaps({ ...line, id: 'second' }, { [line.id]: line }, state.grid, state.topology).removed).toEqual([]);
});

it('projects by scoped incidence, rejecting a missing edge, mismatched ends and duplicate clues', () => {
  const store = example();
  expect(store.getState().importPuzzle(JSON.stringify(opaque))).toBe(true);
  const { grid, topology, useTopology } = store.getState();
  const problem = createEmptyElements();
  const state = { grid, topology, useTopology, currentSchemaId: null,
    puzzle: { problem, answer: createEmptyElements() } };
  const line: LineElement = { id: 'record', lineTarget: 'edge', layer: 'problem', style: 'solid', thickness: 'normal',
    color: '#000', boundaryClue: 'room-wall', edgeId: 'border / 1', from: 'c', to: 'a', fromType: 'vertex', toType: 'vertex' };
  const read = () => shadingRequest(constraints, state, 'check').puzzle.edgeClues;
  problem.lines.record = line;
  expect(isInteriorEdge('a', 'c', state)).toBe(true);
  expect(read()).toEqual(['room-wall', null, null, null]);
  problem.lines.record = { ...line, from: 'a', to: 'c', boundaryClue: 'tile-seam' };
  expect(read()).toEqual(['tile-seam', null, null, null]);
  problem.lines.second = { ...line, id: 'second' };
  expect(read).toThrow();
  delete problem.lines.second;
  for (const change of [{ edgeId: 'edge-v-0-1' }, { edgeId: 'border / 2' }, { to: 'missing' }, { from: undefined },
    { fromType: 'cell' as const }, { boundaryClue: undefined }, { directed: true }, { isFree: true }]) {
    problem.lines.record = { ...line, ...change };
    expect(read).toThrow();
  }
});

it('uses the playable area when deciding which Grid edges may store a boundary', () => {
  const grid = { ...example().getState().grid, marginLeft: 1, marginTop: 2, marginRight: 1, marginBottom: 1 };
  const ctx = { grid, topology: null, useTopology: false };
  const { vertex, cell } = gridSlots(grid);
  expect(isInteriorEdge(vertex(2, 1), vertex(3, 1), ctx)).toBe(false);
  expect(isInteriorEdge(vertex(2, 2), vertex(3, 2), ctx)).toBe(true);
  expect(isInteriorEdge(vertex(2, 2), vertex(2, 3), ctx)).toBe(false);
  expect(isInteriorEdge(vertex(3, 3), vertex(3, 2), ctx)).toBe(true);
  expect(isInteriorEdge(vertex(2, 2), vertex(4, 2), ctx)).toBe(false);
  expect(isInteriorEdge(vertex(2, 2), vertex(3, 2), { ...ctx, grid: { ...grid, voidCells: [cell(0, 0)] } })).toBe(false);
  expect(isInteriorEdge(vertex(2, 2), vertex(3, 2), { ...ctx, useTopology: true })).toBe(false);
});

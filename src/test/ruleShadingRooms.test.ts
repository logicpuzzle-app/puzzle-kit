import { expect, it } from 'vitest';
import fixture from '../../e2e/fixtures/room-shading-set.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { puzzleKitHost } from '../rule-kit/host';
import { shadingRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { shadingPlan } from '../rule-kit/shadingPlan';
import { createEmptyElements } from '../store/slices/elements/state';
import { lattice } from '../constraints/helpers/lattice';

const [program] = readRuleRuntime(fixture, puzzleKitHost).programs;
const { constraints } = program;
const { boardSample } = fixture.records[0];
const example = () => createProgramSession(program, 'Title', true).store;

it('loads a partition as editable edges, keeps zero and reflects undo and redo in the request', () => {
  const store = example();
  const board = () => shadingRequest(constraints, store.getState(), 'check').puzzle;
  const state = store.getState();
  expect(state.canUndo()).toBe(false);
  expect(board()).toEqual(boardSample);
  const b = lattice({ ...state, referenceMode: 'topology' })!;
  const cells = [b.cell(1, 0)!.id, b.cell(1, 1)!.id];
  const lines = Object.values(state.puzzle.problem.lines);
  expect(lines).toHaveLength(3);
  const divider = lines.find(l => cells.every(id => state.topology!.edges.get(l.edgeId!)!.adjacentCells.includes(id)))!;
  expect(divider).toMatchObject({ lineTarget: 'edge', fromType: 'vertex', toType: 'vertex' });
  state.removeLine(divider.id);
  expect(board().borders).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]);
  store.getState().undo();
  expect(board()).toEqual(boardSample);
  store.getState().redo();
  expect(board().borders![2]).toBe(0);
  expect(shadingRequest([...constraints].reverse(), example().getState(), 'judge').puzzle).toEqual(boardSample);
});

it('supports a room-only interface, rejecting malformed previews and undocumented marks', () => {
  const rooms = constraints.filter(c => c.type !== 'tool' || c.tool === 'region');
  const preview = { h: 2, w: 3, cells: Array(6).fill(null), borders: [0, 0, 1, 0, 0, 1, 1] };
  const plan = shadingPlan(rooms, preview);
  expect(plan?.sample).toEqual(preview);
  expect(plan?.number).toBeUndefined();
  expect(shadingPlan(rooms, boardSample)?.sample).toBeUndefined();
  expect(shadingPlan(constraints.filter(c => c.type !== 'tool' || c.tool !== 'region'))).toBeUndefined();
  for (const borders of [undefined, [], [0, 0, 0], [...preview.borders, 0], [0, 0, 1, 0, 0, 1, 2]]) {
    expect(shadingPlan(rooms, { ...preview, borders })?.sample).toBeUndefined();
  }
  const state = createProgramSession({ ...program, board: plan, constraints: rooms }, 'Borders only', true).store.getState();
  expect(state.toolSettings.currentTool).toBe('edge-normal');
  expect(shadingRequest(rooms, state, 'judge').puzzle).toEqual(preview);
  const other = example().getState();
  expect(() => shadingRequest(rooms, other, 'judge')).toThrow();
});

it('uses both cells of an actual shared edge and rejects stale or conflicting endpoints', () => {
  const store = example();
  expect(store.getState().importPuzzle(JSON.stringify(opaque))).toBe(true);
  const { grid, topology, useTopology } = store.getState();
  const problem = createEmptyElements();
  const state = { grid, topology, useTopology, currentSchemaId: null,
    puzzle: { problem, answer: createEmptyElements() } };
  // The same characters occur as vertex and cell IDs. Use typed incidence.
  const line = { id: 'record', lineTarget: 'edge', layer: 'problem', style: 'solid', thickness: 'normal',
    color: '#000000', edgeId: 'border / 1', from: 'c', to: 'a', fromType: 'vertex', toType: 'vertex' } as const;
  const request = () => shadingRequest(constraints, state, 'check').puzzle.borders;
  problem.lines.record = line;
  expect(request()).toEqual([1, 0, 0, 0]);
  problem.lines.record = { ...line, from: 'a', to: 'c' };
  expect(request()).toEqual([1, 0, 0, 0]);
  problem.lines.record = { ...line, from: undefined, to: undefined, fromType: undefined, toType: undefined };
  expect(request()).toEqual([1, 0, 0, 0]);
  for (const wrong of [{ ...line, from: undefined }, { ...line, edgeId: 'edge-v-0-1' }, { ...line, edgeId: 'border / 2' },
    { ...line, to: 'vertex-99-99' }, { ...line, lineTarget: 'cell' as const }, { ...line, isFree: true }]) {
    problem.lines.record = wrong;
    expect(request).toThrow();
  }
});

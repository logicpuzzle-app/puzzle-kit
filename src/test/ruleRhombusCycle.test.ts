import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { faceMesh, faceTargets } from '../constraints/helpers/faceMesh';
import { lattice } from '../constraints/helpers/lattice';
import { polygonBoards } from '../constraints/helpers/polygonBoards';
import { boardPlan } from '../rule-kit/boardPlan';
import { faceLayout } from '../rule-kit/faceMesh';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { collectionExchange, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const format = 'rhombuses';
const constraints: Constraint[] = [
  { type: 'tool', tool: 'ring-runs' },
  { type: 'rule', rule: { type: 'tapaBoard', geometry: format, grid: 'poly' } },
  { type: 'rule', rule: { type: 'readClue', operator: 'rhombus-contacts' } },
  { type: 'rule', rule: { type: 'placement', operator: 'rhombus-cycle' } },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
];
const plan = boardPlan(constraints)!;
const [base] = readRuleRuntime(checker, puzzleKitHost).programs;

function example(side: number) {
  const { active, slots } = faceMesh(format, side, side);
  const cells = Array.from({ length: side ** 2 }, (_, i) => active.has(i) ? null : 'unused');
  const sample = { h: side, w: side, cells: cells.with(slots[11], 'seq:6') };
  return { ...faceLayout(format, sample).puzzle, pc: 1 };
}

function session() {
  const sample = ringSample(example(5), plan);
  const program = { ...base, constraints, board: boardPlan(constraints, sample),
    collection: { no: 1, category: 'other', author: 'A' } };
  const { store } = createProgramSession(program, 'Untitled', true);
  const targets = () => faceTargets(format, lattice({ ...store.getState(), referenceMode: 'topology' }))!;
  const message = () => collectionExchange(programRequest(program, store.getState(), 'check')).payload;
  const shade = () => (message().state as { shade: (number | null)[] }).shade;
  return { state: store.getState(), store, targets, message, shade };
}

it('binds the paintable flag to one cycle condition, rejecting a missing or conflicting rule', () => {
  expect(plan.ring).toBe(format);
  expect(plan.numberClues).toBeUndefined();
  expect(boardPlan([...constraints, { type: 'rule', rule: { type: 'whiteClues' } }])).toBeUndefined();
  for (const [i] of constraints.entries()) expect(boardPlan(constraints.filter((_, j) => i !== j))).toBeUndefined();
  for (const { side, size, adj, faces } of polygonBoards(format)) {
    const data = example(side);
    expect(data).toMatchObject({ size, w: 6, h: size * 2 + 2, clues: [[11, [6]]] });
    expect(faces).toHaveLength(size === 2 ? 24 : 35);
    expect(faces[0].points).toEqual([[1.5, 0], [2, .866], [1.5, 1.732], [1, .866]]);
    expect(adj[0]).toEqual([2, 3]);
    expect(adj[3]).toEqual([0, 6, 8]);
    expect(ringSample(data, plan)?.cells).toContain('seq:6');
    for (const pc of [0, false, 2, undefined]) expect(() => ringSample({ ...data, pc }, plan)).toThrow();
    expect(() => ringSample({ ...data, clues: [[1, [12]]] }, plan)).toThrow();
  }
});

it('keeps ink, white and unknown separate on a numbered diamond and submits shading only', () => {
  const { state, targets, message, shade } = session();
  const { cellId } = targets()[11];
  state.setActiveLayer('answer');
  expect(shade()[11]).toBeNull();
  expect(state.addSurface({ cellId, layer: 'answer', color: '#cfcfcf', displayMode: 'dot' })).toBeTruthy();
  expect(shade()[11]).toBe(0);
  state.undo();
  expect(shade()[11]).toBeNull();
  expect(state.addSurface({ cellId, layer: 'answer', color: '#000000' })).toBeTruthy();
  expect(message().state).toEqual({ shade: Array(24).fill(null).with(11, 1) });
  state.setActiveLayer('problem');
  expect(state.setRingClue(cellId, '1,3')).toBe(true);
  expect(message().puzzle.clues).toEqual([[11, [1, 3]]]);
  expect(shade()[11]).toBe(1);
  state.undo();
  expect(message().puzzle.clues).toEqual([[11, [6]]]);
  expect(shade()[11]).toBe(1);
});

it('retains the same diamond on growth and rejects input to a removed face', () => {
  const { state, store, targets, message, shade } = session();
  const original = targets()[11];
  state.setActiveLayer('answer');
  expect(state.addSurface({ cellId: original.cellId, layer: 'answer', color: '#000000' })).toBeTruthy();
  state.setActiveLayer('problem');
  state.resizeGrid({ rows: 6, cols: 6 });
  expect(targets()).toHaveLength(35);
  expect(targets()[11].cellId).toBe(original.cellId);
  expect(shade()[11]).toBe(1);
  const { cellId } = targets()[34];
  expect(state.setRingClue(cellId, '5')).toBe(true);
  state.resizeGrid({ rows: 5, cols: 5 });
  expect(message().puzzle.clues).toEqual([[11, [6]]]);
  expect(state.setRingClue(cellId, '1')).toBe(false);
  const missing = 'cell-458-212';
  expect(store.getState().topology!.cells.has(missing)).toBe(false);
  expect(state.setRingClue(missing, '2')).toBe(false);
  state.undo();
  expect(message().puzzle.clues).toEqual([[11, [6]], [34, [5]]]);
  expect(targets()[34].cellId).toBe(cellId);
});

it('locates the painted clue by its current cell when a vertex has the same ID', () => {
  const { state, targets, message, shade } = session();
  const previous = targets()[11].cellId;
  const [vertex] = state.topology!.vertices.keys();
  expect(state.topology!.cells.has(vertex)).toBe(false);
  const renamed = state.exportPuzzle().replaceAll(JSON.stringify(previous), JSON.stringify(vertex));
  expect(state.importPuzzle(renamed)).toBe(true);
  expect(targets()[11].cellId).toBe(vertex);
  expect(state.setRingClue(previous, '1')).toBe(false);
  state.setActiveLayer('answer');
  expect(state.addSurface({ cellId: previous, layer: 'answer', color: '#000000' })).toBe('');
  expect(state.addSurface({ cellId: vertex, layer: 'answer', color: '#000000' })).toBeTruthy();
  expect(message().puzzle.clues).toEqual([[11, [6]]]);
  expect(shade()[11]).toBe(1);
});

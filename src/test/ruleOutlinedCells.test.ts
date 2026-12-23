import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import datum from './fixtures/outlined-cells.json';
import { faceTargets } from '../constraints/helpers/faceMesh';
import { lattice } from '../constraints/helpers/lattice';
import { polygonBoards } from '../constraints/helpers/polygonBoards';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { collectionExchange, exampleFile, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';
import { solverBoard } from '../rule-kit/solverBoard';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const format = 'outlined-cells';
const constraints: Constraint[] = [
  { type: 'tool', tool: 'ring-runs' },
  { type: 'rule', rule: { type: 'tapaBoard', geometry: format, grid: 'poly' } },
  { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
];
const plan = boardPlan(constraints)!;
const sample = ringSample(datum, plan);
const program = { ...base, constraints, board: boardPlan(constraints, sample),
  collection: { no: 1, category: 'other', author: 'A' } };

function open() {
  const { store } = createProgramSession(program, 'Untitled', true);
  const targets = () => faceTargets(format, lattice({ ...store.getState(), referenceMode: 'topology' }))!;
  const request = () => programRequest(program, store.getState(), 'check');
  const message = () => collectionExchange(request()).payload;
  return { state: store.getState(), store, targets, request, message };
}

it('requires the exact outlined-cell predicates and sizes independent of the record name', () => {
  expect(plan.ring).toBe(format);
  expect(boardPlan(constraints.toReversed())).toEqual(plan);
  for (const [i] of constraints.entries()) expect(boardPlan(constraints.filter((_, j) => i !== j))).toBeUndefined();
  expect(boardPlan([...constraints, constraints[1]])).toBeUndefined();
  for (const geometry of ['unlisted', 'toString', 'hex-runs']) {
    expect(boardPlan(constraints.with(1, { type: 'rule', rule: { type: 'tapaBoard', geometry, grid: 'poly' } }))).toBeUndefined();
  }
  const desc = { id: program.doc.id, key: 'other', constraints, modes: 'shade', composite: false,
    shapes: [[6, 6, 6], [8, 8, 8], [10, 10, 10]], paintClues: false };
  expect(exampleFile(program, desc)).toBe('/rule-tapa/data/other.json');
  expect(() => exampleFile(program, { ...desc, shapes: desc.shapes.with(2, [10, 11, 11]) })).toThrow();
  expect(() => exampleFile(program, { ...desc, paintClues: true })).toThrow();
});

it('preserves concave outlines, unit edges and the exact cyclic order of the collection', () => {
  const { targets, message, request } = open();
  expect(targets()).toHaveLength(31);
  expect(targets()[16].center).toEqual([.5, 4.5]);
  expect(message().puzzle).toEqual(datum);
  expect(polygonBoards(format).map(diagram => diagram.faces.length)).toEqual([31, 52, 85]);
  const shade = datum.poly.map((_, i) => i === 17 ? 1 : 0);
  const reply = collectionExchange(request()).receive({ facts: { shade } }) as { facts: { shade: number[] } };
  expect(reply.facts.shade).toHaveLength(36);
  expect(collectionExchange({ constraints, puzzle: sample, state: reply.facts }).payload.state).toEqual({ shade });
  const gap = sample.cells.indexOf('unused');
  expect(() => collectionExchange({ constraints, puzzle: sample, state: { shade: reply.facts.shade.with(gap, 1) } })).toThrow();
});

it('rejects a displaced vertex, changed order or adjacency, and unsupported clues', () => {
  const { poly, adj } = datum;
  for (const change of [
    { poly: poly.toReversed() }, { poly: poly.with(0, poly[0].with(0, [0, .1])) }, { poly: poly.slice(1) },
    { adj: adj.with(0, [...adj[0], 6]) }, { adj: adj.with(0, adj[0].toReversed()) }, { adj: null },
    { m: 'line' }, { size: 8 }, { h: 7 }, { params: [1] }, { items: [{}] }, { other: true },
    { clues: [[31, [2]]] }, { clues: [[1, [2]], [1, [1]]] }, { clues: [[3, [0, 1]]] },
    { clues: [[1, ['2']]] }, { clues: [[-1, [2]]] },
  ]) expect(() => ringSample({ ...datum, ...change }, plan)).toThrow();
});

it('changes only the chosen face after moving an ID and colliding a cell and a vertex', () => {
  const { targets, state, message } = open();
  const [a, b] = targets();
  const shared = state.topology!.vertices.keys().next().value!;
  const data = state.exportPuzzle().replaceAll(JSON.stringify(a.cellId), JSON.stringify(shared))
    .replaceAll(JSON.stringify(b.cellId), JSON.stringify(a.cellId));
  expect(state.importPuzzle(data)).toBe(true);
  expect(message().puzzle).toEqual(datum);
  expect(state.setRingClue(b.cellId, '1')).toBe(false);
  expect(state.setRingClue('cell-99-999', '1')).toBe(false);
  for (const bad of ['①', '0,1', '01', '1,,2', '14', '10,2', '1?']) expect(state.setRingClue(shared, bad)).toBe(false);
  expect(state.setRingClue(shared, '１、２')).toBe(true);
  expect(state.setRingClue(a.cellId, '２')).toBe(true);
  expect(message().puzzle.clues).toEqual([[0, [1, 2]], [1, [2]], ...datum.clues]);
  state.undo();
  state.undo();
  expect(message().puzzle).toEqual(datum);
});

it('keeps only identical unit outlines on resize and restores the original through history', () => {
  const { state, store, targets, message, request } = open();
  const [split, single] = targets();
  expect(state.setRingClue(split.cellId, '1,2')).toBe(true);
  state.setActiveLayer('answer');
  expect(state.addSurface({ layer: 'answer', cellId: single.cellId, color: '#000000' })).toBeTruthy();
  state.setActiveLayer('problem');
  const view = solverBoard(store.getState());
  const old = message();
  const side = polygonBoards(format).find(d => d.size === 8)!.side;
  state.resizeGrid({ rows: side, cols: side });
  expect(view.matches(store.getState())).toBe(false);
  expect(targets()).toHaveLength(52);
  expect(targets().some(t => t.cellId === split.cellId)).toBe(false);
  expect(targets().find(t => t.cellId === single.cellId)?.points).toEqual(single.points);
  expect(Object.values(store.getState().puzzle.answer.surfaces).map(s => s.cellId)).toEqual([single.cellId]);
  expect(state.setRingClue(split.cellId, '2')).toBe(false);
  expect(message().puzzle).toMatchObject({ size: 8, h: 8, w: 8 });
  const next = request();
  state.undo();
  expect(message()).toEqual(old);
  state.redo();
  expect(request()).toEqual(next);
});

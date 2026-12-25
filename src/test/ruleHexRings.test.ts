import { faceMesh, faceTargets, hasFace } from '../constraints/helpers/faceMesh';
import { collectionExchange } from '../rule-kit/ringProblem';
import { faceLayout } from '../rule-kit/faceMesh';
import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { lattice } from '../constraints/helpers/lattice';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { solverBoard } from '../rule-kit/solverBoard';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { exampleFile, ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;

const constraints: Constraint[] = [
  { type: 'tool', tool: 'ring-runs' },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'hex' } },
  { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
];
const datum = {
  topo: 'hex', size: 4, h: 7, w: 7, m: 'shade', params: [], items: [],
  clues: [[0, [2]], [2, [0]], [7, [2]], [16, [3]], [17, [3]], [21, [1]], [28, [1, 1]], [32, [2]], [35, [3]]],
};
const plan = boardPlan(constraints)!;
const sample = ringSample(datum, plan);
const program = { ...base, constraints, board: boardPlan(constraints, sample),
  collection: { no: 1, category: 'arbitrary', author: 'A' } };
function open() {
  const { store } = createProgramSession(program, 'No name required', true);
  const request = () => programRequest(program, store.getState(), 'check');
  return { store, state: store.getState(), request, file: () => ringProblem(constraints, request().puzzle) };
}

it('binds six-neighbor shading to predicates and tools independently of a document or title', () => {
  expect(plan).toMatchObject({ ring: 'hex-runs', bounds: { squareSides: [7, 9] } });
  expect(boardPlan(constraints.toReversed())).toEqual(plan);
  for (const [i, omitted] of constraints.entries())
    expect(boardPlan(constraints.filter((_, j) => i !== j)), JSON.stringify(omitted)).toBeUndefined();
  expect(boardPlan([...constraints, constraints[4]])).toBeUndefined();
  expect(boardPlan(constraints.with(4, { type: 'rule', rule: { type: 'connected', color: 'white' } }))).toBeUndefined();
  const desc = { id: program.doc.id, key: 'arbitrary', constraints, modes: 'shade', composite: false,
    shapes: [], paintClues: false };
  expect(exampleFile(program, desc)).toBe('/rule-tapa/data/arbitrary.json');
  expect(() => exampleFile(program, { ...desc, shapes: [[4, 7, 7]] })).toThrow();
});

it('counts separated runs around six sides and keeps hidden sites unreachable', () => {
  const { state, store, request, file } = open();
  const board = lattice({ ...state, referenceMode: 'topology' })!;
  const targets = faceTargets('hex-runs', board)!;
  expect(targets).toHaveLength(37);
  expect(targets.every(t => t.points.length === 6)).toBe(true);
  expect(file()).toEqual(datum);
  const id = targets[1].cellId;
  for (const bad of ['7', '4,1', '1,1,1,1', '?', '1,0', '0,0']) expect(state.setRingClue(id, bad), bad).toBe(false);
  for (const value of ['6', '2,2', '1,1,1', '0', '']) expect(state.setRingClue(id, value), value).toBe(true);
  expect(file()).toEqual(datum);
  const absent = board.cell(6, 6)!.id;
  state.setNumberSelection({ cellId: absent });
  expect(store.getState().numberSelection).toBeNull();
  expect(state.setRingClue(absent, '3')).toBe(false);
  expect(request().puzzle.cells[48]).toBe('unused');
  state.setActiveLayer('answer');
  for (const cellId of [absent, targets[2].cellId, 'cell-991-992'])
    expect(state.addSurface({ cellId, layer: 'answer', color: '#000000' })).toBe('');
});

it('maps both directions at the worker boundary and never applies stale results after resizing', () => {
  const { state, store, request, file } = open();
  const targets = () => faceTargets('hex-runs', lattice({ ...store.getState(), referenceMode: 'topology' }))!;
  const cells = targets();
  const center = cells.find(t => t.center.every(x => x === 0))!;
  state.setActiveLayer('answer');
  expect(state.addSurface({ cellId: center.cellId, layer: 'answer', color: '#000000' })).toBeTruthy();
  const before = request();
  const mapped = collectionExchange(before);
  expect(mapped.payload.puzzle).toEqual(datum);
  const { shade } = mapped.payload.state as { shade: (number | null)[] };
  expect(shade).toHaveLength(37);
  expect(shade.indexOf(1)).toBe(18);
  expect(mapped.receive({ facts: { shade } })).toEqual({ facts: before.state });
  expect(() => mapped.receive({ facts: { shade: shade.slice(1) } })).toThrow();
  const view = solverBoard(store.getState());
  expect(prepareRuleBoard(program, view.grid, view.problem).request.puzzle).toEqual(before.puzzle);
  state.setActiveLayer('problem');
  state.resizeGrid({ rows: 9, cols: 9 });
  expect(view.matches(store.getState())).toBe(false);
  const larger = targets();
  expect(larger).toHaveLength(61);
  for (const cell of cells) expect(larger.find(v => v.cellId === cell.cellId)?.center).toEqual(cell.center);
  expect((collectionExchange(request()).payload.state as { shade: number[] }).shade.indexOf(1)).toBe(30);
  state.resizeGrid({ rows: 7, cols: 7 });
  expect(file()).toEqual(datum);
  expect(request().state).toEqual(before.state);
});

it('looks up the scoped cell even when its name looks like a coordinate or names a vertex', () => {
  const { state, store, file } = open();
  const board = () => lattice({ ...store.getState(), referenceMode: 'topology' })!;
  const targets = faceTargets('hex-runs', board())!;
  const collision = [...state.topology!.vertices.keys()][0];
  const opaque = 'cell-17-22';
  const encoded = state.exportPuzzle()
    .replaceAll(JSON.stringify(targets[0].cellId), JSON.stringify(collision))
    .replaceAll(JSON.stringify(targets[1].cellId), JSON.stringify(opaque));
  expect(state.importPuzzle(encoded)).toBe(true);
  expect(file()).toEqual(datum);
  expect(faceTargets('hex-runs', board())!.slice(0, 2).map(t => t.cellId)).toEqual([collision, opaque]);
  expect(state.setRingClue(targets[1].cellId, '1')).toBe(false);
  expect(state.setRingClue(opaque, '1,1')).toBe(true);
  expect(file().clues).toContainEqual([1, [1, 1]]);
  expect(state.setRingClue(collision, '3')).toBe(true);
  expect(file().clues).toContainEqual([0, [3]]);
});

it('moves a target by its coordinates and rejects duplicate, absent or invalid references', () => {
  const { state } = open();
  const b = lattice({ ...state, referenceMode: 'topology' })!;
  const [first, second] = faceTargets('hex-runs', b)!;
  const changes = new Map([[first.cellId, second.cellId], [second.cellId, first.cellId]]);
  const cells = new Map([...b.cells.values()].map(cell => {
    const id = changes.get(cell.id) ?? cell.id;
    return [id, { ...cell, id }] as const;
  }));
  const moved = { ...b, cells, cell: (row: number, col: number) => {
    const cell = b.cell(row, col);
    return cell && cells.get(changes.get(cell.id) ?? cell.id);
  } };
  expect(faceTargets('hex-runs', moved)![0].cellId).toBe(second.cellId);
  expect(hasFace('hex-runs', moved, first.cellId)).toBe(true);
  expect(faceTargets('hex-runs', { ...b, cell: () => b.cell(first.row, first.col) })).toBeUndefined();
  cells.delete(second.cellId);
  expect(faceTargets('hex-runs', moved)).toBeUndefined();
  expect(hasFace('hex-runs', moved, second.cellId)).toBe(false);
});

it('rejects malformed geometry, bogus slots, duplicate hints and ink outside the hexagon', () => {
  for (const part of [
    { h: 9 }, { size: 5 }, { topo: 'square' }, { pos: [] }, { m: 'shade,line' },
    { clues: [[37, [1]]] }, { clues: [[1.2, [3]]] }, { clues: [[1, [1]], [1, [2]]] },
    { clues: [[3, ['0']]] }, { clues: [[4, [2, 3]]] }, { items: [{}] },
  ]) expect(() => ringSample({ ...datum, ...part }, plan)).toThrow();
  expect(() => faceMesh('hex-runs', 8, 8)).toThrow();
  expect(() => faceLayout('hex-runs', { ...sample, cells: sample.cells.with(48, 'seq:1') })).toThrow();
  expect(() => faceLayout('hex-runs', { ...sample, cells: sample.cells.slice(0, -1) })).toThrow();
  expect(boardPlan(constraints, { ...sample, cells: sample.cells.with(48, null) })?.sample).toBeUndefined();
  expect(boardPlan(constraints, { ...sample, cells: sample.cells.with(0, 'unused') })?.sample).toBeUndefined();
  expect(() => collectionExchange({ constraints, puzzle: sample,
    state: { shade: Array(49).fill(0).with(48, 1) } })).toThrow();
});

it('keeps problem fills and ambiguous digits out of a face when the clue tool is active', () => {
  const { state, file } = open();
  const board = lattice({ ...state, referenceMode: 'topology' })!;
  const cellId = faceTargets('hex-runs', board)![0].cellId;
  expect(state.addSurface({ layer: 'problem', cellId, color: '#000000' })).toBe('');
  for (const text of ['①', '⑫', '³'])
    expect(state.setRingClue(cellId, text), text).toBe(false);
  expect(file()).toEqual(datum);
});

it('stops rendering and input when the storage dimensions or reverse lookup no longer agree', () => {
  const { state } = open();
  const board = lattice({ ...state, referenceMode: 'topology' })!;
  const [a, b] = faceTargets('hex-runs', board)!;
  const stale = { ...board, cell: (r: number, c: number) => {
    if (r === a.row && c === a.col) return board.cell(b.row, b.col);
    if (r === b.row && c === b.col) return board.cell(a.row, a.col);
    return board.cell(r, c);
  } };
  for (const invalid of [stale, { ...board, h: 8 }, { ...board, excluded: new Set([a.cellId]) }]) {
    expect(faceTargets('hex-runs', invalid)).toBeUndefined();
    expect(hasFace('hex-runs', invalid, a.cellId)).toBe(false);
  }
});

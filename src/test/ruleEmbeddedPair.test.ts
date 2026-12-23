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
  { type: 'tool', tool: 'ring-runs' }, { type: 'tool', tool: 'tapa:grey' },
  { type: 'rule', rule: { type: 'tapaBoard', geometry: 'scaled-pair', grid: 'cells' } },
  { type: 'rule', rule: { type: 'placement', operator: 'embed-boards' } },
  { type: 'rule', rule: { type: 'readClue', operator: 'inner-board-runs' } },
  { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
];
const square = (n: number, left: number) =>
  Array.from({ length: n * n }, (_, i) => [Math.floor(i / n), left + i % n]);
const datum = {
  topo: 'cells', h: 4, w: 8, size: 4, m: 'shade', params: [],
  items: [{ k: 'grey', c: [0, 7, 8, 12, 13, 24], v: 0 }],
  clues: [[7, [3]], [8, [1]], [12, [0]], [13, [1]], [24, [1]]],
  pos: [...square(3, 0), ...square(4, 4)],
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

it('derives a small and a large board from the two inputs and the overlay constraints', () => {
  expect(plan).toMatchObject({ ring: 'inner-board-runs', background: 'reserved',
    bounds: { sizes: [{ rows: 4, cols: 8 }, { rows: 5, cols: 10 }] } });
  expect(boardPlan(constraints.toReversed())).toEqual(plan);
  for (const [i, omitted] of constraints.entries())
    expect(boardPlan(constraints.filter((_, j) => i !== j)), JSON.stringify(omitted)).toBeUndefined();
  expect(boardPlan([...constraints, constraints[4]])).toBeUndefined();
  expect(boardPlan(constraints.with(4, { type: 'rule', rule: { type: 'placement', operator: 'inner-board-runs' } }))).toBeUndefined();
  const desc = { id: program.doc.id, key: 'arbitrary', constraints, modes: 'shade', composite: false,
    shapes: [[4, 4, 8], [5, 5, 10]], paintClues: false };
  expect(exampleFile(program, desc)).toBe('/rule-tapa/data/arbitrary.json');
  expect(() => exampleFile(program, { ...desc, shapes: [[8, 4, 8], [10, 5, 10]] })).toThrow();
});

it('keeps the blank gray square distinct from the zero and from a gap between grids', () => {
  const { state, store, file, request } = open();
  const rows = lattice({ ...state, referenceMode: 'topology' })!.rows;
  expect(file()).toEqual(datum);
  expect(request().puzzle.cells[0]).toBe(null);
  expect(request().puzzle.cells[7]).toBe('seq:0');
  expect(request().puzzle.background?.[0]).toBe(true);
  expect(request().puzzle.background?.[7]).toBe(true);
  expect(request().puzzle.cells[3]).toBe('unused');
  for (const id of [rows[0][3], rows[3][0], rows[3][3]]) {
    state.setNumberSelection({ cellId: id });
    expect(store.getState().numberSelection).toBe(null);
    expect(state.setRingClue(id, '2')).toBe(false);
    expect(state.addSurface({ layer: 'problem', cellId: id, color: '#d4d4d4' })).toBe('');
  }
  expect(state.setRingClue(rows[0][0], '0')).toBe(true);
  expect(request().puzzle.cells[0]).toBe('seq:0');
  state.undo();
  expect(file()).toEqual(datum);
  state.setActiveLayer('answer');
  for (const id of [rows[0][0], rows[0][3], rows[0][7], rows[3][1], 'missing'])
    expect(state.addSurface({ layer: 'answer', cellId: id, color: '#000000' })).toBe('');
  const view = solverBoard(state);
  const { result } = prepareRuleBoard(program, view.grid, view.problem);
  for (const bad of [0, 3, 7, 25]) {
    const shade = Array<number>(32).fill(0);
    shade[bad] = 1;
    expect(() => result({ status: 'unique', facts: { shade } })).toThrow();
  }
});

it('preserves panel coordinates on resize and remaps the answers as the gap moves', () => {
  const { state, request, file, store } = open();
  const rows = lattice({ ...state, referenceMode: 'topology' })!.rows;
  state.setActiveLayer('answer');
  for (const cellId of [rows[1][0], rows[1][5]])
    expect(state.addSurface({ layer: 'answer', color: '#000000', cellId })).toBeTruthy();
  const original = request().state;
  state.setActiveLayer('problem');
  state.resizeGrid({ rows: 5, cols: 10 });
  expect(store.getState().grid).toMatchObject({ rows: 5, cols: 10 });
  const { puzzle, state: answer } = request();
  expect(puzzle.cells[21]).toBe('seq:3');
  expect(puzzle.cells[8]).toBe('seq:0');
  expect(puzzle.cells[4]).toBe('unused');
  expect(puzzle.background?.[0]).toBe(true);
  const shade = (answer as { shade: (number | null)[] }).shade;
  expect(shade.flatMap((v, i) => v ? [i] : [])).toEqual([10, 16]);
  state.resizeGrid({ rows: 4, cols: 8 });
  expect(file()).toEqual(datum);
  expect(request().state).toEqual(original);
});

it('uses the board metadata after the two panels are given opaque cell identifiers', () => {
  const { state, file, request } = open();
  const rows = lattice({ ...state, referenceMode: 'topology' })!.rows;
  const encoded = rows.flat().reduce((s, id, i) =>
    s.replaceAll(JSON.stringify(id), JSON.stringify('key_' + (140 - i * 3))), state.exportPuzzle());
  expect(state.importPuzzle(encoded)).toBe(true);
  expect(file()).toEqual(datum);
  expect(state.setRingClue(rows[0][1], '2')).toBe(false);
  expect(state.setRingClue('key_131', '1')).toBe(false);
  expect(state.setRingClue('key_137', '1,1')).toBe(true);
  expect(request().puzzle.cells[1]).toBe('seq:1,1');
});

it('rejects corrupt coordinates, absent backgrounds, stray marks and mixed clue formats', () => {
  const { items, clues, pos } = datum;
  for (const change of [
    { size: 5 }, { topo: 'square' }, { pos: pos.toReversed() }, { pos: pos.slice(1) },
    { pos: pos.with(0, pos[1]) }, { params: [-1] }, { items: [] }, { items: [...items, ...items] },
    { items: [{ ...items[0], c: [7, 8, 12, 13, 24, 24] }] }, { items: [{ ...items[0], k: 'label' }] },
    { clues: [...clues, [1, [3]]] }, { clues: [...clues, [8, [1]]] }, { clues: [[7, ['1']]] },
    { clues: [[8, [1, 0]]] }, { clues: [[12, [1, 8]]] }, { clues: [[0, [-1]]] },
  ]) expect(() => ringSample({ ...datum, ...change }, plan)).toThrow();
  for (const change of [{ cells: sample.cells.with(3, 'seq:1') }, { cells: sample.cells.with(2, 'unused') },
    { background: sample.background!.with(7, false) }, { background: sample.background!.with(3, true) }])
    expect(boardPlan(constraints, { ...sample, ...change })?.sample).toBeUndefined();
});

it('rechecks the two panels after a cell ID moves into the gap and a vertex shares the original site', () => {
  const { state, store, file } = open();
  const view = lattice({ ...state, referenceMode: 'topology' })!;
  const moved = view.cell(0, 1)!.id;
  const gap = view.cell(0, 3)!.id;
  const shared = state.topology!.vertices.keys().next().value!;
  const saved = state.exportPuzzle()
    .replaceAll(JSON.stringify(moved), JSON.stringify(shared))
    .replaceAll(JSON.stringify(gap), JSON.stringify(moved));
  expect(state.importPuzzle(saved)).toBe(true);
  for (const cellId of [moved, 'cell-999-999']) {
    state.setNumberSelection({ cellId });
    expect(store.getState().numberSelection).toBeNull();
    expect(state.setRingClue(cellId, '2')).toBe(false);
    expect(state.addSurface({ layer: 'problem', color: '#d4d4d4', cellId })).toBe('');
  }
  expect(file()).toEqual(datum);
  expect(state.setRingClue(shared, '１、２')).toBe(true);
  expect(file().clues).toEqual([[1, [1, 2]], ...datum.clues]);
  state.undo();
  expect(file()).toEqual(datum);
});

it('keeps the printed clue and its gray background intact after ambiguous digit input', () => {
  const { state, file } = open();
  const site = lattice({ ...state, referenceMode: 'topology' })!.cell(0, 7)!.id;
  for (const text of ['⑫', '²', 'Ⅲ', '1,?', '1·0', '0·0', '①２'])
    expect(state.setRingClue(site, text), text).toBe(false);
  expect(file()).toEqual(datum);
  expect(state.setRingClue(site, '１·２')).toBe(true);
  state.undo();
  expect(file()).toEqual(datum);
  expect(() => ringSample({ ...datum, h: -4, w: -8, size: -4, pos: [] }, plan)).toThrow('Invalid panel size');
});

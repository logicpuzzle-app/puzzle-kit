import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { lattice } from '../constraints/helpers/lattice';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { shadeOrder } from '../rule-kit/shadeOrder';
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
  { type: 'rule', rule: { type: 'tapaBoard', geometry: 'grid-and-choices', grid: 'cells' } },
  { type: 'rule', rule: { type: 'placement', operator: 'one-more-hint' } },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
];
const datum = {
  topo: 'cells', h: 4, w: 4, size: 4, m: 'shade', params: [], items: [], clues: [],
  pos: [[0, 0], [0, 2], [0, 3], [1, 0], [1, 1], [1, 2], [2, 2], [2, 3], [3, 2], [3, 3]],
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

it('derives an editable shape from the geometry and placement without looking up a name', () => {
  expect(plan).toMatchObject({ ring: 'one-more-hint', fixed: ['unused'], bounds: { squareSides: [4, 5] } });
  expect(boardPlan(constraints.toReversed())).toEqual(plan);
  for (const [i, omitted] of constraints.entries())
    expect(boardPlan(constraints.filter((_, j) => j !== i)), JSON.stringify(omitted)).toBeUndefined();
  for (const extra of [{ type: 'tool', tool: 'ring-runs' }, { type: 'tool', tool: 'unused' }, constraints[1]] as const)
    expect(boardPlan([...constraints, extra])).toBeUndefined();
  for (const rule of [{ type: 'placement', operator: 'one-more-hint', repeat: 2 },
    { type: 'annotation', operator: 'one-more-hint' }, { type: 'placement', operator: 'other' }])
    expect(boardPlan(constraints.with(1, { type: 'rule', rule }))).toBeUndefined();
  const desc = { id: program.doc.id, key: 'arbitrary', constraints, modes: 'shade', composite: false,
    shapes: [[4, 4, 4], [5, 5, 5]], paintClues: true };
  expect(exampleFile(program, desc)).toBe('/rule-tapa/data/arbitrary.json');
  expect(() => exampleFile(program, { ...desc, shapes: [[4, 4, 4]] })).toThrow();
});

it('uses coordinates for the holes even after swapping the import order and replacing identifiers', () => {
  const { state, file, request } = open();
  expect(ringSample({ ...datum, pos: datum.pos.toReversed() }, plan)).toEqual(sample);
  state.setActiveLayer('problem');
  const ids = lattice({ ...state, referenceMode: 'topology' })!.rows.flat();
  const encoded = ids.reduce((s, id, i) =>
    s.replaceAll(JSON.stringify(id), JSON.stringify('opaque-' + (215 - i * 7))), state.exportPuzzle());
  expect(state.importPuzzle(encoded)).toBe(true);
  expect(file()).toEqual(datum);
  const excluded = 'unused';
  const cells = [null, excluded, null, null, null, null, null, excluded, excluded, excluded, null, null,
    excluded, excluded, null, null];
  expect(request().puzzle.cells).toEqual(cells);
  expect(request().state).toEqual({ shade: cells.map(c => c ? 0 : null) });
});

it('restores an excluded cell and the provider order on undo and redo', () => {
  const { state, file } = open();
  state.setActiveLayer('problem');
  const id = lattice({ ...state, referenceMode: 'topology' })!.rows[0][1];
  const slash = Object.values(state.puzzle.problem.symbols).find(s => s.cellId === id)!;
  expect(slash).toMatchObject({ symbolType: 'line-d2', pointType: 'cell', layer: 'problem' });
  state.removeSymbol(slash.id);
  expect(file()).toEqual({ ...datum, pos: [datum.pos[0], [0, 1], ...datum.pos.slice(1)] });
  state.undo();
  expect(file()).toEqual(datum);
  state.redo();
  expect(file().pos).toHaveLength(11);
});

it('keeps the omitted squares unmarked in the editor, the saved answer and solver output', () => {
  const { store, state, request } = open();
  const ids = lattice({ ...state, referenceMode: 'topology' })!.rows.flat();
  const view = solverBoard(state);
  const { result } = prepareRuleBoard(program, view.grid, view.problem);
  const shade = Array<number>(16).fill(0);
  shade[1] = 1;
  expect(() => result({ status: 'unique', facts: { shade } })).toThrow();
  state.setActiveLayer('answer');
  const fill = (cellId: string) => state.addSurface({ layer: 'answer', color: '#000000', cellId });
  expect(fill(ids[1])).toBe('');
  expect(fill(ids[2])).toBeTruthy();
  expect(request().state).toMatchObject({ shade: [null, 0, 1, null, null, null, null, 0, 0, 0, null, null, 0, 0, null, null] });
  const puzzle = structuredClone(store.getState().puzzle);
  Object.values(puzzle.answer.surfaces)[0].cellId = ids[1];
  expect(() => programRequest(program, { ...state, puzzle }, 'judge')).toThrow();
});

it('rejects invalid or empty shapes, repeated coordinates and supplied numbers', () => {
  for (const patch of [
    { m: 'value' }, { items: [{}] }, { pc: 0 }, { clues: [[1, [3]]] }, { params: [1] },
    { topo: 'square' }, { size: 5 }, { w: 5 }, { w: 6, size: 6, h: 6 }, { pos: null }, { pos: [] },
    { pos: [[0, 1], [0, 1]] }, { pos: [[2, -1]] }, { pos: [[3, 4]] }, { pos: [[1.1, 2]] },
    { pos: [[0, 1, 2]] }, { pos: [['1', 3]] },
  ]) expect(() => ringSample({ ...datum, ...patch }, plan)).toThrow();
  for (const cells of [Array(16).fill('unused'), sample.cells.with(0, 'seq:2'), sample.cells.with(2, 'gray')])
    expect(boardPlan(constraints, { ...sample, cells })?.sample).toBeUndefined();
  const { state } = open();
  const copy = structuredClone(state.puzzle);
  const symbol = Object.values(copy.problem.symbols)[0];
  symbol.layer = 'answer';
  expect(() => programRequest(program, { ...state, puzzle: copy }, 'check')).toThrow();
});

it('translates complete or sparse shading in either direction and rejects bad permutations', () => {
  const order = shadeOrder(4, [2, 0, 3]);
  expect(order.provider).toEqual([1, -1, 0, 2]);
  expect(order.state({ shade: [null, 0, 1, 0] })).toEqual({ shade: [1, null, 0] });
  expect(order.result({ status: 'multiple', facts: { shade: [0, 1, null] } }))
    .toEqual({ status: 'multiple', facts: { shade: [1, 0, 0, null] } });
  expect(() => order.state({ shade: [0, 1, 1, 0] })).toThrow();
  expect(() => order.state({ shade: [0, 0, 0] })).toThrow();
  expect(() => order.result({ facts: { shade: [1, 1] } })).toThrow();
  for (const slots of [[1, 1], [4], [-1], [], [1.5], Array<number>(1)])
    expect(() => shadeOrder(4, slots)).toThrow();
});

it('never excludes the last square or lets another symbol change the shape', () => {
  const { state, file } = open();
  state.setActiveLayer('problem');
  const board = lattice({ ...state, referenceMode: 'topology' })!;
  const [first, ...others] = datum.pos.map(([r, c]) => board.cell(r, c)!.id);
  const mark = { ...Object.values(state.puzzle.problem.symbols)[0], cellId: first };
  expect(state.addSymbol({ ...mark, rotation: 90 })).toBe('');
  expect(state.addSymbol({ ...mark, pointType: 'vertex' })).toBe('');
  expect(state.addSymbol({ ...mark, symbolType: 'circle' })).toBe('');
  expect(state.addSurface({ cellId: first, layer: 'problem', color: '#000000' })).toBe('');
  for (const cellId of others) expect(state.addSymbol({ ...mark, cellId })).toBeTruthy();
  expect(state.addSymbol(mark)).toBe('');
  expect(file().pos).toEqual([datum.pos[0]]);
  state.undo();
  expect(file().pos).toEqual([datum.pos[0], datum.pos.at(-1)]);
});

it('snapshots the correspondence and rejects missing or nonbinary answer slots', () => {
  const slots = [1, 0];
  const order = shadeOrder(2, slots);
  slots.reverse();
  expect(order.state({ shade: [1, 0] })).toEqual({ shade: [0, 1] });
  for (const shade of [[1, 2], [0, undefined], [1, false], Array(2)]) {
    expect(() => order.state({ shade })).toThrow();
    expect(() => order.result({ facts: { shade } })).toThrow();
  }
});

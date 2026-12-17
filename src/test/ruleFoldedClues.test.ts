import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { foldedSites } from '../store/slices/foldedNumbers';
import { lattice } from '../constraints/helpers/lattice';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { solverBoard } from '../rule-kit/solverBoard';
import { exampleFile, ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const constraints: Constraint[] = [
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'tapa:panel' },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'rule', rule: { type: 'placement', operator: 'fold-board' } },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
];
const panel = { title: '下半分（上段中央が鏡）', h: 3, w: 5, clues: [[0, 1, [7]], [1, 3, [2]], [2, 0, [3]]], grey: [] };
const diagram = (p: unknown) => ({ k: 'panel', c: [], v: 0, t: JSON.stringify(p) });
const sheet = { topo: 'square', size: 5, h: 5, w: 5, m: 'shade', params: [], items: [diagram(panel)], clues: [] };
const plan = boardPlan(constraints)!;
const sample = ringSample(sheet, plan);
const program = { ...base, constraints, board: boardPlan(constraints, sample),
  collection: { no: 1, category: 'test', author: 'A' } };
const open = () => createProgramSession(program, 'Example', true).store;
const board = (store: ReturnType<typeof open>) => lattice({ ...store.getState(), referenceMode: 'topology' })!;
const file = (store: ReturnType<typeof open>) =>
  ringProblem(constraints, programRequest(program, store.getState(), 'check').puzzle);

it('chooses reflection by the diagram placement regardless of the collection or predicate order', () => {
  expect(boardPlan([...constraints].reverse())).toEqual(plan);
  expect(plan.fold).toBe('horizontal');
  expect(plan.bounds.squareSides).toEqual([5, 6, 7]);
  for (const i of [2, 3, 4]) expect(boardPlan(constraints.filter((_, j) => i !== j))).toBeUndefined();
  expect(boardPlan([...constraints, constraints[4]])).toBeUndefined();
  expect(boardPlan([...constraints, { type: 'rule', rule: { type: 'ringRuns' } }])).toBeUndefined();
  expect(boardPlan(constraints.with(3, { type: 'rule', rule: { type: 'tapaBoard', grid: 'torus' } }))).toBeUndefined();
  const d = { id: base.doc.id, key: 'renamed', modes: 'shade', composite: false, paintClues: true,
    shapes: [7, 5, 6].map(n => [n, n, n]), constraints: [...constraints].reverse() };
  expect(exampleFile(program, d)).toBe('/rule-tapa/data/renamed.json');
  expect(() => exampleFile(program, { ...d, shapes: [] })).toThrow();
});

it('counts the middle row once, using the diagram coordinates even in reverse order', () => {
  const reversed = diagram({ ...panel, clues: panel.clues.toReversed() });
  expect(ringSample({ ...sheet, items: [reversed] }, plan)).toEqual(sample);
  expect(sample.cells.flatMap((v, i) => v ? [[i, v]] : [])).toEqual([
    [0, 'seq:3'], [8, 'seq:2'], [11, 'seq:7'], [18, 'seq:2'], [20, 'seq:3'],
  ]);
  const store = open(), b = board(store);
  expect(file(store)).toEqual(sheet);
  const state = store.getState();
  const upper = b.cell(1, 3)!.id, lower = b.cell(3, 3)!.id, middle = b.cell(2, 1)!.id;
  expect(foldedSites(state, upper)).toEqual([upper, lower]);
  expect(foldedSites(state, middle)).toEqual([middle]);
  expect(foldedSites(state, 'unresolved')).toBeUndefined();
  expect(state.setRingClue(upper, '1,1')).toBe(true);
  expect(file(store).items).toEqual([diagram({ ...panel, clues: panel.clues.with(1, [1, 3, [1, 1]]) })]);
  expect(state.setRingClue(lower, '')).toBe(true);
  expect(Object.keys(store.getState().puzzle.problem.numbers)).toHaveLength(3);
  state.undo();
  state.undo();
  expect(file(store)).toEqual(sheet);
});

it('removes both obscured marks as one edit and restores them together on undo', () => {
  const store = open(), b = board(store), state = store.getState();
  const top = b.cell(0, 4)!.id, bottom = b.cell(4, 4)!.id;
  for (const cellId of [top, bottom]) expect(state.addSurface({ layer: 'answer', cellId, color: '#000000' })).toBeTruthy();
  expect(state.setRingClue(bottom, '0')).toBe(true);
  expect(Object.values(store.getState().puzzle.answer.surfaces)).toHaveLength(0);
  expect(Object.values(store.getState().puzzle.problem.numbers)).toHaveLength(7);
  state.undo();
  expect(file(store)).toEqual(sheet);
  expect(Object.values(store.getState().puzzle.answer.surfaces)).toHaveLength(2);
  state.redo();
  expect(Object.values(store.getState().puzzle.answer.surfaces)).toHaveLength(0);
});

it('reprojects the lower diagram across a change of parity and restores the old board on undo', () => {
  const store = open(), state = store.getState();
  state.resizeGrid({ rows: 6, cols: 6 });
  expect(file(store).items).toEqual([diagram({ ...panel, title: '下半分（上辺が鏡）', w: 6 })]);
  expect(Object.values(store.getState().puzzle.problem.numbers)).toHaveLength(6);
  state.resizeGrid({ rows: 7, cols: 7 });
  expect(file(store).items).toEqual([diagram({ ...panel, w: 7, h: 4 })]);
  expect(Object.values(store.getState().puzzle.problem.numbers)).toHaveLength(5);
  state.resizeGrid({ rows: 5, cols: 5 });
  expect(file(store)).toEqual(sheet);
  state.undo();
  expect(store.getState().grid.rows).toBe(7);
  state.undo();
  state.undo();
  expect(file(store)).toEqual(sheet);
});

it('rejects a partial reflection before saving or judging, and catches illegal solver marks', () => {
  expect(boardPlan(constraints, { ...sample, cells: sample.cells.with(0, null) })?.sample).toBeUndefined();
  const store = open(), view = solverBoard(store.getState());
  const { result } = prepareRuleBoard(constraints, view.grid, view.problem);
  for (const i of [0, 8, 11, 18, 20])
    expect(() => result({ status: 'unique', facts: { shade: Array(25).fill(0).with(i, 1) } })).toThrow('Shaded white clue');
  const problem = structuredClone(view.problem);
  const n = Object.values(problem.numbers).find(n => n.value === '3')!;
  delete problem.numbers[n.id];
  expect(() => prepareRuleBoard(constraints, view.grid, problem)).toThrow('Asymmetric clues');
});

it('rejects conflicting diagram coordinates, unknown fields, extra cells and incompatible captions', () => {
  for (const bad of [[3, 0, [1]], [2, 5, [2]], [0, 1, [1]], [1, 2], [0, 3, []], [0, -1, [3]],
    [2, 2, [0, 1]], [2, 3, [9]], [0, 4, ['1']], [2, 4, [-2]]])
    expect(() => ringSample({ ...sheet, items: [diagram({ ...panel, clues: [...panel.clues, bad] })] }, plan)).toThrow();
  for (const patch of [{ title: 'other' }, { w: 4 }, { h: 4 }, { grey: [[0, 0]] }, { other: 1 }])
    expect(() => ringSample({ ...sheet, items: [diagram({ ...panel, ...patch })] }, plan)).toThrow();
  expect(() => ringSample({ ...sheet, clues: [[1, [2]]] }, plan)).toThrow();
  expect(() => ringSample({ ...sheet, items: [diagram(panel), diagram(panel)] }, plan)).toThrow();
});

it('follows current cell positions even after opaque references change or a cell index is lost', () => {
  const store = open(), b = board(store);
  const upper = b.cell(1, 3)!.id, lower = b.cell(3, 3)!.id;
  const raw = store.getState().exportPuzzle();
  const a = 'other|handle', z = '9941';
  const renamed = raw.replaceAll(JSON.stringify(upper), JSON.stringify(a))
    .replaceAll(JSON.stringify(lower), JSON.stringify(z));
  expect(store.getState().importPuzzle(renamed)).toBe(true);
  const state = store.getState();
  expect(foldedSites(state, a)).toEqual([a, z]);
  expect(foldedSites(state, upper)).toBeUndefined();
  expect(state.setRingClue(a, '0')).toBe(true);
  expect(file(store).items).toEqual([diagram({ ...panel, clues: panel.clues.with(1, [1, 3, [0]]) })]);
  state.undo();
  expect(file(store)).toEqual(sheet);
  const topology = state.topology!;
  const cells = new Map(topology.cells);
  cells.set(z, { ...cells.get(z)!, index: undefined });
  expect(foldedSites({ ...state, topology: { ...topology, cells } }, a)).toBeUndefined();
  expect(foldedSites({ ...state, topology: null }, a)).toBeUndefined();
});

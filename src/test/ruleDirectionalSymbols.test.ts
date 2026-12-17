import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { lattice } from '../constraints/helpers/lattice';
import { createEmptyElements } from '../store/slices/elements/state';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard, nativeShape } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import { solverBoard } from '../rule-kit/solverBoard';
import type { Constraint } from '../rule-kit/sets';

const [unrelated] = readRuleRuntime(checker, puzzleKitHost).programs;
const rules = (operator = 'directional-shading'): Constraint[] => [
  { type: 'rule', rule: { type: 'placement', operator } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'tapa:arrow' }, { type: 'tool', tool: 'ring-runs' },
  { type: 'rule', rule: { type: 'whiteClues' } }, { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
];
const item = (slot: number, v = 0, white = false) => ({ k: 'arrow', c: [slot], v, ...(white && { t: 'w' }) });
const square = (items: unknown[], size = 6) => ({
  topo: 'square', m: 'shade', size, h: size, w: size, params: [], clues: [[1, [1]]], items,
});
const constraints = rules().reverse();
const plan = boardPlan(constraints)!;
const sheet = square([item(0, 3, true), item(2, 7)]);
const sample = ringSample(sheet, plan);
const program = { ...unrelated, constraints, board: boardPlan(constraints, sample) };
const arrow = { pointType: 'cell', layer: 'problem', symbolType: 'arrow_B',
  rotation: 45, size: 'large', color: '#000000' } as const;

it('translates each ink and all eight directions using the placement and tools alone', () => {
  expect(plan.bounds.squareSides).toEqual([6, 8, 10]);
  expect(nativeShape(constraints)?.tools).toEqual(new Set(['arrow', 'ring-runs']));
  for (const side of [6, 8, 10]) {
    const items = Array.from({ length: 16 }, (_, index) => item(index + 2, index % 8, index >= 8));
    const board = square(items, side);
    const projection = ringSample(board, plan);
    expect(new Set(projection.cells.slice(2, 18)).size).toBe(16);
    expect(ringProblem(constraints, projection)).toEqual(board);
  }
  for (const tool of ['tapa:arrow', 'ring-runs'])
    expect(boardPlan(constraints.filter(c => c.type !== 'tool' || c.tool !== tool))).toBeUndefined();
  expect(boardPlan(rules('circle-turns'))).toBeUndefined();
  expect(boardPlan([...rules(), rules()[0]])).toBeUndefined();
});

it('rejects invalid angles, colors, slots, overlapping clues, unsupported boards and other symbols', () => {
  for (const bad of [null, {}, item(1), item(2), item(9, -1), item(9, 8), item(-1), item(36), item(0.5),
    { ...item(0), t: 'b' }, { ...item(0), k: 'circle' }, { ...item(0), c: [0, 2] }, { ...item(0), c: ['3'] },
    { ...item(0), extra: 0 }, { ...item(0), v: false }, item(8, 1.5)])
    expect(() => ringSample(square([item(2), bad]), plan)).toThrow();
  for (const shape of [square([], 7), { ...sheet, w: 8 }, { ...sheet, cs: 'turns' }, { ...sheet, pc: true }])
    expect(() => ringSample(shape, plan)).toThrow();
  for (const token of ['circle:white', 'arrow', 'arrow:black:45', 'arrow:blue:right'])
    expect(() => ringProblem(constraints, { ...sample, cells: [token, ...sample.cells.slice(1)] })).toThrow();
});

it('keeps both inks on white cells and restores an answer or a number on undo', () => {
  const { store } = createProgramSession(program, 'Any collection', true);
  const state = store.getState();
  const read = () => programRequest(constraints, store.getState(), 'check');
  expect(read().puzzle.cells.slice(0, 4)).toEqual(['arrow:white:downRight', 'seq:1', 'arrow:black:upLeft', null]);
  const view = solverBoard(state);
  const { result } = prepareRuleBoard(constraints, view.grid, view.problem);
  const cells = lattice({ ...state, referenceMode: 'topology' })!.rows[0];
  state.setActiveLayer('answer');
  for (const i of [0, 1, 2]) {
    const shade = Array<number>(36).fill(0);
    shade[i] = 1;
    expect(() => result({ status: 'unique', facts: { shade } })).toThrow('Shaded white clue');
    expect(state.addSurface({ layer: 'answer', color: '#000000', cellId: cells[i] })).toBe('');
  }
  expect(state.addSurface({ layer: 'answer', color: '#000000', cellId: cells[3] })).toBeTruthy();
  state.setActiveLayer('problem');
  expect(state.addSymbol({ ...arrow, cellId: cells[3] })).toBeTruthy();
  expect(read().state.shade?.[3]).toBeNull();
  state.undo();
  expect(read().state.shade?.[3]).toBe(1);
  expect(state.addSymbol({ ...arrow, cellId: cells[1] })).toBeTruthy();
  expect(read().puzzle.cells[1]).toBe('arrow:black:upRight');
  for (const rotation of [360, -45, 91])
    expect(state.addSymbol({ ...arrow, cellId: cells[1], rotation })).toBe('');
  expect(read().puzzle.cells[1]).toBe('arrow:black:upRight');
  state.undo();
  expect(read().puzzle).toEqual(sample);
});

it('uses only current cell references with a relocated key shared by a vertex and the arrow itself', () => {
  const { store } = createProgramSession(program, 'Unrelated name', true);
  const state = store.getState();
  const cells = lattice({ ...state, referenceMode: 'topology' })!;
  const a = cells.cell(0, 0)!.id, b = cells.cell(3, 2)!.id;
  const vertex = state.topology!.vertices.values().next().value!.id;
  const original = state.exportPuzzle();
  const replace = (file: string, from: string, to: string) => file.replaceAll(JSON.stringify(from), JSON.stringify(to));
  function read(file: string, cellId: string) {
    expect(store.getState().importPuzzle(file)).toBe(true);
    const problem = createEmptyElements();
    problem.symbols[cellId] = { ...arrow, cellId, id: cellId };
    const view = { ...store.getState(), puzzle: { problem, answer: createEmptyElements() } };
    const request = () => programRequest(constraints, view, 'judge').puzzle;
    const { items } = ringProblem(constraints, request());
    problem.symbols.copy = { ...arrow, cellId, id: 'copy' };
    expect(request).toThrow();
    delete problem.symbols.copy;
    problem.symbols[cellId].pointType = 'vertex';
    expect(request).toThrow();
    return items;
  }
  expect(read(original, a)).toEqual([item(0, 1)]);
  expect(read(replace(original, a, vertex), vertex)).toEqual([item(0, 1)]);
  const moved = replace(replace(original, a, 'arbitrary'), b, vertex);
  expect(read(moved, vertex)).toEqual([item(20, 1)]);
  expect(() => read(moved, a)).toThrow();
});

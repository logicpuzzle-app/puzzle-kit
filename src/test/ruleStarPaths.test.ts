import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { lattice } from '../constraints/helpers/lattice';
import { createEmptyElements } from '../store/slices/elements/state';
import { clueMeaning } from '../rule-kit/answerControls';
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
const rules = (operator = 'toward-star'): Constraint[] => [
  { type: 'rule', rule: { type: 'placement', operator } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'tapa:sym' }, { type: 'tool', tool: 'tapa:arrow' }, { type: 'tool', tool: 'ring-runs' },
  { type: 'rule', rule: { type: 'whiteClues' } }, { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
];
const target = (slot: number) => ({ k: 'sym', c: [slot], v: 1, t: '★' });
const step = (slot: number, v: number) => ({ k: 'arrow', c: [slot], v });
const square = (items: unknown[], size = 5) => ({
  topo: 'square', m: 'shade', size, h: size, w: size, params: [], clues: [[1, [1]]], items,
});
const constraints = rules().reverse();
const plan = boardPlan(constraints)!;
const sample = ringSample(square([step(5, 2), target(7), step(5, 0)]), plan);
const program = { ...unrelated, constraints, board: boardPlan(constraints, sample) };
const arrow = { pointType: 'cell', layer: 'problem', symbolType: 'arrow_cross', directions: [true, true, false, false],
  rotation: 0, size: 'large', color: '#000000' } as const;
const star = { pointType: 'cell', layer: 'problem', symbolType: 'text-clue:★',
  rotation: 0, size: 'large', color: '#000000' } as const;

it('requires the two linked input tools, a numeric tool and their placement in any order', () => {
  expect(plan.bounds.squareSides).toEqual([5, 6, 8]);
  expect(nativeShape(constraints)?.tools).toEqual(new Set(['star', 'arrow', 'ring-runs']));
  for (const key of ['tapa:sym', 'tapa:arrow', 'ring-runs']) {
    const missing = constraints.filter(c => c.type !== 'tool' || c.tool !== key);
    expect(boardPlan(missing)).toBeUndefined();
    expect(nativeShape(missing)).toBeNull();
  }
  for (const key of ['tapa:sym', 'tapa:arrow'])
    expect(clueMeaning(key, plan)).toMatchObject({ type: 'placement', operator: 'toward-star' });
  expect(boardPlan(rules('directional-shading'))).toBeUndefined();
  expect(boardPlan([...rules(), rules()[0]])).toBeUndefined();
  expect(boardPlan([...rules(), { type: 'tool', tool: 'tapa:arrow' }])).toBeUndefined();
  expect(boardPlan(rules().slice(1))).toBeUndefined();
});

it('groups all 15 nonempty subsets without relying on external record order', () => {
  for (const side of [5, 6, 8]) for (let mask = 1; mask < 16; mask++) {
    const arrows = [0, 2, 4, 6].filter((_, i) => (mask & (1 << i))).map(v => step(side + 1, v));
    const end = target(side * side - 1);
    const projection = ringSample(square([end, ...[...arrows].reverse()], side), plan);
    expect(ringProblem(constraints, projection)).toEqual(square([...arrows, end], side));
  }
  expect(ringProblem(constraints, ringSample(square([]), plan))).toEqual(square([]));
  expect(ringProblem(constraints, ringSample(square([target(8)]), plan))).toEqual(square([target(8)]));
});

it('rejects missing or duplicate stars, repeated directions, diagonals, out-of-board steps and overlaps', () => {
  const down = step(2, 4);
  for (const items of [
    [down], [target(3), target(4)], [target(1)], [target(2), down], [down, target(2)],
    ...[null, {}, step(1, 2), step(2, 1), step(2, 7), step(2, 8), step(2, -2), down,
      step(3, 0), step(5, 6), step(24, 2), step(22, 4), step(25, 6), step(-1, 4),
      { ...down, t: 'w' }, { ...down, c: [2, 3] }, { ...down, c: ['3'] },
      { ...down, v: '2' }, { ...down, extra: true }].map(bad => [down, target(8), bad]),
    [{ ...target(2), t: '☆' }], [{ ...target(2), v: 0 }],
  ]) expect(() => ringSample(square(items), plan)).toThrow();
  for (const slot of ['steps:2,0', 'steps:', 'steps:0,0', 'steps:0', 'steps:6', 'glyph:★', 'arrow:black:up']) {
    expect(() => ringProblem(constraints, { ...sample, cells: [slot, ...sample.cells.slice(1)] })).toThrow();
  }
  expect(() => ringSample(square([], 7), plan)).toThrow();
});

it('moves the only star in one edit, preserves shading and rejects broken marks before committing', () => {
  const { store } = createProgramSession(program, 'Different name', true);
  const state = store.getState();
  const read = () => programRequest(constraints, store.getState(), 'check');
  const board = lattice({ ...state, referenceMode: 'topology' })!;
  const corner = board.cell(0, 0)!.id, from = board.cell(1, 0)!.id, goal = board.cell(1, 2)!.id;
  state.setActiveLayer('answer');
  for (const id of [from, goal]) expect(state.addSurface({ layer: 'answer', color: '#000000', cellId: id })).toBeTruthy();
  expect(state.addSurface({ layer: 'answer', color: '#000000', cellId: board.cell(0, 1)!.id })).toBe('');
  state.setActiveLayer('problem');
  const flags = [...arrow.directions];
  for (const directions of [[], [true], [false, false, false, false], flags, [true, ...flags], undefined])
    expect(state.addSymbol({ ...arrow, cellId: corner, directions })).toBe('');
  expect(state.addSymbol({ ...arrow, cellId: from, directions: flags, rotation: 90 })).toBe('');
  expect(state.addSymbol({ ...arrow, cellId: from, directions: flags, directionAngles: [0, 90, 180, 270] })).toBe('');
  expect(state.addSymbol({ ...star, cellId: 'missing' })).toBe('');
  expect(read().puzzle).toEqual(sample);
  expect(state.addSymbol({ ...star, cellId: from })).toBeTruthy();
  expect(read().puzzle.cells[7]).toBeNull();
  expect(read().puzzle.cells[5]).toBe('glyph:★');
  expect(read().state.shade?.[5]).toBe(1);
  state.undo();
  expect(read().puzzle).toEqual(sample);
  state.redo();
  expect(read().puzzle.cells[5]).toBe('glyph:★');
  state.undo();
  const { grid, problem } = solverBoard(store.getState());
  const { result } = prepareRuleBoard(constraints, grid, problem);
  for (const i of [5, 7]) {
    const shade = Array<number>(25).fill(0);
    shade[i] = 1;
    expect(() => result({ status: 'unique', facts: { shade } })).toThrow('Unshaded path symbol');
  }
  const stored = Object.values(problem.symbols).find(s => s.directions)!;
  stored.directions = [true, false];
  expect(() => prepareRuleBoard(constraints, grid, problem)).toThrow();
});

it('resolves a renamed or moved cell on the current board independently from a vertex of the same name', () => {
  const { store } = createProgramSession(program, 'Unknown name', true);
  const state = store.getState();
  const cells = lattice({ ...state, referenceMode: 'topology' })!;
  const a = cells.cell(1, 0)!.id, b = cells.cell(3, 2)!.id, end = cells.cell(1, 2)!.id;
  const vertex = state.topology!.vertices.values().next().value!.id;
  const original = state.exportPuzzle();
  const replace = (file: string, from: string, to: string) => file.replaceAll(JSON.stringify(from), JSON.stringify(to));
  function read(file: string, cellId: string) {
    expect(store.getState().importPuzzle(file)).toBe(true);
    const problem = createEmptyElements();
    problem.symbols[cellId] = { ...arrow, directions: [...arrow.directions], cellId, id: cellId };
    problem.symbols.goal = { ...star, cellId: end, id: 'goal' };
    const view = { ...store.getState(), puzzle: { problem, answer: createEmptyElements() } };
    const request = () => programRequest(constraints, view, 'judge').puzzle;
    const { items } = ringProblem(constraints, request());
    problem.symbols[cellId].pointType = 'vertex';
    expect(request).toThrow();
    return items;
  }
  expect(read(original, a)).toEqual([step(5, 0), step(5, 2), target(7)]);
  const renamed = replace(original, a, vertex);
  expect(read(renamed, vertex)).toEqual(read(original, a));
  const moved = replace(replace(original, a, 'another'), b, vertex);
  expect(read(moved, vertex)).toEqual([target(7), step(17, 0), step(17, 2)]);
  expect(() => read(moved, a)).toThrow();
});

it('checks the star and the next square before shrinking while ignoring display margins', () => {
  const sheet = square([target(35), step(12, 2)], 6);
  const { store } = createProgramSession({ ...program, board: boardPlan(constraints, ringSample(sheet, plan)) }, 'Test', true);
  const state = store.getState();
  state.resizeGrid({ rows: 5, cols: 5 });
  expect(store.getState().grid.rows).toBe(6);
  const board = lattice({ ...state, referenceMode: 'topology' })!;
  state.addSymbol({ ...star, cellId: board.cell(0, 0)!.id });
  state.addSymbol({ ...arrow, directions: [false, true, false, false], cellId: board.cell(1, 4)!.id });
  state.resizeGrid({ rows: 5, cols: 5 });
  expect(store.getState().grid.cols).toBe(6);
  state.undo();
  state.resizeGrid({ rows: 5, cols: 5, marginLeft: 1, marginTop: 1 });
  expect(store.getState().grid.rows).toBe(5);
  const read = () => ringProblem(constraints, programRequest(constraints, store.getState(), 'check').puzzle);
  expect(read().items).toEqual([target(0), step(10, 2)]);
  state.undo();
  expect(read().items).toEqual([target(0), step(12, 2)]);
});

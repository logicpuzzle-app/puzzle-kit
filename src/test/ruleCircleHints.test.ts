import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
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
const rules = (operator = 'circle-turns'): Constraint[] => [
  { type: 'rule', rule: { type: 'placement', operator } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'tapa:circle' }, { type: 'tool', tool: 'ring-runs' },
  { type: 'rule', rule: { type: 'whiteClues' } }, { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
];
const item = (slot: number, v = 0) => ({ k: 'circle', c: [slot], v });
const sheet = (items: unknown[]) => ({
  topo: 'square', m: 'shade', h: 2, w: 2, size: 2, params: [], clues: [[3, [1]]], items,
});
const ink = { layer: 'answer', color: '#000000' } as const;
const filled = { layer: 'problem', symbolType: 'circle-filled', color: '#000000',
  rotation: 0, size: 'large', pointType: 'cell' } as const;

function example(constraints = rules(), items = [item(1, 1), item(0)]) {
  const sample = ringSample(sheet(items), boardPlan(constraints)!);
  const program = { ...unrelated, constraints, board: boardPlan(constraints, sample) };
  const { store } = createProgramSession(program, 'Not a dispatch key', true);
  const state = store.getState();
  const symbols = Object.values(state.puzzle.problem.symbols);
  const open = symbols.find(s => s.symbolType === 'circle')!.cellId;
  const dark = symbols.find(s => s.symbolType === 'circle-filled')?.cellId;
  const given = Object.values(state.puzzle.problem.numbers)[0].cellId;
  const read = () => programRequest(constraints, store.getState(), 'check');
  return { state, store, constraints, open, dark, given, read };
}

it('projects circle colors separately from fixed shading on both input and output', () => {
  const { state, open, dark, given, read, constraints } = example();
  expect(read().puzzle.cells).toEqual(['circle:white', 'circle:black', null, 'seq:1']);
  expect(read().state.shade).toEqual([null, null, null, null]);
  expect(ringProblem(constraints, read().puzzle)).toEqual(sheet([item(0), item(1, 1)]));
  const view = solverBoard(state);
  const { result } = prepareRuleBoard(constraints, view.grid, view.problem);
  for (const shade of [[0, 0, 1, 0], [1, 1, 0, 0], [1, 0, 0, 0]]) {
    const answer = view.result(result({ status: 'unique', facts: { shade } })).answer!;
    expect(programRequest(constraints, { ...state, puzzle: { ...state.puzzle, answer } }, 'judge').state).toEqual({ shade });
  }
  expect(() => result({ status: 'unique', facts: { shade: [1, 1, 0, 1] } })).toThrow('Shaded white clue');
  state.setActiveLayer('answer');
  expect(state.addSurface({ ...ink, cellId: open })).toBeTruthy();
  expect(state.addSurface({ ...ink, cellId: dark! })).toBeTruthy();
  expect(state.addSurface({ ...ink, cellId: given })).toBe('');
  expect(read().state.shade).toEqual([1, 1, null, null]);
});

it('replaces only the clue when switching colors and restores the mark and answer when undoing a number', () => {
  const { state, open, read } = example();
  state.setActiveLayer('answer');
  state.addSurface({ ...ink, cellId: open });
  state.setActiveLayer('problem');
  expect(state.addSymbol({ ...filled, cellId: open })).toBeTruthy();
  expect(read().puzzle.cells[0]).toBe('circle:black');
  expect(read().state.shade?.[0]).toBe(1);
  state.undo();
  expect(read().puzzle.cells[0]).toBe('circle:white');
  expect(state.setRingClue(open, '2')).toBe(true);
  expect(read().puzzle.cells[0]).toBe('seq:2');
  expect(read().state.shade?.[0]).toBeNull();
  state.undo();
  expect(read().puzzle.cells[0]).toBe('circle:white');
  expect(read().state.shade?.[0]).toBe(1);
});

it('accepts only the declared kinds and rejects malformed, duplicate and overlapping marks', () => {
  const endpoints = rules('snake-cover').reverse();
  const { state, open, read } = example(endpoints, [item(0)]);
  state.setActiveLayer('problem');
  expect(state.addSymbol({ ...filled, cellId: open })).toBe('');
  expect(read().puzzle.cells[0]).toBe('circle:white');
  const plan = boardPlan(endpoints)!;
  for (const bad of [item(0), item(1, 1), item(1, -1), item(3), item(4), item(-1), item(0.5),
    { ...item(1), t: '' }, { ...item(1), c: [1, 2] }, { ...item(1), k: 'sym' }, { ...item(1), v: true }])
    expect(() => ringSample(sheet([item(0), bad]), plan)).toThrow();
  for (const code of ['circle:black', 'circle', 'white', 'black', 'circle:0'])
    expect(() => ringProblem(endpoints, { ...read().puzzle, cells: [code, null, null, null] })).toThrow();
  expect(nativeShape(endpoints)?.tools).toEqual(new Set(['circle', 'ring-runs']));
  for (const tool of ['tapa:circle', 'ring-runs'])
    expect(boardPlan(endpoints.filter(c => c.type !== 'tool' || c.tool !== tool))).toBeUndefined();
  expect(boardPlan(rules('unsupported'))).toBeUndefined();
  expect(boardPlan([...endpoints, rules()[0]])).toBeUndefined();
});

it('uses the resolved cell map even if a same-named vertex, edge or another board share its key', () => {
  const { store, constraints } = example();
  const file = JSON.stringify(opaque);
  const renamed = file.replaceAll('"a|b"', '"42"');
  const moved = renamed.replaceAll('"42"', '"swap"').replaceAll('"cell-0-0"', '"42"').replaceAll('"swap"', '"cell-0-0"');
  function read(source: string, cellId: string) {
    expect(store.getState().importPuzzle(source)).toBe(true);
    const problem = createEmptyElements();
    problem.symbols.s = { ...filled, cellId, id: 's' };
    const state = { ...store.getState(), currentSchemaId: null, puzzle: { problem, answer: createEmptyElements() } };
    const request = () => programRequest(constraints, state, 'check').puzzle;
    const { items } = ringProblem(constraints, request());
    problem.symbols.copy = { ...filled, cellId, id: 'copy' };
    expect(request).toThrow();
    delete problem.symbols.copy;
    problem.symbols.s.pointType = 'vertex';
    expect(request).toThrow();
    return items;
  }
  expect(read(file, 'a|b')).toEqual([item(0, 1)]);
  expect(read(renamed, '42')).toEqual([item(0, 1)]);
  expect(read(moved, '42')).toEqual([item(1, 1)]);
  expect(() => read(renamed, 'a|b')).toThrow();
  expect(() => read(file, 'cell-9-9')).toThrow();
});

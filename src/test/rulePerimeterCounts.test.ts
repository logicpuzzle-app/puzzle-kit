import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { outsideClues } from '../constraints/helpers/runClues';
import { outsideSlot, perimeterSides, readOutsideSlot, sideAxis } from '../constraints/helpers/perimeter';
import { boardPlan } from '../rule-kit/boardPlan';
import { nativeShape } from '../rule-kit/nativeProgram';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';
import { createEmptyElements } from '../store/slices/elements/state';

const set = (operator: string): Constraint[] => [
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'ring-runs' }, { type: 'tool', tool: 'tapa:out' },
  { type: 'rule', rule: { type: 'whiteClues' } }, { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'rule', rule: { type: 'placement', operator } },
];
const constraints = set('visible-runs');
const board = boardPlan(constraints)!;
const [renamed] = readRuleRuntime(checker, puzzleKitHost).programs;
const item = (side: number, index: number, v: number) => ({ k: 'out', c: [side, index], v });
const data = { topo: 'square', m: 'shade', size: 3, h: 3, w: 4, clues: [[1, [1, 2]]], params: [],
  items: [item(0, 2, 1), item(1, 1, 2), item(2, 2, 0), item(3, 1, 1)] };
const example = () => createProgramSession({ ...renamed, constraints,
  board: boardPlan(constraints, ringSample(data, board)) }, 'Unrelated name', true).store;

it('binds the permitted sides and values to the constraint, never the puzzle title', () => {
  for (const operator of ['shortest-run', 'run-sums', 'visible-runs']) {
    const rules = set(operator).reverse();
    expect(boardPlan(rules)).toMatchObject({ ring: 'runs', numberClues: 'white', outside: true, runCount: operator });
    expect(nativeShape(rules)?.tools).toEqual(new Set(['ring-runs', 'outside-number-zero']));
    const input = { ...data, items: [item(0, 2, 1), item(3, 1, 1)] };
    expect(ringProblem(rules, ringSample(input, boardPlan(rules)!))).toEqual(input);
  }
  const missing = (key: string) => constraints.filter(c => c.type === 'rule' ? c.rule.type !== key : c.type !== 'tool' || c.tool !== key);
  for (const rules of [set('unknown'), missing('placement'), missing('ringRuns'), missing('tapa:out'), missing('ring-runs'),
    missing('whiteClues'), [...constraints, constraints.at(-1)!], [...constraints, { type: 'tool' as const, tool: 'tapa:region' }]])
    expect(boardPlan(rules)).toBeUndefined();
  for (const operator of ['shortest-run', 'run-sums'])
    expect(() => ringSample(data, boardPlan(set(operator))!)).toThrow();
  expect(() => ringSample({ ...data, items: [item(0, 1, 0)] }, boardPlan(set('shortest-run'))!)).toThrow();
});

it('uses the same row or column index at either end on a rectangle and rejects ambiguous outside data', () => {
  const sample = ringSample({ ...data, items: [...data.items].reverse() }, board);
  expect(sample.outside).toEqual([null, null, 1, null, null, 2, null, null, null, 0, null, null, 1, null]);
  expect(ringProblem(constraints, sample)).toEqual(data);
  for (const side of perimeterSides) {
    const n = sideAxis(side) === 'row' ? 3 : 4;
    for (let index = 0; index < n; index++) {
      const slot = outsideSlot(3, 4, side, index)!;
      expect(readOutsideSlot(3, 4, slot)).toMatchObject({ side, index });
    }
    expect(outsideSlot(3, 4, side, n)).toBeUndefined();
  }
  const [a] = data.items;
  for (const extra of [a, null, { ...a, t: '1' }, { ...a, k: 'circle' }, { ...a, c: [1] },
    item(4, 0, 1), item(-1, 0, 1), item(3, 3, 0), item(1, 1.5, 1), item(1, 0, 5), item(2, 0, 4), item(2, 0, -1)])
    expect(() => ringSample({ ...data, items: [a, extra] }, board)).toThrow();
  expect(boardPlan(constraints, { ...sample, outside: sample.outside!.slice(1) })?.sample).toBeUndefined();
});

it('edits, removes, restores and resizes the far end without changing the near end or reusing its record', () => {
  const store = example(), state = store.getState();
  const send = () => ringProblem(constraints, programRequest(constraints, store.getState(), 'check').puzzle).items;
  expect(send()).toEqual(data.items);
  state.setActiveLayer('problem');
  expect(state.setOutsideClue('col', 2, '3', 'right')).toBe(false);
  expect(state.setOutsideClue('col', 2, '4', 'bottom')).toBe(false);
  expect(state.setOutsideClue('col', 2, '２', 'bottom')).toBe(true);
  expect(send()).toEqual(data.items.map((a, i) => i === 2 ? { ...a, v: 2 } : a));
  expect(state.setOutsideClue('row', 1, '', 'right')).toBe(true);
  expect(send()).not.toContainEqual(data.items[1]);
  expect(send()).toContainEqual(data.items[3]);
  state.undo();
  state.undo();
  expect(send()).toEqual(data.items);
  state.resizeGrid({ cols: 2 });
  expect(send()).toEqual([data.items[1], data.items[3]]);
  state.undo();
  expect(send()).toEqual(data.items);
  state.setActiveLayer('answer');
  expect(state.setOutsideClue('row', 1, '', 'right')).toBe(false);
});

it('preserves legacy leading counts and resolves each outside position independently of board and record keys', () => {
  const store = example();
  const problem = createEmptyElements();
  problem.rowClues = { 'a|b': { row: 0, values: [0] }, '1': { side: 'right', row: 0, values: [1] } };
  problem.colClues = { '1': { col: 1, values: [0] }, 'a|b': { side: 'bottom', col: 1, values: [2] } };
  const run = (file: string) => {
    expect(store.getState().importPuzzle(file)).toBe(true);
    const view = { ...store.getState(), currentSchemaId: null, puzzle: { problem, answer: createEmptyElements() } };
    return ringProblem(constraints, programRequest(constraints, view, 'judge').puzzle).items;
  };
  const file = JSON.stringify(opaque);
  const renamed = file.replaceAll('"a|b"', '"42"');
  const moved = renamed.replaceAll('"42"', '"swap"').replaceAll('"cell-0-0"', '"42"').replaceAll('"swap"', '"cell-0-0"');
  for (const board of [file, renamed, moved]) expect(run(board)).toEqual([item(0, 1, 0), item(1, 0, 1), item(2, 1, 2), item(3, 0, 0)]);
  expect(outsideClues(problem, 'outside-number-zero', 2, 2)).toBeNull();
  problem.rowClues.other = { row: 0, values: [2], side: 'right' };
  expect(() => run(file)).toThrow();
  problem.rowClues.other = { row: 1, values: [1], side: 'bottom' };
  expect(() => run(file)).toThrow();
  problem.rowClues.other = { row: 2, values: [1], side: 'left' };
  expect(() => run(file)).toThrow();
});

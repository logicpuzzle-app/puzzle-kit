import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { lattice } from '../constraints/helpers/lattice';
import { readRingInput } from '../constraints/helpers/runValues';
import { createEmptyElements } from '../store/slices/elements/state';
import { clueMeaning } from '../rule-kit/answerControls';
import { answerInputs } from '../rule-kit/answerPlan';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { solverBoard } from '../rule-kit/solverBoard';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import type { Constraint } from '../rule-kit/sets';

const rules: Constraint[] = [
  { type: 'action', action: 'shade' }, { type: 'action', action: 'cellValue' },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'rule', rule: { type: 'readClue', operator: 'line-digits' } },
  { type: 'rule', rule: { type: 'annotation', operator: 'latin-on-wall' } },
  { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'output', layer: 'value' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'ring-runs' }, { type: 'tool', tool: 'tapa:label' }, { type: 'tool', tool: 'param:digits' },
];
const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const label = (n: number) => ({ k: 'label', c: [], v: 0, t: '各行・各列に1〜' + n + 'を1つずつ' });
const sheet = { topo: 'square', h: 4, w: 4, size: 4, clues: [[0, [4]], [6, [14]], [9, [14]], [15, [4]]],
  items: [label(3)], params: [3], m: 'shade,num:1-5' };
const plan = boardPlan(rules)!;
const sample = ringSample(sheet, plan);
const session = () => createProgramSession({ ...base, constraints: rules, board: boardPlan(rules, sample) }, 'Renamed', true);
const digit = { position: 'center', size: 'large', layer: 'answer', color: '#000000' } as const;

it('requires the exact operations and derives the display label from one stored count', () => {
  expect(boardPlan([...rules].reverse())).toEqual(plan);
  expect(answerInputs(plan)).toEqual({ cells: 'numbers' });
  for (const name of ['ring-runs', 'tapa:label', 'param:digits'])
    expect(clueMeaning(name, plan)).toMatchObject({ type: 'readClue', operator: 'line-digits' });
  for (const constraint of rules.filter(r => r.type === 'tool' || r.type === 'action' || r.type === 'output'))
    expect(boardPlan(rules.filter(r => r !== constraint))).toBeUndefined();
  expect(boardPlan(rules.map(c => c.type === 'rule' && c.rule.type === 'readClue' ?
    { ...c, rule: { ...c.rule, operator: 'weighted-shades' } } : c))).toBeUndefined();
  expect(ringProblem(rules, sample)).toEqual(sheet);
  expect(ringProblem(rules, { ...sample, lineDigits: 2 })).toEqual({ ...sheet, items: [label(2)], params: [2] });
  for (const data of [{ m: 'shade,num:1-8' }, { params: [] }, { params: [3, 1] }, { params: ['3'] }, { items: [] },
    { items: [label(4)] }, { items: [{ ...label(3), v: 3 }] }, { items: [{ ...label(3), c: [5] }] },
    { items: [{ ...label(3), extra: 'x' }] }, { h: 5, w: 5, size: 5 }, { h: 6, w: 4, size: 6 },
    { params: [0], items: [label(0)] }, { params: [5], items: [label(5)] }, { clues: [[0, [0, 1]]] }])
    expect(() => ringSample({ ...sheet, ...data }, plan)).toThrow();
  const larger = { ...sheet, h: 7, w: 7, size: 7, params: [5], items: [label(5)] };
  expect(ringProblem(rules, ringSample(larger, plan))).toEqual(larger);
});

it('keeps a two-digit sum intact and reserves a gap per separated run', () => {
  const input = (s: string) => readRingInput(s, 'line-digits');
  expect(input('２２')).toEqual([22]);
  expect(input('2,2')).toEqual([2, 2]);
  expect(input('２、２、７')).toEqual([2, 2, 7]);
  expect(input('0')).toEqual([0]);
  expect(input('40')).toEqual([40]);
  expect(input('5 5 5 5')).toEqual([5, 5, 5, 5]);
  expect(input('25,5')).toEqual([25, 5]);
  for (const s of ['?', '-1', '02', '0,1', '1,0', '41', '26,5', '5,6,5,1', '1,1,1,1,1'])
    expect(input(s)).toBeNull();
});

it('shrinks only out-of-range digits to open black cells, restoring both range and answer in one undo', () => {
  const { store } = session();
  const state = store.getState();
  const ids = lattice({ ...state, referenceMode: 'topology' })!.rows.flat();
  const send = () => programRequest(rules, store.getState(), 'check');
  state.setActiveLayer('answer');
  const add = (slot: number, value: string) => state.addNumber({ ...digit, cellId: ids[slot], value });
  expect(add(0, '1')).toBe('');
  expect(add(1, '4')).toBe('');
  expect(state.setRuleCount('lineDigits', 2)).toBe(false);
  for (const [i, v] of ['1', '3', '2', '?', '0', '', '3'].entries()) if (v) expect(add(i + 1, v)).toBeTruthy();
  state.setActiveLayer('problem');
  for (const n of [0, 5, 2.5]) expect(state.setRuleCount('lineDigits', n)).toBe(false);
  const before = send();
  expect(before.puzzle.lineDigits).toBe(3);
  expect(before.state.value!.slice(0, 8)).toEqual([null, 1, 3, 2, null, 0, null, 3]);
  expect(state.setRuleCount('lineDigits', 2)).toBe(true);
  const after = send();
  expect(after.puzzle.lineDigits).toBe(2);
  expect(after.state.shade).toEqual(before.state.shade);
  expect(after.state.value!.slice(0, 8)).toEqual([null, 1, null, 2, null, 0, null, null]);
  state.undo();
  expect(send()).toEqual(before);
  state.redo();
  expect(send()).toEqual(after);
  expect(state.setRuleCount('lineDigits', 4)).toBe(true);
  state.setActiveLayer('answer');
  expect(add(8, '4')).toBeTruthy();
});

it('uses the selected digit range in both directions of the solver adapter', () => {
  const { store } = session();
  const state = store.getState(), view = solverBoard(state);
  const { result } = prepareRuleBoard(rules, view.grid, view.problem);
  const shade = [0, 1, ...Array(14).fill(0)], value = [0, 3, ...Array(14).fill(0)];
  const answer = view.result(result({ status: 'unique', facts: { shade, value } })).answer!;
  expect(Object.values(answer.numbers).map(n => n.value)).toEqual(['3']);
  const send = () => programRequest(rules, { ...state, puzzle: { ...state.puzzle, answer } }, 'judge').state;
  expect(send()).toEqual({ value, shade });
  for (const bad of [0, 4, null, -1, '1'])
    expect(() => result({ status: 'unique', facts: { shade, value: [0, bad, ...value.slice(2)] } })).toThrow();
  Object.values(answer.numbers)[0].value = '4';
  expect(send).toThrow();
});

it('looks up a wall digit by the current cell, rejecting stale or repeated keys and ignoring vertices', () => {
  const { store } = session();
  const state = store.getState();
  const b = lattice({ ...state, referenceMode: 'topology' })!;
  const a = b.cell(0, 1)!.id, z = b.cell(3, 2)!.id, shared = state.topology!.vertices.values().next().value!.id;
  const file = state.exportPuzzle();
  const rename = (s: string, from: string, to: string) => s.replaceAll(JSON.stringify(from), JSON.stringify(to));
  const read = (raw: string, cellId: string) => {
    expect(store.getState().importPuzzle(raw)).toBe(true);
    const answer = createEmptyElements();
    answer.numbers.one = { ...digit, cellId, value: '2', id: 'one' };
    const board = { ...store.getState(), puzzle: { problem: { ...createEmptyElements(), ruleParameters: { lineDigits: 3 } }, answer } };
    const ask = () => programRequest(rules, board, 'judge').state;
    const sent = ask();
    answer.numbers.two = { ...digit, cellId, value: '1', id: 'two' };
    expect(ask).toThrow();
    return sent.value!.indexOf(2);
  };
  expect(read(rename(file, a, shared), shared)).toEqual(read(file, a));
  const moved = rename(rename(file, a, 'replacement'), z, shared);
  expect(read(moved, shared)).toBe(14);
  expect(() => read(moved, a)).toThrow();
  expect(() => read(moved, 'cell_0_1')).toThrow();
});

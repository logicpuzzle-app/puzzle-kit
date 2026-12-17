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
  { type: 'rule', rule: { type: 'readClue', operator: 'weighted-shades' } },
  { type: 'rule', rule: { type: 'annotation', operator: 'weighted-values' } },
  { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'output', layer: 'value' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'ring-runs' },
];
const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const sheet = { topo: 'square', h: 3, w: 4, size: 3, clues: [[5, [1, 2]], [10, [0]]], items: [], params: [], m: 'shade,num:1-8' };
const plan = boardPlan(rules)!;
const sample = ringSample(sheet, plan);
const session = () => createProgramSession({ ...base, constraints: rules, board: boardPlan(rules, sample) }, 'Renamed', true);
const digit = { position: 'center', size: 'large', layer: 'answer', color: '#000000' } as const;

it('uses a numbered wall for a pair of readings, never for a title or a lone action', () => {
  expect(boardPlan([...rules].reverse())).toEqual(plan);
  expect(answerInputs(plan)).toEqual({ cells: 'numbers' });
  expect(clueMeaning('ring-runs', plan)).toEqual({ type: 'readClue', operator: 'weighted-shades',
    label: 'ruleDb.reading.weighted-shades' });
  expect(ringProblem(rules, sample)).toEqual(sheet);
  for (const constraint of rules.filter(r => r.type === 'tool' || r.type === 'action' || r.type === 'output'))
    expect(boardPlan(rules.filter(r => r !== constraint))).toBeUndefined();
  expect(boardPlan(rules.map(c => c.type === 'rule' && c.rule.type === 'readClue' ?
    { ...c, rule: { ...c.rule, operator: 'circle-counts' } } : c))).toBeUndefined();
  for (const data of [{ m: 'shade,grey' }, { params: [0] }, { items: [{ k: 'grey', c: [5], v: 0 }] },
    { clues: [[5, [1, 1, 1, 1, 1]]] }, { clues: [[5, [-1]]] }, { clues: [[5, [0, 1]]] }])
    expect(() => ringSample({ ...sheet, ...data }, plan)).toThrow();
});

it('matches every circular arrangement of equal-digit groups, including touching unequal groups', () => {
  const possible = new Set<string>();
  // Generate every linear list of complete groups and empty cells, then
  // join its ends. Every circular arrangement can be cut at a boundary.
  function build(first: number, last: number, used: number, groups: number[]) {
    if (used === 8) {
      if (first && first === last && groups.length > 1) return;
      possible.add([...groups].sort().join(',') || '0');
      return;
    }
    build(first, 0, used + 1, groups);
    for (let d = 1; d + used <= 8; d++)
      if (d !== last) build(used ? first : d, d, used + d, [...groups, d]);
  }
  build(0, 0, 0, []);
  const input = (s: string) => readRingInput(s, 'weighted-shades');
  const accepted = new Set<string>();
  function check(digits: number[], free: number) {
    const key = digits.join(',');
    if (input(key)) accepted.add(key);
    for (let n = digits.at(-1) ?? 1; n <= free; n++) check([...digits, n], free - n);
  }
  check([], 8);
  if (input('0')) accepted.add('0');
  expect(accepted).toEqual(possible);
  expect(input('１、２、１、４')).toEqual([1, 2, 1, 4]);
  expect(input('8')).toEqual([8]);
  expect(input('1,7')).toEqual([1, 7]);
  for (const text of ['0,1', '9', '1,8', '1,1,1,1,1', '3,3,1,1,1', '?', '11', '4,4']) expect(input(text)).toBeNull();
});

it('retains an unresolved digit separately from white and unmarked on the same board', () => {
  const { store } = session();
  const state = store.getState();
  const b = lattice({ ...state, referenceMode: 'topology' })!;
  const ids = b.rows.flat();
  const send = (mode: 'check' | 'judge' = 'check') => programRequest(rules, store.getState(), mode).state;
  state.setActiveLayer('answer');
  const add = (slot: number, value: string) => state.addNumber({ ...digit, cellId: ids[slot], value });
  expect(add(5, '1')).toBe('');
  expect(add(5, '0')).toBe('');
  for (const value of ['9', '10', '01', 'NaN', 'X']) expect(add(0, value)).toBe('');
  expect(state.addNumber({ ...digit, cellId: 'missing', value: '1' })).toBe('');
  expect(add(0, '2')).toBeTruthy();
  const key = add(1, '?');
  expect(key).toBeTruthy();
  expect(add(2, '0')).toBeTruthy();
  expect(send()).toEqual({ shade: [1, 1, 0, ...Array(9).fill(null)], value: [2, null, 0, ...Array(9).fill(null)] });
  expect(send('judge')).toEqual({ shade: [1, 1, ...Array(10).fill(0)], value: [2, null, ...Array(10).fill(0)] });
  state.updateNumber(key, '8');
  state.updateNumber(key, '9');
  expect(send().value![1]).toBe(8);
  state.undo();
  expect(send().value![1]).toBeNull();
  state.setActiveLayer('problem');
  expect(state.setRingClue(ids[1], '2,1')).toBe(true);
  expect(send().shade![1]).toBeNull();
  state.undo();
  expect(send().shade![1]).toBe(1);
});

it('requires agreeing shade and value, and draws an undecided digit only for known black cells', () => {
  const { store } = session();
  const state = store.getState();
  const view = solverBoard(state);
  const { result } = prepareRuleBoard(rules, view.grid, view.problem);
  const shade = [1, 1, ...Array(10).fill(0)], value = [8, 2, ...Array(10).fill(0)];
  const answer = view.result(result({ status: 'unique', facts: { shade, value } })).answer!;
  expect(Object.values(answer.numbers).map(n => n.value).sort()).toEqual(['2', '8']);
  expect(answer.surfaces).toEqual({});
  const send = () => programRequest(rules, { ...state, puzzle: { ...state.puzzle, answer } }, 'judge').state;
  expect(send()).toEqual({ value, shade });
  const partial = view.result(result({ status: 'multiple', facts: {
    shade: [1, null, ...shade.slice(2)], value: [null, null, ...value.slice(2)] } })).partialAnswer!;
  expect(Object.values(partial.numbers).map(n => n.value)).toEqual(['?']);
  for (const bad of [0, 9, null, -1, '1'])
    expect(() => result({ status: 'unique', facts: { shade, value: [bad, ...value.slice(1)] } })).toThrow();
  expect(() => result({ status: 'unique', facts: { shade: [0, ...shade.slice(1)], value } })).toThrow();
  const [first] = Object.values(answer.numbers);
  first.position = 'corner';
  expect(send).toThrow();
  first.position = 'center';
  first.value = '01';
  expect(send).toThrow();
});

it('looks up a wall digit by the current cell, rejecting stale or repeated keys and ignoring vertices', () => {
  const { store } = session();
  const state = store.getState();
  const b = lattice({ ...state, referenceMode: 'topology' })!;
  const a = b.cell(0, 1)!.id, z = b.cell(2, 3)!.id, shared = state.topology!.vertices.values().next().value!.id;
  const file = state.exportPuzzle();
  const rename = (s: string, from: string, to: string) => s.replaceAll(JSON.stringify(from), JSON.stringify(to));
  const read = (raw: string, cellId: string) => {
    expect(store.getState().importPuzzle(raw)).toBe(true);
    const answer = createEmptyElements();
    answer.numbers.one = { ...digit, cellId, value: '6', id: 'one' };
    const board = { ...store.getState(), puzzle: { problem: createEmptyElements(), answer } };
    const ask = () => programRequest(rules, board, 'judge').state;
    const sent = ask();
    answer.numbers.two = { ...digit, cellId, value: '1', id: 'two' };
    expect(ask).toThrow();
    return sent.value!.indexOf(6);
  };
  expect(read(rename(file, a, shared), shared)).toEqual(read(file, a));
  const moved = rename(rename(file, a, 'replacement'), z, shared);
  expect(read(moved, shared)).toBe(11);
  expect(() => read(moved, a)).toThrow();
  expect(() => read(moved, 'cell_0_1')).toThrow();
});

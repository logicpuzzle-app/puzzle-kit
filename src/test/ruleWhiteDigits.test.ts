import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { readWhiteSums } from '../constraints/helpers/whiteDigits';
import { readRingInput } from '../constraints/helpers/runValues';
import { lattice } from '../constraints/helpers/lattice';
import { inputDomain, inDomain } from '../constraints/helpers/numberDomain';
import { clueMeaning } from '../rule-kit/answerControls';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import type { Constraint } from '../rule-kit/sets';
import { solverBoard } from '../rule-kit/solverBoard';
import { createEmptyElements } from '../store/slices/elements/state';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const shared: Constraint[] = [
  { type: 'action', action: 'shade' }, { type: 'action', action: 'cellValue' },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'output', layer: 'value' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'tapa:circle' }, { type: 'tool', tool: 'tapa:panel' }, { type: 'tool', tool: 'param:digits' },
];
const full: Constraint[] = [...shared, { type: 'rule', rule: { type: 'annotation', operator: 'latin-in-white' } }];
const rules: Constraint[] = [...shared, { type: 'rule', rule: { type: 'annotation', operator: 'white-run-sums' } },
  { type: 'tool', tool: 'tapa:out' }];
const circle = (slot: number) => ({ k: 'circle', c: [slot], v: 0 });
const panel = (changes = {}) => ({ k: 'panel', c: [], v: 0,
  t: JSON.stringify({ title: '丸の候補（1〜3）', h: 4, w: 4, clues: [[1, 2, [2, 2]]], marks: [[2, 1, '○']], ...changes }) });
const top = { k: 'out', c: [0, 1], v: 3, t: '3,3' };
const items = [circle(6), circle(9), panel(), top];
const sheet = { topo: 'square', h: 4, w: 4, size: 4, clues: [], items, params: [3], m: 'shade,num:1-5' };
const plan = boardPlan(rules)!;
const sample = ringSample(sheet, plan);
const number = { position: 'center', layer: 'answer', size: 'large', color: '#000000' } as const;
const session = () => createProgramSession({ ...base, constraints: rules, board: boardPlan(rules, sample) }, 'Renamed', true);

it('selects each white-digit board from the constraints regardless of order or title', () => {
  for (const set of [full, rules]) {
    const board = boardPlan(set)!;
    expect(boardPlan([...set].reverse())).toEqual(board);
    expect(board.count).toBe(set === full ? 'whiteDigits' : 'distinctDigits');
    for (const tool of set.filter(c => c.type === 'tool'))
      expect(clueMeaning(tool.tool, board)).toMatchObject({ type: 'annotation', operator: board.valueReading });
    for (const drop of set.filter(r => r.type === 'tool' || r.type === 'action' || r.type === 'output'))
      expect(boardPlan(set.filter(r => r !== drop))).toBeUndefined();
    expect(boardPlan([...set, { type: 'rule', rule: { type: 'ringRuns' } }])).toBeUndefined();
  }
  expect(boardPlan([...full, { type: 'tool', tool: 'tapa:out' }])).toBeUndefined();
  expect(ringProblem(rules, ringSample({ ...sheet, items: [...items].reverse() }, plan))).toEqual(sheet);
  const larger = { ...sheet, h: 7, w: 7, size: 7, items: [circle(9), circle(15), panel({ h: 7, w: 7 })] };
  expect(ringProblem(full, ringSample(larger, boardPlan(full)!))).toEqual(larger);
});

it('matches circle sites to the diagram exactly and rejects extra fields, duplicates and displaced hints', () => {
  for (const p of [{ h: 3 }, { title: '1' }, { extra: 1 }, { clues: [] }, { marks: [] }, { marks: [[2, 1, 'O']] },
    { marks: [[1, 2, '○']] }, { marks: [[2, 1, '○'], [2, 1, '○']] }, { clues: [[1, 2, [2, 2]], [1, 2, [2]]] },
    ...[[], [0], ['1'], [4], [3, 3, 1]].map(c => ({ clues: [[1, 2, c]] }))])
    expect(() => ringSample({ ...sheet, items: [circle(6), circle(9), panel(p), top] }, plan)).toThrow();
  for (const bad of [items.slice(1), items.slice(0, 2), [...items, circle(6)], [...items, circle(7)], [...items, top],
    [...items, panel()], [...items, { ...top, c: [3, 0], v: 2 }], [...items, { ...top, c: [1, 2] }],
    [...items, { ...top, c: [0, 0], t: '3,0' }], [{ ...circle(6), extra: 2 }, ...items.slice(1)]])
    expect(() => ringSample({ ...sheet, items: bad }, plan)).toThrow();
  expect(() => ringProblem(rules, { ...sample, distinctDigits: 1 })).toThrow();
});

it('distinguishes circle lengths from ordered sums made from disjoint digits', () => {
  expect(readRingInput('○', 'circle-lengths')).toEqual(['○']);
  expect(readRingInput('３、３', 'circle-lengths')).toEqual(['3,3']);
  for (const raw of ['0', '6', '4,3', '1,1,1,1,1', '○,2', '1,,2'])
    expect(readRingInput(raw, 'circle-lengths')).toBeNull();
  expect(readWhiteSums('０', 4)).toBe('0');
  expect(readWhiteSums('３、２ １', 5)).toBe('3,2,1');
  expect(readWhiteSums('3,3', 4)).toBe('3,3');
  expect(readWhiteSums('3,3', 3)).toBeNull();
  expect(readWhiteSums('15', 5)).toBe('15');
  for (const raw of ['1,1', '2,2', '0,1', '16', '1,', '1,,2', '4,3,2,1', '1.5', '06', '?'])
    expect(readWhiteSums(raw, 6)).toBeNull();
});

it('allows digits on circles but never black and preserves any existing white digit while editing', () => {
  const { store } = session();
  const state = store.getState();
  const ids = lattice({ ...state, referenceMode: 'topology' })!.rows.flat();
  const send = () => programRequest(rules, store.getState(), 'check');
  const count = (n: number) => state.setRuleCount('distinctDigits', n);
  state.setActiveLayer('answer');
  const add = (slot: number, value: string) => state.addNumber({ ...number, cellId: ids[slot], value });
  for (const i of [6, 9]) {
    expect(add(i, '0')).toBe('');
    expect(inDomain(inputDomain(store.getState(), 'answer', ids[i])!, '0')).toBe(false);
    expect(add(i, '2')).toBeTruthy();
  }
  for (const v of ['4', 'A', '00', '-1']) expect(add(0, v)).toBe('');
  for (const [i, v] of ['1', '3', '0', '?'].entries()) expect(add(i, v)).toBeTruthy();
  expect(count(2)).toBe(false);
  state.setActiveLayer('problem');
  for (const n of [0, 1, 6, 1.5]) expect(count(n)).toBe(false);
  expect(state.setRingClue(ids[6], '4')).toBe(false);
  const before = send();
  expect(before.state.value!.slice(0, 4)).toEqual([1, 3, 0, null]);
  expect(before.state.shade!.slice(0, 4)).toEqual([0, 0, 1, 0]);
  expect(state.setRingClue(ids[2], '○')).toBe(true);
  expect(send().state.shade![2]).toBe(0);
  state.undo();
  expect(send()).toEqual(before);
  expect(state.setRingClue(ids[1], '2')).toBe(true);
  expect(send().state.value![1]).toBe(3);
  state.undo();
  expect(count(2)).toBe(true);
  const after = send();
  expect(after.state.shade).toEqual(before.state.shade);
  expect(after.state.value!.slice(0, 4)).toEqual([1, null, 0, null]);
  expect(after.puzzle.distinctDigits).toBe(2);
  state.undo();
  expect(send()).toEqual(before);
  state.redo();
  expect(send()).toEqual(after);
});

it('renders explicit black and white digits and rejects mismatched shade, value or circle', () => {
  const { store } = session();
  const state = store.getState(), view = solverBoard(state);
  const { result } = prepareRuleBoard(rules, view.grid, view.problem);
  const shade = [1, 0, ...Array<number>(14).fill(0)], value = [0, 3, ...Array<number>(14).fill(2)];
  const answer = view.result(result({ status: 'unique', facts: { shade, value } })).answer!;
  expect(Object.values(answer.numbers)).toHaveLength(16);
  const send = () => programRequest(rules, { ...state, puzzle: { ...state.puzzle, answer } }, 'judge').state;
  expect(send()).toEqual({ value, shade });
  for (const bad of [0, 4, 18, null, -1, '1'])
    expect(() => result({ status: 'unique', facts: { shade, value: [0, bad, ...value.slice(2)] } })).toThrow();
  const conflict = { shade: shade.with(6, 1), value: value.with(6, 0) };
  expect(() => result({ status: 'unique', facts: conflict })).toThrow();
  Object.values(answer.numbers)[0].value = '4';
  expect(send).toThrow();
});

it('looks up a digit by the current cell, rejecting stale or repeated keys and ignoring vertices', () => {
  const { store } = session();
  const state = store.getState();
  const b = lattice({ ...state, referenceMode: 'topology' })!;
  const a = b.cell(0, 1)!.id, z = b.cell(3, 2)!.id, shared = state.topology!.vertices.values().next().value!.id;
  const file = state.exportPuzzle();
  const rename = (s: string, from: string, to: string) => s.replaceAll(JSON.stringify(from), JSON.stringify(to));
  const read = (raw: string, cellId: string) => {
    expect(store.getState().importPuzzle(raw)).toBe(true);
    const answer = createEmptyElements();
    answer.numbers.one = { ...number, cellId, value: '3', id: 'one' };
    const board = { ...store.getState(), puzzle: { problem: { ...createEmptyElements(), ruleParameters: { distinctDigits: 3 } }, answer } };
    const ask = () => programRequest(rules, board, 'judge').state;
    const sent = ask();
    answer.numbers.two = { ...number, cellId, value: '1', id: 'two' };
    expect(ask).toThrow();
    return sent.value!.indexOf(3);
  };
  expect(read(rename(file, a, shared), shared)).toEqual(read(file, a));
  const moved = rename(rename(file, a, 'replacement'), z, shared);
  expect(read(moved, shared)).toBe(14);
  expect(() => read(moved, a)).toThrow();
  expect(() => read(moved, 'cell_0_1')).toThrow();
});

import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { readListInput, validList } from '../constraints/helpers/boardLists';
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
const annotations = ['crosswords', 'spell-paths', 'white-letters'] as const;
type Reading = typeof annotations[number];
const list = ['ART', 'ART', 'ANT'];
const label = { k: 'label', v: 0, c: [], t: '単語\nART  ART  ANT' };
const given = { k: 'sym', c: [1], v: 0, t: 'A' };
const gray = { k: 'grey', c: [0, 3], v: 0 };
const number = { position: 'center', layer: 'answer', size: 'large', color: '#000000' } as const;

function setup(operator: Reading) {
  const extra = operator === 'spell-paths' ? 'tapa:sym' : operator === 'white-letters' ? 'tapa:grey' : undefined;
  const rules: Constraint[] = [
    { type: 'tool', tool: 'ring-runs' }, { type: 'tool', tool: 'tapa:label' },
    { type: 'action', action: 'shade' }, { type: 'action', action: 'cellValue' },
    { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
    { type: 'rule', rule: { type: 'whiteClues' } },
    { type: 'rule', rule: { type: 'ringRuns' } },
    { type: 'rule', rule: { type: 'annotation', operator } },
    { type: 'rule', rule: { type: 'connected', color: 'black' } },
    { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
    { type: 'output', layer: 'shade' }, { type: 'output', layer: 'value' },
  ];
  if (extra) rules.push({ type: 'tool', tool: extra });
  const items = operator === 'spell-paths' ? [label, given] : operator === 'white-letters' ? [label, gray] : [label];
  const sheet = { topo: 'square', size: 4, h: 4, w: 4, clues: [[0, [3]]], items, params: [], m: 'shade,letter:ABCDEFGHIJKLMNOPQRSTUVWXYZ' };
  const plan = boardPlan(rules)!;
  const sample = ringSample(sheet, plan);
  const { store } = createProgramSession({ ...base, constraints: rules, board: boardPlan(rules, sample) }, 'Any title', true);
  const state = store.getState();
  const ids = lattice({ ...state, referenceMode: 'topology' })!.rows.flat();
  const view = solverBoard(state);
  const { result } = prepareRuleBoard(rules, view.grid, view.problem);
  return { rules, plan, sample, sheet, store, state, ids, result, view, extra };
}

for (const mode of annotations) {
  it(mode + ' uses the annotation, tools and outputs regardless of their order or the title', () => {
    const { plan, rules, sheet, sample, extra } = setup(mode);
    expect(boardPlan([...rules].reverse())).toEqual(plan);
    expect(plan.list).toBe('words');
    for (const name of ['tapa:label', ...(extra ? [extra] : [])])
      expect(clueMeaning(name, plan)).toMatchObject({ type: 'annotation', operator: mode });
    expect(sample.list).toEqual(list);
    expect(ringProblem(rules, sample)).toEqual(sheet);
    for (const c of rules.filter(c => c.type !== 'rule' || c.rule.type === 'annotation' || c.rule.type === 'ringRuns'))
      expect(boardPlan(rules.filter(r => r !== c))).toBeUndefined();
    for (const item of [label, gray, given, { ...given, c: [0] }, { ...given, t: 'a' }]) {
      expect(() => ringSample({ ...sheet, items: [...sheet.items, item] }, plan)).toThrow();
    }
  });

  it(mode + ' preserves the distinction between missing, undecided and explicit opposite color', () => {
    const { store, ids, rules, state } = setup(mode);
    state.setActiveLayer('answer');
    const black = Number(mode !== 'white-letters');
    const add = (value: string, at = 2) => state.addNumber({ ...number, cellId: ids[at], value });
    const send = () => programRequest(rules, store.getState(), 'check').state;
    const current = () => [send().shade![2], send().value![2]];
    expect(add('A', 0)).toBe('');
    expect(current()).toEqual([null, null]);
    for (const value of ['a', '1', '01', 'Ａ', 'AA', ' ', '', '2', 'aZ']) expect(add(value)).toBe('');
    expect(add('?')).toBeTruthy();
    expect(current()).toEqual([black, null]);
    expect(add('0')).toBeTruthy();
    expect(current()).toEqual([1 - black, 0]);
    expect(add('Z')).toBeTruthy();
    expect(current()).toEqual([black, 26]);
    expect(state.setRuleList(['TRAIN'])).toBe(false);
    state.undo();
    expect(current()).toEqual([1 - black, 0]);
    const fixed = mode === 'white-letters' ? 3 : mode === 'spell-paths' ? 1 : 0;
    expect(inDomain(inputDomain(store.getState(), 'answer', ids[fixed])!, 'Z')).toBe(false);
    expect(add('B', fixed)).toBe('');
    expect(send().value![fixed]).toBe(Number(mode === 'spell-paths'));
    expect(send().shade![fixed]).toBe(Number(mode === 'spell-paths'));
  });
}

it('normalizes an edited list but rejects corrupt provider labels and invalid saved entries', () => {
  const { sheet, plan, sample, rules } = setup('crosswords');
  expect(readListInput('words', 'ＡＲＴ、art, ant', 16)).toEqual(list);
  for (const s of ['ART,', '1', 'A.B', 'ß', 'cat dog', 'CAT,,DOG', 'a', 'a'.repeat(17)])
    expect(readListInput('words', s, 16)).toBeUndefined();
  for (const entries of [['ant'], [''], ['A'], ['ART', 2], Array<string>(17).fill('GO'), new Array<string>(3)]) {
    expect(validList('words', entries, 16)).toBe(false);
    expect(boardPlan(rules, { ...sample, list: entries })?.sample).toBeUndefined();
  }
  for (const data of [{ m: 'shade' }, { params: [1] }, { items: [] }, { items: [{ ...label, v: 1 }] },
    { items: [{ ...label, extra: null }] }, { items: [{ ...label, c: [1] }] }, { items: [{ ...label, t: '単語\nart' }] },
    { items: [{ ...label, t: '単語\nART ANT' }] }, { items: [{ ...label, t: 'XXXART' }] }])
    expect(() => ringSample({ ...sheet, ...data }, plan)).toThrow();
});

it('rejects incorrect solver colors and inconsistent fixed letters, including partial facts', () => {
  const { result, view } = setup('spell-paths');
  const shade = [0, 1, 1, ...Array<number>(13).fill(0)];
  const value = [0, 1, 26, ...Array<number>(13).fill(0)];
  for (const [pos, n] of [[0, 1], [1, 0], [1, 2], [2, 0], [2, 27], [3, 1]]) {
    const bad = value.map((v, i) => i === pos ? n : v);
    for (const status of ['unique', 'multiple'])
      expect(() => result({ status, facts: { shade, value: bad } })).toThrow();
  }
  const exact = view.result(result({ status: 'unique', facts: { shade, value } })).answer!;
  expect(Object.values(exact.numbers).map(e => e.value)).toEqual(['Z']);
  const partial = view.result(result({ status: 'multiple', facts: { shade, value: value.map((v, i) => i === 2 ? null : v) } }));
  expect(Object.values(partial.partialAnswer!.numbers).map(e => e.value)).toEqual(['?']);
});

it('rejects letters on gray sites and keeps white letters separate from black marks', () => {
  const { result, view, state, rules } = setup('white-letters');
  const shade = [0, 0, 1, 0, ...Array<number>(12).fill(1)];
  const value = [0, 26, ...Array<number>(14).fill(0)];
  for (const pos of [0, 1, 2, 3]) {
    const bad = value.map((n, i) => i !== pos ? n : n ? 0 : 1);
    expect(() => result({ status: 'unique', facts: { shade, value: bad } })).toThrow();
  }
  const answer = view.result(result({ status: 'unique', facts: { shade, value } })).answer!;
  const send = () => programRequest(rules, { ...state, puzzle: { ...state.puzzle, answer } }, 'judge').state;
  expect(send()).toEqual({ shade, value });
  Object.values(answer.numbers)[0].value = '1';
  expect(send).toThrow();
});

it('adding a given over an answer and undoing the edit are atomic', () => {
  const { state, store, ids, rules } = setup('spell-paths');
  const send = () => programRequest(rules, store.getState(), 'check').state;
  state.setActiveLayer('answer');
  expect(state.addNumber({ ...number, cellId: ids[2], value: 'T' })).toBeTruthy();
  state.setActiveLayer('problem');
  const before = send();
  const symbol = Object.values(state.puzzle.problem.symbols)[0];
  expect(state.addSymbol({ ...symbol, cellId: ids[2] })).toBeTruthy();
  expect(Object.keys(store.getState().puzzle.answer.numbers)).toHaveLength(0);
  expect(send().value![2]).toBe(1);
  state.undo();
  expect(send()).toEqual(before);
});

it('looks up a letter by the current cell, rejecting stale or repeated keys and ignoring vertices', () => {
  const { store, rules } = setup('crosswords');
  const state = store.getState();
  const b = lattice({ ...state, referenceMode: 'topology' })!;
  const a = b.cell(0, 1)!.id, z = b.cell(3, 2)!.id, shared = state.topology!.vertices.values().next().value!.id;
  const file = state.exportPuzzle();
  const rename = (s: string, from: string, to: string) => s.replaceAll(JSON.stringify(from), JSON.stringify(to));
  const read = (raw: string, cellId: string) => {
    expect(store.getState().importPuzzle(raw)).toBe(true);
    const answer = createEmptyElements();
    answer.numbers.one = { ...number, cellId, value: 'T', id: 'one' };
    const board = { ...store.getState(), puzzle: { problem: { ...createEmptyElements(), ruleParameters: { list } }, answer } };
    const ask = () => programRequest(rules, board, 'judge').state;
    const sent = ask();
    answer.numbers.two = { ...number, cellId, value: 'Z', id: 'two' };
    expect(ask).toThrow();
    return sent.value!.indexOf(20);
  };
  expect(read(rename(file, a, shared), shared)).toEqual(read(file, a));
  const moved = rename(rename(file, a, 'replacement'), z, shared);
  expect(read(moved, shared)).toBe(14);
  expect(() => read(moved, a)).toThrow();
  expect(() => read(moved, 'cell_0_1')).toThrow();
});

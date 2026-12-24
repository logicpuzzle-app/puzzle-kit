import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { readWritten } from '../constraints/helpers/writtenClues';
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
const rules: Constraint[] = [
  { type: 'action', action: 'shade' }, { type: 'action', action: 'cellValue' },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square', style: 'latin' } },
  { type: 'rule', rule: { type: 'annotation', operator: 'latin-letters' } },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'output', layer: 'value' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'tapa:ctext' }, { type: 'tool', tool: 'tapa:label' }, { type: 'tool', tool: 'param:letters' },
];
const label = (s: string) => ({ k: 'label', c: [], v: 0, t: '各行・各列に ' + s + ' を1文字ずつ' });
const clue = (slot: number, t: string) => ({ k: 'ctext', c: [slot], v: 0, t });
const items = [label('DOR'), clue(6, 'RDORODR'), clue(9, 'RDORODR')];
const sheet = { topo: 'square', h: 4, w: 4, size: 4, clues: [], items, params: [3], m: 'shade,letter:DORW', cs: 'latin' };
const plan = boardPlan(rules)!;
const sample = ringSample(sheet, plan);
const number = { position: 'center', layer: 'answer', size: 'large', color: '#000000' } as const;
const session = () => createProgramSession({ ...base, constraints: rules, board: boardPlan(rules, sample) }, 'Renamed', true);

it('requires the written annotation and its tools, without numeric runs or a separate white clue rule', () => {
  expect(boardPlan([...rules].reverse())).toEqual(plan);
  expect(plan.count).toBe('lineLetters');
  for (const name of ['tapa:ctext', 'tapa:label', 'param:letters'])
    expect(clueMeaning(name, plan)).toMatchObject({ type: 'annotation', operator: 'latin-letters' });
  for (const drop of rules.filter(r => r.type === 'tool' || r.type === 'action' || r.type === 'output'))
    expect(boardPlan(rules.filter(r => r !== drop))).toBeUndefined();
  for (const type of ['ringRuns', 'whiteClues'] as const)
    expect(boardPlan([...rules, { type: 'rule', rule: { type } }])).toBeUndefined();
  expect(boardPlan(rules.map(c => c.type === 'rule' && c.rule.type === 'tapaBoard' ?
    { ...c, rule: { type: 'tapaBoard', grid: 'square' } } : c))).toBeUndefined();
  expect(ringProblem(rules, sample)).toEqual(sheet);
  const longer = { ...sheet, params: [4], items: [label('DORW'), clue(1, 'RW·RW'), clue(4, '–')] };
  expect(ringProblem(rules, ringSample(longer, plan))).toEqual(longer);
});

it('does not repair conflicting labels, out-of-range letters or corrupted clues silently', () => {
  for (const invalid of [{ cs: 'letters' }, { m: 'shade,letter:DOR' }, { params: [] }, { params: [3, 1] },
    { params: ['3'] }, { params: [0] }, { params: [5] }, { params: [4] }, { items: items.slice(1) },
    { items: [...items, label('DOR')] }, { items: [{ ...items[0], v: 1 }] }, { items: [{ ...items[0], c: [0] }] },
    { items: [{ ...items[0], extra: 0 }] }, { items: [label('DRO')] }, { items: [...items, clue(6, 'D')] },
    { items: [...items, clue(5, 'W')] }, { items: [...items, clue(4, 'D··O')] }, { clues: [[6, [7]]] }])
    expect(() => ringSample({ ...sheet, ...invalid }, plan)).toThrow();
  expect(() => ringProblem(rules, { ...sample, lineLetters: 2 })).toThrow();
});

it('counts the gap between the last and first groups and keeps duplicates and direction', () => {
  const parse = (s: string) => readWritten(s, 'latin-letters');
  expect(parse('ｒｗ・rw')).toBe('RW·RW');
  expect(parse('DO.R')).toBe('DO·R');
  expect(parse('ODRDORWR')).toBe('ODRDORWR');
  expect(parse('D·D·R·O')).toBe('D·D·R·O');
  expect(parse('-')).toBe('–');
  for (const v of ['', '0', '?', '·', 'DO·', '·W', 'WO··D', 'DO-A', 'D·D·R·OR', 'ODRDORWRD', 'D·–'])
    expect(parse(v)).toBeNull();
});

it('protects the letters needed by a clue and makes only removed letters undecided in one undo', () => {
  const { store } = session();
  const state = store.getState();
  const ids = lattice({ ...state, referenceMode: 'topology' })!.rows.flat();
  const send = () => programRequest(rules, store.getState(), 'check');
  const count = (n: number) => state.setRuleCount('lineLetters', n);
  state.setActiveLayer('answer');
  const add = (slot: number, value: string) => state.addNumber({ ...number, cellId: ids[slot], value });
  expect(add(6, 'D')).toBe('');
  expect(inDomain(inputDomain(store.getState(), 'answer', ids[6])!, 'D')).toBe(false);
  for (const invalid of ['1', 'A', 'r', 'W', 'DD']) expect(add(0, invalid)).toBe('');
  for (const [i, value] of ['D', 'R', 'O', '?', '0'].entries()) expect(add(i, value)).toBeTruthy();
  expect(count(4)).toBe(false);
  state.setActiveLayer('problem');
  for (const n of [0, 1, 2, 5, 2.5]) expect(count(n)).toBe(false);
  expect(state.setRingClue(ids[6], 'DW')).toBe(false);
  expect(state.setRingClue(ids[6], '')).toBe(true);
  expect(count(2)).toBe(false);
  expect(state.setRingClue(ids[9], 'do')).toBe(true);
  const before = send();
  expect(before.puzzle.lineLetters).toBe(3);
  expect(before.state.value!.slice(0, 7)).toEqual([1, 3, 2, null, 0, null, null]);
  expect(count(2)).toBe(true);
  const after = send();
  expect(after.puzzle.lineLetters).toBe(2);
  expect(after.state.shade).toEqual(before.state.shade);
  expect(after.state.value!.slice(0, 7)).toEqual([1, null, 2, null, 0, null, null]);
  state.undo();
  expect(send()).toEqual(before);
  state.redo();
  expect(send()).toEqual(after);
});

it('maps one-based solver values to the selected alphabet and rejects out-of-range facts', () => {
  const { store } = session();
  const state = store.getState(), view = solverBoard(state);
  const { result } = prepareRuleBoard(rules, view.grid, view.problem);
  const shade = [0, 1, ...Array<number>(14).fill(0)], value = [0, 3, ...Array<number>(14).fill(0)];
  const answer = view.result(result({ status: 'unique', facts: { shade, value } })).answer!;
  expect(Object.values(answer.numbers).map(n => n.value)).toEqual(['R']);
  const send = () => programRequest(rules, { ...state, puzzle: { ...state.puzzle, answer } }, 'judge').state;
  expect(send()).toEqual({ value, shade });
  for (const bad of [0, 4, 18, null, -1, '1'])
    expect(() => result({ status: 'unique', facts: { shade, value: [0, bad, ...value.slice(2)] } })).toThrow();
  Object.values(answer.numbers)[0].value = 'W';
  expect(send).toThrow();
});

it('looks up a letter by the current cell, rejecting stale or repeated keys and ignoring vertices', () => {
  const { store } = session();
  const state = store.getState();
  const b = lattice({ ...state, referenceMode: 'topology' })!;
  const a = b.cell(0, 1)!.id, z = b.cell(3, 2)!.id, shared = state.topology!.vertices.values().next().value!.id;
  const file = state.exportPuzzle();
  const rename = (s: string, from: string, to: string) => s.replaceAll(JSON.stringify(from), JSON.stringify(to));
  const read = (raw: string, cellId: string) => {
    expect(store.getState().importPuzzle(raw)).toBe(true);
    const answer = createEmptyElements();
    answer.numbers.one = { ...number, cellId, value: 'R', id: 'one' };
    const board = { ...store.getState(), puzzle: { problem: { ...createEmptyElements(), ruleParameters: { lineLetters: 3 } }, answer } };
    const ask = () => programRequest(rules, board, 'judge').state;
    const sent = ask();
    answer.numbers.two = { ...number, cellId, value: 'D', id: 'two' };
    expect(ask).toThrow();
    return sent.value!.indexOf(3);
  };
  expect(read(rename(file, a, shared), shared)).toEqual(read(file, a));
  const moved = rename(rename(file, a, 'replacement'), z, shared);
  expect(read(moved, shared)).toBe(14);
  expect(() => read(moved, a)).toThrow();
  expect(() => read(moved, 'cell_0_1')).toThrow();
});

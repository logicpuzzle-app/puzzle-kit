import { readListInput, validList } from '../constraints/helpers/boardLists';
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
  { type: 'rule', rule: { type: 'readClue', operator: 'domino-values' } },
  { type: 'rule', rule: { type: 'annotation', operator: 'domino-labels' } },
  { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'output', layer: 'value' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'ring-runs' }, { type: 'tool', tool: 'tapa:label' }, { type: 'tool', tool: 'param:dominoes' },
];
const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const label = (list: string[]) => ({ k: 'label', c: [], v: 0, t: 'ドミノ　' + list.join('、') });
const pieces = ['1–3', '2–3', '3–3'];
const sheet = { topo: 'square', h: 4, w: 4, size: 4, clues: [[0, [2]], [6, [15]], [9, [1]]],
  items: [label(pieces)], params: [1, 3, 2, 3, 3, 3], m: 'shade,num:1-3' };
const plan = boardPlan(rules)!;
const sample = ringSample(sheet, plan);
const session = () => createProgramSession({ ...base, constraints: rules, board: boardPlan(rules, sample) }, 'Renamed', true);
const digit = { position: 'center', size: 'large', layer: 'answer', color: '#000000' } as const;

it('requires the exact operations and derives the display label from one puzzle list', () => {
  expect(boardPlan([...rules].reverse())).toEqual(plan);
  expect(answerInputs(plan)).toEqual({ cells: 'numbers' });
  for (const name of ['ring-runs', 'tapa:label', 'param:dominoes'])
    expect(clueMeaning(name, plan)).toMatchObject({ type: 'readClue', operator: 'domino-values' });
  for (const constraint of rules.filter(r => r.type === 'tool' || r.type === 'action' || r.type === 'output'))
    expect(boardPlan(rules.filter(r => r !== constraint))).toBeUndefined();
  expect(boardPlan(rules.map(c => c.type === 'rule' && c.rule.type === 'readClue' ?
    { ...c, rule: { ...c.rule, operator: 'weighted-shades' } } : c))).toBeUndefined();
  expect(ringProblem(rules, sample)).toEqual(sheet);
  const list = ['1–2', '3–1', '1–2'];
  expect(ringProblem(rules, { ...sample, list })).toEqual({ ...sheet, items: [label(list)], params: [1, 2, 3, 1, 1, 2] });
  expect(boardPlan(rules, { ...sample, list: ['2-2'] })?.sample).toBeUndefined();
  expect(boardPlan(rules, { ...sample, lineDigits: 3 })?.sample).toBeUndefined();
  for (const data of [{ m: 'shade,num:1-8' }, { params: [] }, { params: [1, 3, 2] }, { params: ['1', '3'] },
    { items: [] }, { items: [label(list)] }, { items: [{ ...label(pieces), v: 3 }] }, { items: [{ ...label(pieces), c: [5] }] },
    { items: [{ ...label(pieces), extra: 'x' }] }, { h: 4, w: 5 }, { h: 6, w: 6, size: 6 },
    { params: [0, 3], items: [label(['0–3'])] }, { params: [3, 4], items: [label(['3–4'])] }, { clues: [[0, [0, 1]]] }])
    expect(() => ringSample({ ...sheet, ...data }, plan)).toThrow();
  const larger = { ...sheet, h: 5, w: 5, size: 5 };
  expect(ringProblem(rules, ringSample(larger, plan))).toEqual(larger);
});

it('preserves multiplicity and order and rejects a partial pair or a hole in the list', () => {
  const read = (s: string) => readListInput('dominoes', s, 16);
  expect(read('１－２、 3 – 1, 1-2')).toEqual(['1–2', '3–1', '1–2']);
  for (const raw of ['', '1–2,', '1–2,,1–3', '1–2 1–3', '1', '3–4', '2–0', '01–1', '1–2–3'])
    expect(read(raw)).toBeUndefined();
  const sparse = new Array<string>(2);
  sparse[1] = '1–1';
  for (const list of [null, {}, '', [], sparse, ['2-3'], ['1–2', 3], Array(17).fill('1–1')])
    expect(validList('dominoes', list, 16)).toBe(false);
});

it('counts the pips around each run and reserves one gap between runs', () => {
  const read = (s: string) => readRingInput(s, 'domino-values');
  expect(read('１５')).toEqual([15]);
  expect(read('1,5')).toEqual([1, 5]);
  expect(read('0')).toEqual([0]);
  expect(read('24')).toEqual([24]);
  expect(read('3 3 3 3')).toEqual([3, 3, 3, 3]);
  for (const raw of ['0,1', '4,3,3,3', '25', '?', '1.5', '-1']) expect(read(raw)).toBeNull();
});

it('edits a list in the problem layer and restores it with a single undo', () => {
  const { store } = session();
  const state = store.getState();
  const ids = lattice({ ...state, referenceMode: 'topology' })!.rows.flat();
  const send = () => programRequest(rules, store.getState(), 'check');
  state.setActiveLayer('answer');
  const add = (slot: number, value: string) => state.addNumber({ ...digit, cellId: ids[slot], value });
  expect(add(0, '1')).toBe('');
  expect(add(1, '4')).toBe('');
  expect(add(1, '3')).toBeTruthy();
  expect(state.setRuleList(['1–2'])).toBe(false);
  state.setActiveLayer('problem');
  expect(state.setRuleList(['4–2'])).toBe(false);
  expect(state.setRuleCount('lineDigits', 2)).toBe(false);
  const before = send();
  expect(before.puzzle.list).toEqual(pieces);
  const list = ['3–1', '3–1'];
  expect(state.setRuleList(list)).toBe(true);
  list.pop();
  const after = send();
  expect(after.puzzle.list).toEqual(['3–1', '3–1']);
  expect(after.state).toEqual(before.state);
  state.undo();
  expect(send()).toEqual(before);
  state.redo();
  expect(send()).toEqual(after);
});

it('rejects missing, unknown or inconsistent settings in a stored puzzle', () => {
  const state = session().store.getState();
  for (const ruleParameters of [undefined, {}, { lineDigits: 3 }, { list: [] },
    { list: ['2–4'] }, { list: pieces, lineDigits: 1 }]) {
    const problem = { ...state.puzzle.problem, ruleParameters };
    expect(() => programRequest(rules, { ...state, puzzle: { ...state.puzzle, problem } }, 'judge')).toThrow();
  }
});

it('keeps the list on resize and refuses to silently truncate an oversized clue', () => {
  const { store } = session();
  const state = store.getState();
  state.setGrid({ rows: 5, cols: 5 });
  expect(store.getState().grid.rows).toBe(5);
  expect(store.getState().puzzle.problem.ruleParameters?.list).toEqual(pieces);
  const many = Array<string>(17).fill('2–3');
  expect(state.setRuleList(many)).toBe(true);
  state.setGrid({ rows: 4, cols: 4 });
  expect(store.getState().grid.rows).toBe(5);
  expect(store.getState().puzzle.problem.ruleParameters?.list).toEqual(many);
  expect(state.setRuleList(pieces)).toBe(true);
  state.setGrid({ rows: 4, cols: 4 });
  expect(store.getState().grid.rows).toBe(4);
  expect(store.getState().puzzle.problem.ruleParameters?.list).toEqual(pieces);
});

it('uses the domino digit range in both directions of the solver adapter', () => {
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
    const board = { ...store.getState(), puzzle: { problem: { ...createEmptyElements(), ruleParameters: { list: pieces } }, answer } };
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

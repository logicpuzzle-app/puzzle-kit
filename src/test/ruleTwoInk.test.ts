import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { lattice } from '../constraints/helpers/lattice';
import { createEmptyElements } from '../store/slices/elements/state';
import { clueMeaning } from '../rule-kit/answerControls';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { nativeShape, prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { exampleFile, ringProblem, ringSample } from '../rule-kit/ringProblem';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import type { Constraint } from '../rule-kit/sets';
import { solverBoard } from '../rule-kit/solverBoard';

const rules: Constraint[] = [
  { type: 'rule', rule: { type: 'annotation', operator: 'two-independent-walls' } },
  { type: 'tool', tool: 'ring-runs' },
  { type: 'action', action: 'cellValue' }, { type: 'output', layer: 'shade' },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'value' },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'readClue', operator: 'one-of-two-colors' } },
];
const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const sheet = { topo: 'square', size: 2, h: 2, w: 3, items: [], params: [], clues: [[1, [0]]], m: 'shade,grey' };
const plan = boardPlan(rules)!;
const sample = ringSample(sheet, plan);
const program = { ...base, constraints: rules, board: boardPlan(rules, sample) };
const session = () => createProgramSession(program, 'Different title', true);
const gray = { layer: 'answer', color: '#999999', displayMode: 'fill' } as const;

it('matches both actions, both outputs and the reading without relying on a name, order or example size', () => {
  expect(boardPlan([...rules].reverse())).toEqual(plan);
  expect(plan.bounds.squareSides).toBeUndefined();
  expect(nativeShape(rules)?.outputs).toEqual(new Set(['shade', 'value']));
  expect(clueMeaning('ring-runs', plan)).toEqual({ type: 'readClue', operator: 'one-of-two-colors',
    label: 'ruleDb.reading.one-of-two-colors' });
  const { controls } = session();
  expect(controls.choices.map(c => [c.kind, c.settings.color])).toEqual([
    ['shade', '#000000'], ['shade', '#999999'], ['dot', '#000000'],
  ]);
  expect(ringProblem(rules, sample)).toEqual(sheet);
  const record = { id: program.doc.id, key: 'renamed', constraints: rules, modes: sheet.m,
    paintClues: false, shapes: [], composite: false };
  const collection = { ...program, collection: { no: 1, category: 'colors', author: 'Test' } };
  expect(exampleFile(collection, record)).toBe('/rule-tapa/data/renamed.json');
  expect(() => exampleFile(collection, { ...record, modes: 'shade' })).toThrow();
  for (const patch of [{ m: 'shade' }, { pc: 1 }, { items: [{ k: 'grey', c: [3], v: 0 }] },
    { clues: [[1, [2]], [1, [3]]] }, { clues: [[6, [3]]] }]) {
    expect(() => ringSample({ ...sheet, ...patch }, plan)).toThrow();
  }
});

it('does not silently convert incomplete or unrelated value readings to ordinary shading', () => {
  const extra: Constraint = { type: 'rule', rule: { type: 'placement', operator: 'extra' } };
  for (const cs of [
    ...rules.map((_, i) => rules.filter((_, j) => i !== j)), [...rules, extra], [...rules, rules[0]],
    rules.filter(c => !(c.type === 'action' && c.action === 'cellValue' || c.type === 'output' && c.layer === 'value')),
    rules.filter(c => !(c.type === 'action' && c.action === 'cellValue' || c.type === 'output' && c.layer === 'value' ||
      c.type === 'rule' && c.rule.type === 'annotation')),
    rules.map(c => c.type === 'rule' && c.rule.type === 'readClue' ? { ...c, rule: { ...c.rule, operator: 'other' } } : c),
  ]) expect(boardPlan(cs)).toBeUndefined();
});

it('keeps white, unset, black and gray separate, including after a clue edit and undo', () => {
  const { store } = session();
  const state = store.getState();
  const keys = lattice({ ...state, referenceMode: 'topology' })!.rows.flat();
  state.setActiveLayer('answer');
  const ask = (op: 'check' | 'judge') => programRequest(rules, store.getState(), op).state;
  expect(state.addSurface({ ...gray, cellId: keys[1] })).toBe('');
  expect(state.addSurface({ ...gray, cellId: keys[0] })).toBeTruthy();
  expect(state.addSurface({ ...gray, cellId: keys[3], color: '#000000' })).toBeTruthy();
  expect(state.addSurface({ ...gray, cellId: keys[4], displayMode: 'dot' })).toBeTruthy();
  expect(state.addSurface({ ...gray, cellId: keys[5], color: '#CFCFCF' })).toBeTruthy();
  const expected = { shade: [1, null, null, 1, 0, 0], value: [2, null, null, 1, 0, 0] };
  expect(ask('check')).toEqual(expected);
  expect(ask('judge')).toEqual({ shade: [1, 0, 0, 1, 0, 0], value: [2, 0, 0, 1, 0, 0] });
  state.setActiveLayer('problem');
  expect(state.setRingClue(keys[0], '2')).toBe(true);
  expect(ask('judge')).toMatchObject({ value: [0, 0, 0, 1, 0, 0] });
  state.undo();
  expect(ask('check')).toEqual(expected);
});

it('checks paired solver facts before creating one surface per known color', () => {
  const { store } = session();
  const view = solverBoard(store.getState());
  const { result } = prepareRuleBoard(rules, view.grid, view.problem);
  const shade = [1, 0, 0, 1, 0, 0], value = [2, 0, 0, 1, 0, 0];
  const check = (facts: unknown, status = 'unique') => view.result(result({ status, facts }));
  for (const bad of [{ shade }, { value }, { shade, value: [2, 0] },
    ...[0, 3, -1, null, 1.5].map(n => ({ shade, value: [n, ...value.slice(1)] })),
    { shade, value: [2, 0, 1, 1, 0, 0] }, { shade: [1, 1, 0, 1, 0, 0], value: [2, 2, 0, 1, 0, 0] }])
    expect(() => check(bad)).toThrow();
  const answer = check({ shade, value }).answer!;
  expect(answer.numbers).toEqual({});
  expect(Object.values(answer.surfaces).map(s => s.color).sort()).toEqual(['#000000', '#999999']);
  const partial = check({ shade, value: [null, 0, 0, 1, 0, 0] }, 'multiple').partialAnswer!;
  expect(Object.values(partial.surfaces).map(s => s.color)).toEqual(['#000000']);
  expect(() => check({ shade, value: [null, 0, 0, 3, 0, 0] }, 'multiple')).toThrow();
});

it('resolves a cell within its own kind after renaming or moving and rejects stale or duplicate targets', () => {
  const { store } = session();
  const state = store.getState();
  const board = lattice({ ...state, referenceMode: 'topology' })!;
  const from = board.cell(0, 0)!.id, to = board.cell(1, 2)!.id;
  const shared = state.topology!.vertices.values().next().value!.id;
  const original = state.exportPuzzle();
  const rename = (file: string, a: string, b: string) => file.replaceAll(JSON.stringify(a), JSON.stringify(b));
  function read(file: string, cellId: string) {
    expect(store.getState().importPuzzle(file)).toBe(true);
    const answer = createEmptyElements();
    answer.surfaces.first = { ...gray, cellId, id: 'first' };
    const view = { ...store.getState(), puzzle: { problem: createEmptyElements(), answer } };
    const ask = () => programRequest(rules, view, 'judge').state;
    const sent = ask();
    answer.surfaces.second = { ...gray, cellId, id: 'second' };
    expect(ask).toThrow();
    delete answer.surfaces.second;
    answer.surfaces.first.color = '#aaaaaa';
    expect(ask).toThrow();
    return sent;
  }
  expect(read(rename(original, from, shared), shared)).toEqual(read(original, from));
  const moved = rename(rename(original, from, 'another'), to, shared);
  expect(read(moved, shared)).toEqual({ shade: [0, 0, 0, 0, 0, 1], value: [0, 0, 0, 0, 0, 2] });
  expect(() => read(moved, from)).toThrow();
  expect(() => read(moved, 'cell_0_1')).toThrow();
});

import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { readOutsideSymbol } from '../constraints/helpers/outsideSymbol';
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
const rules: Constraint[] = [
  { type: 'action', action: 'shade' }, { type: 'action', action: 'cellValue' },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'rule', rule: { type: 'placement', operator: 'dominoes-poles' } },
  { type: 'rule', rule: { type: 'annotation', operator: 'poles' } },
  { type: 'output', layer: 'value' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'tapa:region' }, { type: 'tool', tool: 'tapa:out' },
];
const group = (c: number[], t?: string) => ({ k: 'region', c, v: 0, ...(t && { t }) });
const pairs = [[0, 1], [2, 6], [4, 5], [8, 9], [10, 11], [13, 14]];
const top = { k: 'out', c: [0, 1], t: '+1', v: 1 };
const right = { k: 'out', c: [1, 2], t: '−0', v: 0 };
const items = [...pairs.map(c => group(c)), group([3], '0'), group([7], '1·1'), group([12], '1'), group([15]), top, right];
const sheet = { topo: 'square', h: 4, w: 4, size: 4, clues: [], items, params: [], m: 'shade,letter:+-' };
const plan = boardPlan(rules)!;
const sample = ringSample(sheet, plan);
const number = { position: 'center', layer: 'answer', size: 'large', color: '#000000' } as const;
const session = () => createProgramSession({ ...base, constraints: rules, board: boardPlan(rules, sample) }, 'Renamed', true);

it('uses both predicates and both outputs, with no title or input-order dependency', () => {
  expect(boardPlan([...rules].reverse())).toEqual(plan);
  expect(plan).toMatchObject({ ring: 'printed-runs', outlines: true, outsideSymbol: 'pole-counts' });
  for (const name of ['tapa:out', 'tapa:region'])
    expect(clueMeaning(name, plan)).toMatchObject({ type: 'placement', operator: 'dominoes-poles' });
  for (const c of rules.filter(c => c.type !== 'rule' || c.rule.operator))
    expect(boardPlan(rules.filter(rule => rule !== c))).toBeUndefined();
  expect(boardPlan([...rules, { type: 'rule', rule: { type: 'ringRuns' } }])).toBeUndefined();
  expect(sample.cells[7]).toBe('seq:1,1');
  expect(sample.cells[3]).toBe('seq:0');
  expect(sample.cells[15]).toBeNull();
  expect(ringProblem(rules, ringSample({ ...sheet, items: items.toReversed() }, plan))).toEqual(sheet);
});

it('rejects overlapping, disconnected or numbered plates and inconsistent signed counts', () => {
  for (const invalid of [group([0, 4]), group([0, 0]), group([2, 3]), group([0, 2]), group([0, 1], '2'),
    group([0, 1, 2]), group([16]), group([-1]), group([0], '1..1'), group([0], '?'), group([0], '4·4'),
    { ...group([0]), v: 1 }, { ...group([0]), other: true }, { ...top, c: [1, 0] }, { ...top, v: 0 },
    { ...right, t: '+0' }, { ...top, c: [0, 4] }, { ...right, c: [4, 0] }])
    expect(() => ringSample({ ...sheet, items: [invalid, ...items.slice(1)] }, plan), JSON.stringify(invalid)).toThrow();
  expect(() => ringSample({ ...sheet, items: [...items, top] }, plan)).toThrow();
  expect(() => ringSample({ ...sheet, clues: [[3, [0]]] }, plan)).toThrow();
  expect(() => ringProblem(rules, { ...sample, outlines: [[0, 1, 2]] })).toThrow();
  expect(() => ringProblem(rules, { ...sample, outlines: [[3, 7]] })).toThrow();
});

it('normalizes signed input, checks the side and allows a full eight-cell run', () => {
  expect(readOutsideSymbol('pole-counts', '＋３', 5, 'left')).toBe('+3');
  expect(readOutsideSymbol('pole-counts', '-0', 4, 'bottom')).toBe('−0');
  for (const raw of ['+3', '−0', '0', '+00', '+1.0', '+', '++1'])
    expect(readOutsideSymbol('pole-counts', raw, 4, 'top')).toBeNull();
  expect(readRingInput('１·１', 'printed-runs')).toEqual([1, 1]);
  expect(readRingInput('8', 'printed-runs')).toEqual([8]);
  expect(readRingInput('?', 'printed-runs')).toBeNull();
});

it('removes a plate and both poles in one undo step and protects isolated cells', () => {
  const { store } = session();
  const state = store.getState();
  const ids = lattice({ ...state, referenceMode: 'topology' })!.rows.flat();
  const send = () => programRequest(rules, store.getState(), 'check');
  const add = (slot: number, value: string) => state.addNumber({ ...number, cellId: ids[slot], value });
  const plate = Object.values(state.puzzle.problem.cages).find(c => c.cells.includes(ids[0]))!;
  state.setActiveLayer('answer');
  for (const i of [3, 7, 12, 15]) {
    expect(inDomain(inputDomain(store.getState(), 'answer', ids[i])!, '+')).toBe(false);
    for (const v of ['+', '−', '0', '?']) expect(add(i, v)).toBe('');
  }
  for (const raw of ['-', 'A', '1', '++']) expect(add(0, raw)).toBe('');
  expect(add(0, '+')).toBeTruthy();
  expect(add(1, '−')).toBeTruthy();
  const before = send();
  expect(before.state.value!.slice(0, 4)).toEqual([1, 2, null, 0]);
  expect(before.state.shade!.slice(0, 4)).toEqual([0, 0, null, 0]);
  state.setActiveLayer('problem');
  expect(state.setRingClue(ids[0], '2')).toBe(false);
  state.removeCage(plate.id);
  const after = send();
  expect(after.state.value!.slice(0, 2)).toEqual([0, 0]);
  expect(Object.keys(store.getState().puzzle.answer.numbers)).toHaveLength(0);
  const draw = (slots: number[]) => state.addCage({ cells: slots.map(s => ids[s]), layer: 'problem', style: 'solid', color: '#000000' });
  for (const invalid of [[0], [0, 0], [0, 1, 2], [0, 3], [0, 4], [12, 13]]) expect(draw(invalid)).toBe('');
  state.undo();
  expect(send()).toEqual(before);
  state.redo();
  expect(send()).toEqual(after);
  expect(draw([1, 0])).toBeTruthy();
  expect(send().puzzle).toEqual(before.puzzle);
});

it('keeps an unnumbered singleton white, without emitting a black mark or a pole there', () => {
  const { store } = session();
  const state = store.getState(), view = solverBoard(state);
  const { result } = prepareRuleBoard(rules, view.grid, view.problem);
  const value = [1, 2, 1, 0, 0, 0, 2, 0, 1, 2, 1, 2, 0, 1, 2, 0];
  const shade = value.map((_, i) => Number(i === 4 || i === 5));
  const answer = view.result(result({ status: 'unique', facts: { shade, value } })).answer!;
  expect(Object.values(answer.numbers)).toHaveLength(12);
  expect(programRequest(rules, { ...state, puzzle: { ...state.puzzle, answer } }, 'judge').state).toEqual({ shade, value });
  expect(() => result({ status: 'unique', facts: { shade, value: value.with(1, 1) } })).toThrow();
  expect(() => result({ status: 'unique', facts: { shade: shade.with(1, 1), value: value.with(1, 0) } })).toThrow();
  const some = value.map((n, i) => i < 2 ? null : n);
  const partial = result({ status: 'multiple', facts: { shade, value: some } }).partialAnswer!;
  expect(Object.values(partial.numbers).filter(n => n.value === '?')).toHaveLength(2);
  expect(() => result({ status: 'multiple', facts: { shade: shade.with(1, 1), value: some } })).toThrow();
  for (const bad of [3, -1, null, '1'])
    expect(() => result({ status: 'unique', facts: { shade, value: [bad, ...value.slice(1)] } })).toThrow();
  expect(() => result({ status: 'unique', facts: { shade: shade.with(15, 1), value } })).toThrow();
  expect(() => result({ status: 'unique', facts: { shade, value: value.with(15, 1) } })).toThrow();
});

it('looks up a pole by the current cell, rejecting stale or repeated keys and ignoring vertices', () => {
  const { store } = session();
  const state = store.getState();
  const b = lattice({ ...state, referenceMode: 'topology' })!;
  const a = b.cell(0, 1)!.id, z = b.cell(3, 2)!.id, shared = state.topology!.vertices.values().next().value!.id;
  const file = state.exportPuzzle();
  const rename = (s: string, from: string, to: string) => s.replaceAll(JSON.stringify(from), JSON.stringify(to));
  const read = (raw: string, cellId: string) => {
    expect(store.getState().importPuzzle(raw)).toBe(true);
    const answer = createEmptyElements();
    answer.numbers.one = { ...number, cellId, value: '+', id: 'one' };
    const board = { ...store.getState(), puzzle: { problem: store.getState().puzzle.problem, answer } };
    const ask = () => programRequest(rules, board, 'judge').state;
    const sent = ask();
    answer.numbers.two = { ...number, cellId, value: '−', id: 'two' };
    expect(ask).toThrow();
    return sent.value!.indexOf(1);
  };
  expect(read(rename(file, a, shared), shared)).toEqual(read(file, a));
  const moved = rename(rename(file, a, 'replacement'), z, shared);
  expect(read(moved, shared)).toBe(14);
  expect(() => read(moved, a)).toThrow();
  expect(() => read(moved, 'cell_0_1')).toThrow();
});

it('keeps only marks on intact pairs when cropping or clearing a problem', () => {
  const { store } = session();
  const current = store.getState;
  const state = current();
  const ids = lattice({ ...state, referenceMode: 'topology' })!.rows.flat();
  state.setActiveLayer('answer');
  for (const i of [0, 1, 10, 11]) expect(state.addNumber({ ...number, cellId: ids[i], value: i % 2 ? '−' : '+' })).toBeTruthy();
  state.setActiveLayer('problem');
  const original = current().puzzle;
  const target = { gridType: 'square' as const, rows: 4, cols: 3 };
  state.setPreviewGrid(target);
  const preview = current().previewState!.puzzle;
  expect(current().puzzle).toBe(original);
  state.setPreviewGrid(null);
  state.resizeGrid(target);
  expect(current().puzzle).toEqual(preview);
  const remaining = Object.values(preview.answer.numbers).map(n => n.cellId);
  expect(remaining.sort()).toEqual(ids.slice(0, 2).sort());
  const after = programRequest(rules, current(), 'judge');
  expect(after.state.value![8]).toBe(0);
  expect(after.state.value!.slice(0, 2)).toEqual([1, 2]);
  state.undo();
  expect(current().puzzle).toEqual(original);
  state.clearLayer('problem');
  expect(Object.keys(current().puzzle.answer.numbers)).toHaveLength(0);
  expect(programRequest(rules, current(), 'check').state.value!.every(n => n === 0)).toBe(true);
  state.undo();
  expect(current().puzzle).toEqual(original);
  state.redo();
  expect(Object.keys(current().puzzle.answer.numbers)).toHaveLength(0);
});

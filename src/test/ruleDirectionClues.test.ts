import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { lattice } from '../constraints/helpers/lattice';
import { readRingInput } from '../constraints/helpers/runValues';
import { createEmptyElements } from '../store/slices/elements/state';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { nativeShape } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { ringValues } from '../rule-kit/ringPlan';
import { exampleFile, ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [other] = readRuleRuntime(checker, puzzleKitHost).programs;
const constraints: Constraint[] = [
  { type: 'rule', rule: { type: 'readClue', operator: 'visible-wall' } },
  { type: 'tool', tool: 'tapa:label' }, { type: 'tool', tool: 'ring-runs' },
  { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
];
const plan = boardPlan(constraints)!;
const label = (t: string) => ({ k: 'label', v: 0, c: [], t });
const item = label('2行3列　↓2 ←1');
const sheet = { topo: 'square', size: 5, w: 5, h: 5, m: 'shade', clues: [[0, [0]], [7, [2, 1]]], items: [item], params: [] };
const example = { ...other, constraints, board: boardPlan(constraints, ringSample(sheet, plan)),
  collection: { no: 9, category: 'test', author: 'A' } };

it('requires the reading, number tool, label tool and white clues together', () => {
  expect(boardPlan([...constraints].reverse())).toMatchObject({
    ring: 'visible-wall', bounds: { squareSides: [5, 6, 7] }, numberClues: 'white',
  });
  expect(nativeShape(constraints)?.tools).toEqual(new Set(['ring-runs']));
  expect(plan.count).toBeUndefined();
  const description = { id: other.doc.id, constraints, key: 'renamed', modes: 'shade', paintClues: false,
    composite: false, shapes: [[6, 6, 6], [5, 5, 5], [7, 7, 7]] };
  expect(exampleFile(example, description)).toBe('/rule-tapa/data/renamed.json');
  expect(() => exampleFile(example, { ...description, paintClues: true })).toThrow();
  expect(() => exampleFile(example, { ...description, shapes: [] })).toThrow();
  for (const index of [0, 1, 2, 3]) expect(nativeShape(constraints.filter((_, i) => i !== index))).toBeNull();
  for (const rule of [
    { type: 'readClue', operator: 'visible-wall' }, { type: 'placement', operator: 'wall-endpoints' },
    { type: 'ringRuns' }, { type: 'annotation', operator: 'single-cycle' },
  ]) expect(boardPlan([...constraints, { type: 'rule', rule }])).toBeUndefined();
});

it('normalizes typed arrows but only accepts exact, unambiguous pairs in files', () => {
  const mode = 'visible-wall';
  for (const [typed, canonical] of [
    ['０', '0'], ['8', '8'], ['↑１、↓２', '↑1 ↓2'], [' ←2→2 ', '←2 →2'],
    ['↓1,→1 ←2', '↓1 →1 ←2'], ['↑1 →1 ↓1 ←1', '↑1 →1 ↓1 ←1'],
  ]) {
    expect(readRingInput(typed, mode)).toEqual([canonical]);
    expect(ringValues('text:' + canonical, mode)).toEqual([canonical]);
    if (typed !== canonical) expect(ringValues('text:' + typed, mode)).toBeUndefined();
    expect(ringValues('seq:' + canonical, mode)).toBeUndefined();
  }
  for (const bad of ['', '↑2', '↓2 →0', '1,2', '←1 2', '→1 →2', '1↑ 2→', '9', '↑1,,→1',
    '↑2 ↓5', '↑1 ↓2 →2 ←1', '←11 ↑2', '←? ↑2', '↓1 →1 ↑1 ←1 ↑1'])
    expect(readRingInput(bad, mode)).toBeNull();
});

it('round trips row-major problem slots and swaps a direction without changing the numbers', () => {
  const store = createProgramSession(example, 'Other name', true).store;
  const read = () => ringProblem(constraints, programRequest(constraints, store.getState(), 'judge').puzzle);
  expect(read()).toEqual(sheet);
  const state = store.getState();
  const cell = lattice({ ...state, referenceMode: 'topology' })!.cell(1, 2)!;
  expect(state.setRingClue(cell.id, '↓2 ↓1')).toBe(false);
  expect(state.setRingClue(cell.id, '←２↓１')).toBe(true);
  expect(read()).toEqual({ ...sheet, items: [label('2行3列　←2 ↓1')] });
  expect(state.setRingClue(cell.id, '0')).toBe(true);
  expect(read()).toMatchObject({ items: [], clues: [[0, [0]], [7, [0]]] });
  state.undo();
  state.undo();
  expect(read()).toEqual(sheet);
  const n = Object.values(state.puzzle.problem.numbers).find(n => n.cellId === cell.id)!;
  state.updateNumber(n.id, '↓2←1');
  expect(store.getState().puzzle.problem.numbers[n.id].value).toBe('↓2 ←1');
});

it('drops only older legends for deleted clues and checks multiplicity, format and destination', () => {
  const extra = label('4行3列　↑1 ←1');
  const old = ringSample({ ...sheet, items: [extra, item] }, plan);
  expect(ringProblem(constraints, old)).toEqual(sheet);
  expect(ringSample({ ...sheet, clues: [[0, [0]], [7, [1, 2]]] }, plan)).toEqual(old);
  for (const change of [
    { size: 4, h: 4, w: 4 }, { size: 5, h: 5, w: 6 }, { clues: [[7, [1, 1]]] },
    { clues: [[7, [1]]] }, { clues: [[7, [2, 1]], [7, [2, 1]]] }, { clues: [[25, [1]]] },
    { clues: [[7, [2, 1]], [8, [1, 1]]] }, { clues: [[7, [2, 1]], [8, [-1]]] },
    { items: [] }, { items: [item, item] }, { items: [item, extra, extra] },
    ...['1行1列　↑2 ←1', '1行6列　↓2 ←1', '0行3列　↓2 ←1', '2行3列 ↓2 ←1', '2行2列　↑1 ↑1',
      '2行4列　↑1', '2行2列　0', '2行3列　↓２ ←1', '地雷 2 個'].map(t => ({ items: [item, label(t)] })),
    ...[{ v: 1 }, { c: [7] }, { k: 'ctext' }, { text: 'extra' }].map(edit => ({ items: [{ ...item, ...edit }] })),
  ]) expect(() => ringSample({ ...sheet, ...change }, plan)).toThrow();
});

it.each([false, true])('resolves only current cells when a clue, cell and vertex share a key (side=%s)', side => {
  const rules: Constraint[] = side ? [
    { type: 'rule', rule: { type: 'placement', operator: 'directional-runs' } },
    { type: 'tool', tool: 'tapa:ctext' }, { type: 'tool', tool: 'ring-runs' },
    { type: 'rule', rule: { type: 'whiteClues' } }, { type: 'rule', rule: { type: 'ringRuns' } },
    { type: 'rule', rule: { type: 'tapaBoard', grid: 'square', style: 'radar' } },
    { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  ] : constraints;
  const boardPlanForSix = boardPlan(rules, { h: 6, w: 6, cells: Array(36).fill(null) });
  const store = createProgramSession({ ...other, constraints: rules, board: boardPlanForSix }, 'Unrelated name', true).store;
  const state = store.getState();
  const board = lattice({ ...state, referenceMode: 'topology' })!;
  const a = board.cell(1, 2)!.id, b = board.cell(3, 3)!.id;
  const vertex = state.topology!.vertices.values().next().value!.id;
  const original = state.exportPuzzle();
  const replace = (file: string, from: string, to: string) => file.replaceAll(JSON.stringify(from), JSON.stringify(to));
  const text = side ? '2↓ 1' : '↓2 ←1';
  function read(file: string, cellId: string, value = text) {
    expect(store.getState().importPuzzle(file)).toBe(true);
    const problem = createEmptyElements();
    problem.numbers[cellId] = { id: cellId, cellId, layer: 'problem', position: 'center', value, size: 'medium', color: '#000000' };
    const view = { ...store.getState(), puzzle: { problem, answer: createEmptyElements() } };
    return ringProblem(rules, programRequest(rules, view, 'judge').puzzle);
  }
  expect(read(original, a).items).toEqual([side ? { k: 'ctext', c: [8], v: 0, t: text } : item]);
  expect(read(replace(original, a, vertex), vertex)).toEqual(read(original, a));
  const moved = replace(replace(original, a, 'unrelated'), b, vertex);
  expect(read(moved, vertex)).toMatchObject(side ?
    { clues: [], items: [{ k: 'ctext', c: [21], v: 0, t: text }] } :
    { clues: [[21, [2, 1]]], items: [label('4行4列　↓2 ←1')] });
  expect(() => read(moved, a)).toThrow();
  expect(() => read(moved, vertex, text.replace('2', '２'))).toThrow();
});

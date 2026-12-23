import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { readQuadrantText } from '../constraints/helpers/quadrantHints';
import { writeQuadrantSample } from '../rule-kit/quadrantHints';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { exampleFile, ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;

const constraints: Constraint[] = [
  { type: 'tool', tool: 'ring-runs' }, { type: 'tool', tool: 'tapa:ctext' }, { type: 'tool', tool: 'tapa:region' },
  { type: 'rule', rule: { type: 'readClue', operator: 'quadrant-hints' } },
  { type: 'rule', rule: { type: 'placement', operator: 'quadrant-regions' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square', style: 'letters' } },
  { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } }, { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
];
const cells = Array<string | null>(36).fill(null);
cells[7] = 'text:−0';
cells[10] = 'text:2,3';
cells[25] = 'text:0';
cells[28] = 'text:OPA';
const datum = {
  topo: 'square', h: 6, w: 6, size: 6, m: 'shade', params: [],
  ...writeQuadrantSample(6, 6, cells),
};
const plan = boardPlan(constraints)!;
const sample = ringSample(datum, plan);
const program = { ...base, constraints, board: boardPlan(constraints, sample),
  collection: { no: 1, category: 'arbitrary', author: 'A' } };
function open() {
  const { store } = createProgramSession(program, 'No name required', true);
  const request = () => programRequest(program, store.getState(), 'check');
  return { store, state: store.getState(), request, file: () => ringProblem(constraints, request().puzzle) };
}

it('derives the four inputs and partition from constraints without using a puzzle name', () => {
  expect(plan).toMatchObject({ ring: 'quadrant-hints', partition: { down: 2, across: 2 } });
  expect(boardPlan(constraints.toReversed())).toEqual(plan);
  for (const [i, omitted] of constraints.entries()) {
    const reduced = boardPlan(constraints.filter((_, j) => i !== j));
    if (omitted.type === 'rule' && ['connected', 'noSquare'].includes(omitted.rule.type))
      expect(reduced).toEqual(plan);
    else expect(reduced, JSON.stringify(omitted)).toBeUndefined();
  }
  expect(boardPlan([...constraints, constraints[0]])).toBeUndefined();
  expect(boardPlan(constraints.with(1, { type: 'tool', tool: 'tapa:grey' }))).toBeUndefined();
  expect(boardPlan(constraints.with(3, { type: 'rule', rule: { type: 'annotation', operator: 'quadrant-hints' } }))).toBeUndefined();
  const desc = { id: program.doc.id, key: 'arbitrary', constraints, modes: 'shade', composite: false,
    shapes: [[6, 6, 6]], paintClues: false };
  expect(exampleFile(program, desc)).toBe('/rule-tapa/data/arbitrary.json');
  expect(() => exampleFile(program, { ...desc, paintClues: true })).toThrow();
});

it('keeps the original positions after changing cell keys and reordering the entries', () => {
  const { state, file } = open();
  state.setActiveLayer('problem');
  const encoded = Object.values(state.puzzle.problem.numbers).reduce((raw, n, i) =>
    raw.replaceAll(JSON.stringify(n.cellId), JSON.stringify('opaque-' + (94 - i * 7))), state.exportPuzzle());
  expect(state.importPuzzle(encoded)).toBe(true);
  expect(file()).toEqual(datum);
  const reordered = { ...datum, clues: datum.clues.toReversed(),
    items: datum.items.toReversed().map(it => ({ ...it, c: it.c.toReversed() })) };
  expect(ringSample(reordered, plan)).toEqual(sample);
  expect(sample.cells).toEqual(cells);
  expect(datum.items.map(it => it.t)).toEqual(['Math', 'Knapp', 'Pata', 'LOGIC', '−0', 'OPA']);
});

it('accepts only the selected region’s notation and restores the exact previous clue', () => {
  const { state, file } = open();
  state.setActiveLayer('problem');
  const values = Object.values(state.puzzle.problem.numbers);
  for (const [text, accepted, result, wrong] of [
    ['−0', 'x３', '×3', '4'], ['2,3', '１ ９', '1,9', '0'],
    ['0', '１、３', '1,3', '9'], ['OPA', 'Ｐa', 'PA', '+4'],
  ]) {
    const { cellId, id } = values.find(v => v.value === text)!;
    expect(state.setRingClue(cellId, wrong)).toBe(false);
    state.updateNumber(id, wrong);
    expect(file()).toEqual(datum);
    expect(state.setRingClue(cellId, accepted)).toBe(true);
    expect(ringSample(file(), plan).cells).toContain('text:' + result);
    state.undo();
    expect(file()).toEqual(datum);
    state.redo();
    expect(ringSample(file(), plan).cells).toContain('text:' + result);
    state.undo();
  }
});

it('rejects crossed input types, corrupt region boundaries and duplicated marks', () => {
  for (const text of ['', '1,0', 'AA1', 'T', 'PPOAC', '1,,2', '÷1/2', '+0', '??'])
    expect(readQuadrantText(text), text).toBeNull();
  const { items, clues } = datum;
  for (const patch of [
    { items: items.slice(1) }, { pc: 1 }, { cs: 'other' }, { params: [1] },
    { items: items.with(0, items[1]) }, { items: items.with(0, { ...items[0], t: 'Other' }) },
    { items: items.with(2, { ...items[2], c: items[2].c.with(1, 21) }) },
    { items: [...items, items[4]] }, { items: [...items, { ...items[4], c: [5] }] },
    { items: [...items, { ...items[4], c: [36] }] }, { items: [...items, { ...items[5], c: [0] }] },
    { clues: [...clues, clues[0]] }, { clues: [[11, [0]]] }, { clues: [[19, [4, 3]]] },
    { clues: [[0, [1]]] }, { clues: [[28, [1]]] }, { clues: [[22, []]] },
    { clues: [[10, ['1']]] }, { clues: [[10, [11]]] }, { clues: [[3.1, [1]]] },
  ]) expect(() => ringSample({ ...datum, ...patch }, plan)).toThrow();
  for (const [i, wrong] of [[7, 'text:O'], [10, 'text:0'], [25, 'text:9'], [28, 'text:−0']] as const)
    expect(boardPlan(constraints, { ...sample, cells: cells.with(i, wrong) })?.sample).toBeUndefined();
});

it('refuses a saved clue belonging to a different quadrant before calling the solver', () => {
  const { state } = open();
  const copy = structuredClone(state.puzzle);
  const values = Object.values(copy.problem.numbers);
  values.find(n => n.value === 'OPA')!.value = '+2';
  expect(() => programRequest(program, { ...state, puzzle: copy }, 'check')).toThrow(/quadrant/);
});

it('re-evaluates the quadrant when a key moves, even if a vertex has the same key', () => {
  const { state, file } = open();
  const values = Object.values(state.puzzle.problem.numbers);
  const math = values.find(n => n.value === '−0')!.cellId;
  const letters = values.find(n => n.value === 'OPA')!.cellId;
  const shared = state.topology!.vertices.keys().next().value!;
  const data = state.exportPuzzle()
    .replaceAll(JSON.stringify(math), JSON.stringify(shared))
    .replaceAll(JSON.stringify(letters), JSON.stringify(math));
  expect(state.importPuzzle(data)).toBe(true);
  state.setActiveLayer('problem');
  expect(state.setRingClue(letters, 'PC')).toBe(false);
  expect(state.setRingClue(math, '+3')).toBe(false);
  expect(state.setRingClue(shared, 'PC')).toBe(false);
  expect(file()).toEqual(datum);
  expect(state.setRingClue(math, 'PC')).toBe(true);
  expect(state.setRingClue(shared, '+3')).toBe(true);
  expect(ringSample(file(), plan).cells).toEqual(cells.with(7, 'text:+3').with(28, 'text:PC'));
  state.undo();
  state.undo();
  expect(file()).toEqual(datum);
});

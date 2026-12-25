import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { readSegmentGroup, segmentDigits } from '../constraints/helpers/segmentClues';
import { segmentProblem } from '../rule-kit/segmentClues';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { exampleFile, ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;

const constraints: Constraint[] = [
  { type: 'tool', tool: 'ring-runs' }, { type: 'tool', tool: 'tapa:panel' }, { type: 'tool', tool: 'param:segments' },
  { type: 'rule', rule: { type: 'readClue', operator: 'missing-segments' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square', style: 'digital' } },
  { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } }, { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
];
const datum = {
  topo: 'square', h: 5, w: 5, size: 5, m: 'shade',
  ...segmentProblem([[0, [2, 2]], [3, [6]], [8, [2, 2]]], ['6', '2', '7']),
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

it('derives the key and editor from constraints without using a puzzle name', () => {
  expect(plan).toMatchObject({ ring: 'missing-segments', list: 'segmentMasks' });
  expect(boardPlan(constraints.toReversed())).toEqual(plan);
  for (const [i, omitted] of constraints.entries()) {
    const reduced = boardPlan(constraints.filter((_, j) => i !== j));
    if (omitted.type === 'rule' && ['connected', 'noSquare'].includes(omitted.rule.type))
      expect(reduced).toEqual(plan);
    else expect(reduced, JSON.stringify(omitted)).toBeUndefined();
  }
  expect(boardPlan([...constraints, constraints[0]])).toBeUndefined();
  expect(boardPlan(constraints.with(1, { type: 'tool', tool: 'tapa:grey' }))).toBeUndefined();
  expect(boardPlan(constraints.with(3, { type: 'rule', rule: { type: 'annotation', operator: 'missing-segments' } }))).toBeUndefined();
  const desc = { id: program.doc.id, key: 'arbitrary', constraints, modes: 'shade', composite: false,
    shapes: [[5, 5, 5], [6, 6, 6], [8, 8, 8]], paintClues: false };
  expect(exampleFile(program, desc)).toBe('/rule-tapa/data/arbitrary.json');
  expect(() => exampleFile(program, { ...desc, paintClues: true })).toThrow();
});

it('retains the source key, including unused patterns, but edits each digit separately', () => {
  const { state, file } = open();
  state.setActiveLayer('problem');
  expect(sample.cells[0]).toBe('seq:2,2');
  expect(file()).toEqual(datum);
  const number = Object.values(state.puzzle.problem.numbers).find(n => n.value === '2,2')!;
  expect(state.setRingClue(number.cellId, '2,66')).toBe(true);
  const changed = ringSample(file(), plan);
  expect(changed.list).toEqual(['6', '2', '7', '66']);
  expect(changed.cells.filter(v => v === 'seq:2,2')).toHaveLength(1);
  expect(changed.cells.filter(v => v === 'seq:2,66')).toHaveLength(1);
  state.undo();
  expect(file()).toEqual(datum);
  state.redo();
  expect(ringSample(file(), plan)).toEqual(changed);
});

it('preserves actual positions when the board keys and printed lookup order change', () => {
  const { state, file } = open();
  state.setActiveLayer('problem');
  const encoded = Object.values(state.puzzle.problem.numbers).reduce((raw, n, i) =>
    raw.replaceAll(JSON.stringify(n.cellId), JSON.stringify('opaque-' + (71 - i * 7))), state.exportPuzzle());
  expect(state.importPuzzle(encoded)).toBe(true);
  expect(file()).toEqual(datum);
  const reordered = segmentProblem([[0, [2, 2]], [3, [6]], [8, [2, 2]]], ['7', '6', '2']);
  expect(reordered.clues).toEqual([[0, [3, 3]], [3, [2]], [8, [3, 3]]]);
  expect(ringSample({ ...datum, ...reordered }, plan).cells).toEqual(sample.cells);
});

it('accepts all seven-bit masks, including a completely missing digit, but rejects invalid references', () => {
  expect(segmentDigits).toEqual([63, 6, 91, 79, 102, 109, 125, 7, 127]);
  for (let i = 0; i <= 127; i++) expect(readSegmentGroup(String(i))).toEqual([i]);
  expect(readSegmentGroup('1,1,0,127')).toEqual([1, 1, 0, 127]);
  for (const s of ['1,,2', '1,2,3,4,5', '', '01', '7.1', '-1', '128', '0x02', '?']) expect(readSegmentGroup(s)).toBeNull();
  const [legend, digits] = datum.items;
  for (const extra of [
    { params: [] }, { params: ['6', 2, 7] }, { params: [6, 2, 128] }, { cs: undefined }, { items: [] },
    { items: [legend, { ...digits, v: 1 }] }, { items: [legend, legend] }, { items: [digits, legend] },
    { items: [{ ...legend, t: legend.t.replace('残った線', '不明') }, digits] }, { items: [{ ...legend, c: [0] }, digits] },
    { clues: [[0, [0]]] }, { clues: [[0, [4]]] }, { clues: [[0, [2, 2, 1, 3, 1]]] }, { clues: [[1, [1]], [1, [2]]] },
  ]) expect(() => ringSample({ ...datum, ...extra }, plan)).toThrow();
  expect(boardPlan(constraints, { ...sample, list: ['128'] })?.sample).toBeUndefined();
});

it('counts only active patterns and refuses an unrepresentable edit without adding history', () => {
  const groups = Array.from({ length: 32 }, (_, group) =>
    Array.from({ length: 4 }, (_, digit) => 4 * group + digit));
  const cells = [...groups.map(group => 'seq:' + group.join(',')), ...Array(32).fill(null)];
  const full = { h: 8, w: 8, cells, list: ['0'] };
  const initial = { ...full, cells: cells.with(31, 'seq:124,125,126,0') };
  const source = { ...program, board: boardPlan(constraints, initial) };
  const { store } = createProgramSession(source, 'Limit', true);
  const state = store.getState();
  state.setActiveLayer('problem');
  const last = Object.values(state.puzzle.problem.numbers).find(n => n.value === '124,125,126,0')!;
  const read = () => programRequest(source, store.getState(), 'check').puzzle;
  expect(ringProblem(constraints, read()).params).toHaveLength(127);
  expect(state.setRingClue(last.cellId, '124,125,126,127')).toBe(false);
  expect(read().cells).toEqual(initial.cells);
  expect(boardPlan(constraints, full)?.sample).toBeUndefined();
  // A replacement can free the last occurrence of a pattern.
  expect(state.setRingClue(last.cellId, '125,126,127')).toBe(true);
  expect(ringProblem(constraints, read()).params).toHaveLength(127);
  state.undo();
  expect(read().cells).toEqual(initial.cells);
  const corrupted = JSON.parse(state.exportPuzzle());
  corrupted.state.problem.numbers[last.id].value = '124,125,126,127';
  expect(state.importPuzzle(JSON.stringify(corrupted))).toBe(true);
  expect(read).toThrow();
});

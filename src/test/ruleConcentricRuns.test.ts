import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { concentricClue, readRingInput, validStoredRing } from '../constraints/helpers/runValues';
import { lattice } from '../constraints/helpers/lattice';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { solverBoard } from '../rule-kit/solverBoard';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import { clueMeaning } from '../rule-kit/answerControls';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const constraints: Constraint[] = [
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'ring-runs' }, { type: 'tool', tool: 'tapa:panel' },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'rule', rule: { type: 'ringRuns' } }, { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'placement', operator: 'second-ring' } },
];
const panel = { title: '外周16マスのヒント', h: 6, w: 6, clues: [[2, 1, [1, 1, 4]], [4, 0, [3]], [5, 3, [7]]] };
const frame = (data: unknown) => ({ k: 'panel', c: [], v: 0, t: JSON.stringify(data) });
const sheet = { topo: 'square', size: 6, h: 6, w: 6, m: 'shade', params: [], items: [frame(panel)],
  clues: [[9, [4]], [13, [4]], [33, [1, 1]]] };
const plan = boardPlan(constraints)!;
const sample = ringSample(sheet, plan);
const program = { ...base, constraints, board: boardPlan(constraints, sample),
  collection: { no: 1, category: 'test', author: 'A' } };

it('selects the diagram and both inputs from constraints in any order', () => {
  expect(boardPlan([...constraints].reverse())).toEqual(plan);
  expect(plan.ring).toBe('concentric-runs');
  expect(plan.bounds.squareSides).toEqual([6, 8, 10]);
  expect(clueMeaning('ring-runs', plan)?.type).toBe('ringRuns');
  expect(clueMeaning('tapa:panel', plan)?.operator).toBe('second-ring');
  for (const part of constraints) expect(boardPlan(constraints.filter(c => c !== part))).toBeUndefined();
  expect(boardPlan([...constraints, constraints.at(-1)!])).toBeUndefined();
  expect(boardPlan([...constraints.slice(0, -1), { type: 'rule',
    rule: { type: 'placement', operator: 'second-ring', extra: 0 } }])).toBeUndefined();
});

it('keeps each group distinct, including repeated lengths, unknowns, zero and absent clues', () => {
  expect(readRingInput('１、２ / １１', 'concentric-runs')).toEqual(['1,2/11']);
  expect(concentricClue('1 / 1·1')?.outer).toEqual([1, 1]);
  expect(concentricClue('/0')).toEqual({ inner: [], outer: [0], text: '/0' });
  expect(concentricClue('0/')).toEqual({ inner: [0], outer: [], text: '0/' });
  for (const valid of ['8/16', '1,1,1,1/1,1,1,1,1,1,1,1', '?/?,12', '/0', '0/', '1,1/13'])
    expect(validStoredRing(valid, 'concentric-runs')).toBe(true);
  for (const invalid of ['', '/', '1', '1//2', '0,1/2', '9/1', '2/17', '/13,2', '1,1,1,2/1', '/+',
    '2/3,,4', '/01', '2/,3', '2/3,']) expect(concentricClue(invalid)).toBeNull();
  expect(validStoredRing('1/3 4', 'concentric-runs')).toBe(false);
  expect(readRingInput('12', 'runs')).toEqual([1, 2]);
});

it('pairs a shuffled outer list by its coordinates and never fills an absent inner clue with zero', () => {
  const reversed = { ...panel, clues: [...panel.clues].reverse() };
  expect(ringSample({ ...sheet, items: [frame(reversed)] }, plan)).toEqual(sample);
  expect(sample.cells[9]).toBe('text:4/');
  expect(sample.cells[13]).toBe('text:4/1,1,4');
  expect(sample.cells[24]).toBe('text:/3');
  const { store } = createProgramSession(program, 'Example', true);
  const state = store.getState();
  const file = () => ringProblem(constraints, programRequest(program, store.getState(), 'judge').puzzle);
  expect(file()).toEqual(sheet);
  const board = lattice({ ...state, referenceMode: 'topology' })!;
  const target = board.cell(4, 0)!.id;
  expect(state.addSurface({ cellId: target, layer: 'answer', color: '#000000' })).toBe('');
  expect(state.setRingClue(target, '0/3')).toBe(true);
  expect(file().clues).toContainEqual([24, [0]]);
  expect(file().items).toEqual(sheet.items);
  state.undo();
  expect(file()).toEqual(sheet);
  expect(state.setRingClue(target, '')).toBe(true);
  expect(file().items).toEqual([frame({ ...panel, clues: panel.clues.filter(([r]) => r !== 4) })]);
  state.undo();
  expect(file()).toEqual(sheet);
  const view = solverBoard(store.getState());
  const { result } = prepareRuleBoard(constraints, view.grid, view.problem);
  for (const i of [9, 13, 24]) expect(() => result({
    status: 'unique', facts: { shade: Array(36).fill(0).with(i, 1) },
  })).toThrow('Shaded white clue');
});

it('rejects conflicting, truncated and off-board entries in either list', () => {
  const [item] = sheet.items;
  for (const items of [[], [null], [item, item], [{ ...item, v: 1 }], [{ ...item, c: [0] }],
    [{ ...item, t: 'x' }], [frame({ ...panel, w: 5 })], [frame({ ...panel, marks: [] })],
    [frame({ ...panel, title: '' })]]) expect(() => ringSample({ ...sheet, items }, plan)).toThrow();
  for (const bad of [panel.clues[0], [6, 1, [3]], [0, -1, [0]], [2, 6, [3]], [0, 1], [0, 1, []],
    [0, 1, [17]], [0, 1, [0, 1]], [0, 1, ['4']], [0, 1, [-2]]])
    expect(() => ringSample({ ...sheet, items: [frame({ ...panel, clues: [...panel.clues, bad] })] }, plan)).toThrow();
  for (const bad of [sheet.clues[0], [36, [2]], [-1, [0]], [0, [9]], [0, []], [0, [2, '3']], [0, [0, 1]]])
    expect(() => ringSample({ ...sheet, clues: [...sheet.clues, bad] }, plan)).toThrow();
});

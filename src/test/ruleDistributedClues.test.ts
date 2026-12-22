import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { copySheets, emptySheets, validDestinations } from '../constraints/helpers/clueSheets';
import { lattice } from '../constraints/helpers/lattice';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { collectionExchange, exampleFile, ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;

const mode = 'distribute-hints';
const constraints: Constraint[] = [
  { type: 'tool', tool: 'tapa:grey' }, { type: 'tool', tool: 'tapa:panel' },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'cells', geometry: 'split-four' } },
  { type: 'rule', rule: { type: 'placement', operator: mode } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
];
const pos = [0, 4, 8, 12].flatMap(left =>
  [0, 1, 2].flatMap(y => [0, 1, 2].map(x => [y, left + x])));
const panel = { k: 'panel', v: 0, c: [], t: JSON.stringify({
  title: '配るヒント', h: 3, w: 3, clues: [[0, 0, [1]], [0, 1, [1, 1]], [1, 0, [5]], [1, 1, [3]]],
  grey: [], black: [], marks: [],
}) };
const grey = (...c: number[]) => ({ k: 'grey', c, v: 0 });
const strip = {
  topo: 'cells', h: 3, size: 3, w: 15, pos, m: 'shade', clues: [], params: [],
  items: [panel, grey(0), grey(10), grey(21), grey(31)],
};
const plan = boardPlan(constraints)!;
const sample = ringSample(strip, plan);
const program = { ...base, constraints, board: boardPlan(constraints, sample),
  collection: { no: 1, category: 'arbitrary', author: 'A' } };
function open() {
  const { store } = createProgramSession(program, 'No name required', true);
  const request = () => programRequest(program, store.getState(), 'check');
  return { store, state: store.getState(), request, file: () => ringProblem(constraints, request().puzzle) };
}

it('pairs the diagram with the destination tool only for an exact four-board distribution', () => {
  expect(plan.sheets).toBe(mode);
  expect(plan.partition).toEqual({ down: 2, across: 2 });
  expect(boardPlan(constraints.toReversed())).toEqual(plan);
  for (const i of constraints.keys())
    expect(boardPlan(constraints.filter((_, j) => i !== j))).toBeUndefined();
  expect(boardPlan([...constraints, constraints[0]])).toBeUndefined();
  expect(boardPlan(constraints.with(0, { type: 'tool', tool: 'ring-runs' }))).toBeUndefined();
  expect(boardPlan(constraints.with(2, { type: 'rule', rule: { type: 'tapaBoard', grid: 'cells', geometry: 'chain-grids' } }))).toBeUndefined();
  const wrong: Constraint[] = constraints.slice(1);
  wrong[1] = { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } };
  wrong.push({ type: 'rule', rule: { type: 'connected', color: 'black' } });
  expect(boardPlan(wrong)).toBeUndefined();
  const desc = { id: program.doc.id, key: 'arbitrary', constraints, modes: 'shade', composite: false,
    shapes: [[4, 4, 19], [3, 3, 15]], paintClues: true };
  expect(exampleFile(program, desc)).toBe('/rule-tapa/data/arbitrary.json');
});

it('maps the provider strip to four panels, preserving multi-digit hints, anchors and partial answers', () => {
  expect([sample.h, sample.w]).toEqual([6, 6]);
  expect(sample.cells).toEqual(Array(36).fill(null));
  expect(sample.sheets).toEqual([{ clues: [[0, 0, '1'], [0, 1, '11'], [1, 0, '5'], [1, 1, '3']] }]);
  expect(sample.background?.flatMap((v, i) => v ? [i] : [])).toEqual([0, 4, 24, 28]);
  expect(ringProblem(constraints, sample)).toEqual(strip);
  expect(open().file()).toEqual(strip);
  expect(ringSample({ ...strip, items: [grey(31, 21, 10, 0), panel] }, plan)).toEqual(sample);
  const shade = Array<number | null>(36).fill(null);
  shade[4] = 0;
  shade[23] = 1;
  const { payload, receive } = collectionExchange({ constraints, puzzle: sample, state: { shade } });
  const expected = Array<number | null>(36).fill(null);
  expected[10] = 0;
  expected[29] = 1;
  expect(payload.state).toEqual({ shade: expected });
  expect(receive({ facts: payload.state })).toEqual({ facts: { shade } });
});

it('rejects repeated or missing sources and unrecognized puzzle data before solving', () => {
  for (const change of [
    { items: [panel, grey(0), grey(9)] }, { items: [grey(1)] }, { items: [panel, panel] },
    { items: [panel, grey(2)] }, { items: [panel, grey(4, 4)] }, { items: [panel, grey(-1)] },
    { items: [panel, grey(36)] }, { items: [panel, grey(4.5)] }, { items: [panel, { ...grey(0), k: 'region' }] },
    { clues: [[1, [1]]] }, { items: [{ ...panel, t: '{}' }] }, { pos: pos.with(4, pos[0]) },
    { w: 12 }, { h: 6 }, { params: [1] },
  ]) expect(() => ringSample({ ...strip, ...change }, plan)).toThrow();
  for (const bad of [
    { ...sample, cells: sample.cells.with(0, 'seq:1') },
    { ...sample, background: sample.background!.with(2, true) },
    { ...sample, background: sample.background!.with(3, true) },
    { ...sample, sheets: [] }, { ...sample, sheets: emptySheets(mode) },
  ]) expect(() => ringProblem(constraints, bad)).toThrow();
  expect(validDestinations(6, emptySheets(mode), Array(36).fill(false))).toBe(true);
});

it('edits the source without painting numbers on the grid and keeps the old answer invalid while a clue is missing', () => {
  const { state, request, file } = open();
  state.setActiveLayer('problem');
  const empty = emptySheets(mode);
  expect(state.setRuleSheets(empty)).toBe(true);
  expect(request).toThrow();
  state.undo();
  expect(file()).toEqual(strip);
  const next = copySheets(sample.sheets!);
  next[0].clues.push([2, 1, '0']);
  expect(state.setRuleSheets(next)).toBe(true);
  expect(request().puzzle.sheets).toEqual(next);
  state.resizeGrid({ rows: 8, cols: 8 });
  expect(request().puzzle.background?.flatMap((v, i) => v ? [i] : [])).toEqual([0, 5, 40, 45]);
  state.resizeGrid({ rows: 6, cols: 6 });
  expect(request().puzzle.background).toEqual(sample.background);
  expect(request().puzzle.sheets).toEqual(next);
  state.undo();
  state.undo();
  state.undo();
  expect(file()).toEqual(strip);
});

it('resolves a destination from the current lattice after its ID changes and refuses stale IDs', () => {
  const { state, file, request } = open();
  const key = lattice({ ...state, referenceMode: 'topology' })!.cell(0, 4)!.id;
  expect(state.importPuzzle(state.exportPuzzle().replaceAll(JSON.stringify(key), '"opaque-44"'))).toBe(true);
  expect(file()).toEqual(strip);
  state.setActiveLayer('answer');
  const fill = (cellId: string) => state.addSurface({ layer: 'answer', cellId, color: '#000000' });
  expect(fill(key)).toBe('');
  expect(fill('opaque-44')).toBe('');
  const before = request();
  expect(fill('c_0_4')).toBe('');
  expect(request()).toEqual(before);
});

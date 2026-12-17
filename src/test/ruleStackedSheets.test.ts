import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { copySheets, emptySheets, validSheets } from '../constraints/helpers/clueSheets';
import { lattice } from '../constraints/helpers/lattice';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { collectionExchange, exampleFile, ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;

const mode = 'overlay-perforations';
const constraints: Constraint[] = [
  { type: 'tool', tool: 'tapa:label' }, { type: 'tool', tool: 'tapa:panel' },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'cells', geometry: 'sheets' } },
  { type: 'rule', rule: { type: 'placement', operator: mode } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
];
const axis = [0, 1, 2, 3];
const pos = [0, 5, 10, 15].flatMap(left => axis.flatMap(y => axis.map(x => [y, left + x])));
const fixed = (t: string) => ({ k: 'label', c: [], v: 0, t });
const panel = (title: string, fields = {}) => ({ k: 'panel', c: [], v: 0, t: JSON.stringify({
  title, h: 4, w: 4, clues: [[0, 1, [1, 1]], [1, 0, [0]]], grey: [[2, 1], [0, 0]], black: [], marks: [], ...fields,
}) });
const first = fixed('上から2枚目はC。');
const sheets = ['A', 'B', 'C', 'D'].map(title => panel(title));
const strip = {
  topo: 'cells', h: 4, size: 4, w: 19, pos, m: 'shade', clues: [], params: [],
  items: [first, ...sheets],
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

it('selects the sheet stack from geometry, positions, panels and the placement rule together', () => {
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
    shapes: [[4, 4, 19], [5, 5, 23]], paintClues: true };
  expect(exampleFile(program, desc)).toBe('/rule-tapa/data/arbitrary.json');
});

it('isolates diagram coordinates, optional positions and four successive views', () => {
  expect([sample.h, sample.w]).toEqual([8, 8]);
  expect(sample.cells).toEqual(Array(64).fill(null));
  expect(sample.background).toBeUndefined();
  expect(sample.sheets?.[2]).toEqual({ clues: [[0, 1, '11'], [1, 0, '0']], holes: [[2, 1], [0, 0]], rank: 2 });
  expect(ringProblem(constraints, sample)).toEqual(strip);
  expect(open().file()).toEqual(strip);
  expect(ringSample({ ...strip, items: [...sheets, first] }, plan)).toEqual(sample);
  for (const [i, title] of ['A', 'B', 'C', 'D'].entries()) for (const rank of [1, 2, 3, 4]) {
    const value = { ...strip, items: [fixed('上から' + rank + '枚目は' + title + '。'), ...sheets] };
    const input = ringSample(value, plan);
    expect(input.sheets?.[i].rank).toBe(rank);
    expect(ringProblem(constraints, input)).toEqual(value);
  }
  const shade = Array<number | null>(64).fill(null);
  shade[5] = 0;
  shade[36] = 1;
  shade[50] = 0;
  const { payload, receive } = collectionExchange({ constraints, puzzle: sample, state: { shade } });
  const expected = Array<number | null>(64).fill(null);
  expected[17] = 0;
  expected[48] = 1;
  expected[42] = 0;
  expect(payload.state).toEqual({ shade: expected });
  expect(receive({ facts: payload.state })).toEqual({ facts: { shade } });
});

it('rejects repeated ranks, overlapping digits and non-local holes', () => {
  for (const hint of [first, fixed('上から1枚目はC。'), fixed('上から2枚目はB。'), fixed('上から5枚目はA。'),
    fixed('上から3枚目はE。'), fixed('上から1枚目はA'), { ...fixed('上から1枚目はA。'), c: [3] },
    { ...first, k: 'grey' }, { ...first, v: 1 }, { ...first, extra: true }])
    expect(() => ringSample({ ...strip, items: [hint, ...strip.items] }, plan)).toThrow();
  for (const fields of [{ grey: [[0, 1]] }, { grey: [[0, 0], [0, 0]] }, { grey: [[4, 3]] },
    { grey: [[2, 0.5]] }, { grey: [[1]] }, { title: 'B' }, { black: [[3, 2]] }, { marks: [[0, 0, '★']] }])
    expect(() => ringSample({ ...strip, items: sheets.with(0, panel('A', fields)) }, plan)).toThrow();
  for (const change of [{ items: sheets.slice(1) }, { clues: [[0, [1]]] }, { pos: pos.with(4, pos[0]) }, { w: 4 }])
    expect(() => ringSample({ ...strip, ...change }, plan)).toThrow();
  const next = copySheets(sample.sheets!);
  next[0].holes!.splice(0, 1);
  expect(sample.sheets?.[0].holes).toHaveLength(2);
  for (const rank of [0, 1.5, 2, 5]) {
    next[0].rank = rank;
    expect(validSheets(mode, next, 8)).toBe(false);
    expect(() => ringProblem(constraints, { ...sample, sheets: next })).toThrow();
  }
  expect(validSheets(mode, emptySheets(mode), 8)).toBe(true);
  expect(validSheets(mode, emptySheets('assemble-tiles', 4), 8)).toBe(false);
});

it('edits the paper separately, preserves saved positions and refuses to crop a hole', () => {
  const { state, store, request, file } = open();
  state.setActiveLayer('problem');
  const next = copySheets(sample.sheets!);
  delete next[2].rank;
  next[0].rank = 4;
  next[1].holes = [];
  expect(state.setRuleSheets(next)).toBe(true);
  expect(request().puzzle.sheets).toEqual(next);
  const saved = state.exportPuzzle();
  state.undo();
  expect(file()).toEqual(strip);
  expect(state.importPuzzle(saved)).toBe(true);
  expect(request().puzzle.sheets).toEqual(next);
  state.setActiveLayer('problem');
  state.resizeGrid({ rows: 10, cols: 10 });
  expect(store.getState().grid.rows).toBe(10);
  const large = copySheets(next);
  large[3].holes!.push([4, 4]);
  expect(state.setRuleSheets(large)).toBe(true);
  state.resizeGrid({ rows: 8, cols: 8 });
  expect(store.getState().grid.rows).toBe(10);
  expect(request().puzzle.sheets).toEqual(large);
  state.undo();
  expect(request().puzzle.sheets).toEqual(next);
});

it('uses the live reference for a view and never treats a hole as a locked answer', () => {
  const { state, request, file } = open();
  const origin = lattice({ ...state, referenceMode: 'topology' })!.cell(0, 0)!.id;
  expect(state.importPuzzle(state.exportPuzzle().replaceAll(JSON.stringify(origin), '"opaque"'))).toBe(true);
  state.setActiveLayer('answer');
  const first = request();
  const fill = (cellId: string) => state.addSurface({ layer: 'answer', color: '#000000', cellId });
  expect(fill(origin)).toBe('');
  expect(request()).toEqual(first);
  expect(fill('opaque')).toBeTruthy();
  expect(request()).not.toEqual(first);
  expect(file()).toEqual(strip);
});

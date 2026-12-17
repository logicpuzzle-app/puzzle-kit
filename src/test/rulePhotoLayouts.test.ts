import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { copySheets, emptySheets, validSheets, type SheetMode } from '../constraints/helpers/clueSheets';
import { lattice } from '../constraints/helpers/lattice';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { exampleFile, ringProblem, ringSample } from '../rule-kit/ringProblem';
import { writeSheets } from '../rule-kit/sheetPanels';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;

function constraintsFor(operator: SheetMode): Constraint[] {
  return [
    { type: 'tool', tool: 'tapa:panel' },
    { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
    { type: 'rule', rule: { type: 'placement', operator } },
    { type: 'rule', rule: { type: 'connected', color: 'black' } },
    { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
    { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  ];
}

const mode = 'restore-photo';
const panel = { title: '写真1', h: 3, w: 3, clues: [[0, 0, [1, 1]], [2, 2, [0]]], grey: [[0, 0], [2, 2]] };
const data = (patch = {}, side = 4) => ({
  topo: 'square', size: side, h: side, w: side, m: 'shade', params: [], clues: [],
  items: [1, 2, 3, 4].map(i => ({ k: 'panel', c: [], v: 0, t: JSON.stringify({
    ...panel, title: '写真' + i, ...(i === 1 && patch),
  }) })),
});

function open() {
  const constraints = constraintsFor(mode);
  const plan = boardPlan(constraints)!;
  const sample = ringSample(data(), plan);
  const program = { ...base, constraints, board: boardPlan(constraints, sample),
    collection: { no: 1, category: 'test', author: 'A' } };
  const { store } = createProgramSession(program, 'Unnamed', true);
  const request = () => programRequest(program, store.getState(), 'check');
  const file = () => ringProblem(constraints, request().puzzle);
  return { plan, program, constraints, sample, request, file, store, state: store.getState() };
}


it('preserves the photo clues including zero and repeated digits without consulting the puzzle name', () => {
  const { program, plan, constraints, sample, file } = open();
  expect(plan.sheets).toBe(mode);
  expect(boardPlan(constraints.toReversed())).toEqual(plan);
  for (const i of constraints.keys())
    expect(boardPlan(constraints.filter((_, j) => i !== j))).toBeUndefined();
  expect(boardPlan(constraints.with(0, { type: 'tool', tool: 'ring-runs' }))).toBeUndefined();
  expect(boardPlan([...constraints, constraints[2]])).toBeUndefined();
  expect(sample.sheets).toEqual(Array(4).fill({ clues: [[0, 0, '11'], [2, 2, '0']] }));
  expect(file()).toEqual(data());
  const desc = { id: program.doc.id, key: 'arbitrary', constraints, modes: 'shade', composite: false,
    shapes: [[6, 6, 6], [4, 4, 4], [5, 5, 5]], paintClues: true };
  expect(exampleFile(program, desc)).toBe('/rule-tapa/data/arbitrary.json');
});

it('requires exactly the grey cells with a clue in the photo, in any order', () => {
  const { plan, sample } = open();
  expect(ringSample(data({ grey: panel.grey.toReversed() }), plan)).toEqual(sample);
  for (const patch of [
    { grey: undefined }, { grey: null }, { grey: [] }, { grey: [[0, 0], [0, 0]] },
    { grey: [[0, 1], [2, 2]] }, { grey: [[0, 0], [2, 2, 3]] },
    { grey: [[0, 0], [1, 5]] }, { grey: [[0, 0], [2, '2']] },
    { grey: [[0, 0], [2.5, 0.5]] }, { marks: [] }, { black: [] }, { title: '写真4' },
    { clues: [[0, 0, [5, 5]], [2, 2, [0]]] },
  ]) expect(() => ringSample(data(patch), plan)).toThrow();
  expect(() => ringSample({ ...data(), items: data().items.slice(0, 3) }, plan)).toThrow();
  expect(() => ringSample(data({}, 6), plan)).toThrow();
  expect(ringSample(data({}, 5), plan).sheets).toEqual(sample.sheets);
});

it('keeps one centre row and column of overlap on odd boards and two on even boards', () => {
  const { state, request, store, file } = open();
  state.resizeGrid({ rows: 5, cols: 5 });
  expect(file()).toEqual(data({}, 5));
  const sheets = copySheets(request().puzzle.sheets!);
  sheets[3].clues.push([3, 2, '3']);
  expect(state.setRuleSheets(sheets)).toBe(false);
  state.resizeGrid({ rows: 6, cols: 6 });
  expect(state.setRuleSheets(sheets)).toBe(true);
  const saved = state.exportPuzzle();
  const photos = writeSheets(mode, 6, request().puzzle.sheets).map(item => JSON.parse(item.t));
  expect(photos.map(p => p.h)).toEqual([4, 4, 4, 4]);
  expect(photos[3].grey).toEqual([[0, 0], [2, 2], [3, 2]]);
  state.resizeGrid({ rows: 5, cols: 5 });
  expect(store.getState().grid.rows).toBe(6);
  state.undo();
  state.resizeGrid({ rows: 4, cols: 4 });
  expect(file()).toEqual(data());
  state.redo();
  expect(file()).toEqual(data());
  expect(state.importPuzzle(saved)).toBe(true);
  expect(request().puzzle.sheets).toEqual(sheets);
  state.newPuzzle({ rows: 4, cols: 4 });
  expect(request().puzzle.sheets).toEqual(emptySheets(mode));
  expect(validSheets(mode, [{ ...sheets[0], corner: 'nw' }, ...sheets.slice(1)], 6)).toBe(false);
});

it('allows black cells at the same local coordinates as a photo clue after renaming the cell', () => {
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
  expect(file()).toEqual(data());
});

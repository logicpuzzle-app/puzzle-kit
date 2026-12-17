import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { copySheets, emptySheets, resizedMask, validSheets, type SheetMode } from '../constraints/helpers/clueSheets';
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

const mode = 'translate-pieces';
const pieces = [
  { h: 2, w: 3, clues: [[0, 1, [5]]], grey: [[1, 0], [1, 2]] },
  { h: 4, w: 2, clues: [[1, 0, [3]]], grey: [[0, 1], [2, 1], [3, 1]] },
  { h: 3, w: 2, clues: [[2, 1, [1]]], grey: [[0, 0], [1, 0]] },
  { h: 2, w: 2, clues: [[0, 0, [3]]], grey: [[1, 1]] },
];

const data = (patch = {}) => ({
  topo: 'square', size: 4, h: 4, w: 4, m: 'shade', params: [], clues: [],
  items: pieces.map((p, i) => ({ k: 'panel', c: [], v: 0, t: JSON.stringify({
    title: ['A', 'B', 'C', 'D'][i], ...p, black: [], marks: [], ...(i === 0 && patch),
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


it('reads the shape independently of names, constraint order and the answer board', () => {
  const { program, plan, constraints, sample, file } = open();
  expect(plan.sheets).toBe(mode);
  expect(boardPlan(constraints.toReversed())).toEqual(plan);
  for (const i of constraints.keys())
    expect(boardPlan(constraints.filter((_, j) => i !== j))).toBeUndefined();
  expect(boardPlan(constraints.with(0, { type: 'tool', tool: 'ring-runs' }))).toBeUndefined();
  expect(boardPlan([...constraints, constraints[2]])).toBeUndefined();
  expect(sample.sheets?.[0]).toEqual({
    clues: [[0, 1, '5']], mask: [[true, true, true], [false, true, false]],
  });
  expect(file()).toEqual(data());
  const desc = { id: program.doc.id, key: 'arbitrary', constraints, modes: 'shade', composite: false,
    shapes: [[6, 6, 6], [4, 4, 4]], paintClues: true };
  expect(exampleFile(program, desc)).toBe('/rule-tapa/data/arbitrary.json');
});

it('rejects masked clues, duplicate or missing exclusions and invalid frames', () => {
  const { plan, sample } = open();
  expect(ringSample(data({ grey: pieces[0].grey.toReversed() }), plan)).toEqual(sample);
  for (const patch of [
    { h: 0 }, { h: -1 }, { w: 5 }, { w: 1.5 }, { h: '2' },
    { grey: undefined }, { grey: null }, { grey: [[0, 1]] },
    { grey: [[1, 0], [1, 0]] }, { grey: [[1, 2, 0]] }, { grey: [[0, 3]] },
    { grey: [[1.5, 0]] }, { grey: [[1, '0']] }, { black: [[0, 1]] },
    { marks: [[0, 0, '★']] }, { clues: [[3, 0, [2]]] }, { title: 'B' },
    { h: 1, w: 1, clues: [], grey: [[0, 0]] },
  ]) expect(() => ringSample(data(patch), plan)).toThrow();
});

it('resizes a frame without discarding a clue and copies masks before editing', () => {
  const { state, request, store, file } = open();
  const sheets = copySheets(request().puzzle.sheets!);
  const piece = sheets[0];
  expect(resizedMask(piece, 2, 1, 4)).toBeUndefined();
  expect(resizedMask(piece, 1, 2, 4)).toEqual([[true, true]]);
  expect(resizedMask(piece, 4, 5, 4)).toBeUndefined();
  piece.mask = resizedMask(piece, 3, 4, 4)!;
  piece.mask[0][3] = false;
  expect(file()).toEqual(data());
  expect(state.setRuleSheets(sheets)).toBe(true);
  piece.mask[2][3] = false;
  const after = request().puzzle.sheets!;
  expect(after[0].mask?.[2][3]).toBe(true);
  const [wire] = writeSheets(mode, 4, after);
  expect(JSON.parse(wire.t)).toEqual({
    title: 'A', h: 3, w: 4, clues: [[0, 1, [5]]], grey: [[0, 3], [1, 0], [1, 2]], black: [], marks: [],
  });
  const saved = state.exportPuzzle();
  state.undo();
  expect(file()).toEqual(data());
  state.redo();
  expect(request().puzzle.sheets).toEqual(after);
  state.newPuzzle({ rows: 6, cols: 6 });
  expect(store.getState().grid.rows).toBe(6);
  expect(request().puzzle.sheets).toEqual(emptySheets(mode, 6));
  expect(state.importPuzzle(saved)).toBe(true);
  expect(request().puzzle.sheets).toEqual(after);
});

it('checks the mask as well as its size when importing or editing', () => {
  const { state, file, request } = open();
  const original = request().puzzle.sheets!;
  for (const mask of [undefined, [], [[true], []], [[false, false]], [[1, 1]], [['0', true]],
    [[true, false]], [[true, true, true, true, true]]]) {
    const invalid = [{ ...original[0], mask }, ...original.slice(1)];
    expect(validSheets(mode, invalid, 4)).toBe(false);
    expect(state.setRuleSheets(invalid as typeof original)).toBe(false);
  }
  expect(validSheets('overlay-three', original, 4)).toBe(false);
  expect(validSheets('restore-photo', original, 4)).toBe(false);
  expect(file()).toEqual(data());
});

it('allows black cells in the same relative position as a piece clue after renaming the cell', () => {
  const { state, request, file } = open();
  const origin = lattice({ ...state, referenceMode: 'topology' })!.cell(0, 1)!.id;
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

import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { copySheets, emptySheets, validSheets, validSheetDigitGroup, type SheetMode } from '../constraints/helpers/clueSheets';
import { lattice } from '../constraints/helpers/lattice';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { exampleFile, ringProblem, ringSample } from '../rule-kit/ringProblem';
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

const mode = 'shift-hints';
const panel = { title: '移動前の数字', h: 6, w: 6, clues: [[0, 0, [5, 5]], [2, 2, [2, 2, 2, 2]]] };
const data = (patch = {}) => ({
  topo: 'square', size: 6, h: 6, w: 6, m: 'shade', params: [], clues: [],
  items: [{ k: 'panel', c: [], v: 0, t: JSON.stringify({ ...panel, ...patch }) }],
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


it('keeps repeated starting distances and requires the complete combination', () => {
  const { program, plan, constraints, sample, file } = open();
  expect(plan.sheets).toBe(mode);
  expect(boardPlan(constraints.toReversed())).toEqual(plan);
  for (const i of constraints.keys())
    expect(boardPlan(constraints.filter((_, j) => i !== j))).toBeUndefined();
  expect(boardPlan(constraints.with(0, { type: 'tool', tool: 'ring-runs' }))).toBeUndefined();
  expect(boardPlan([...constraints, constraints[2]])).toBeUndefined();
  expect(sample.sheets).toEqual([{ clues: [[0, 0, '55'], [2, 2, '2222']] }]);
  expect(file()).toEqual(data());
  const desc = { id: program.doc.id, key: 'arbitrary', constraints, modes: 'shade', composite: false,
    shapes: [[10, 10, 10], [6, 6, 6], [8, 8, 8]], paintClues: true };
  expect(exampleFile(program, desc)).toBe('/rule-tapa/data/arbitrary.json');
});

it('checks each digit against the distance to the sides before moving', () => {
  expect(validSheetDigitGroup('2222', mode, 6, 2, 2)).toBe(true);
  expect(validSheetDigitGroup('2222', 'overlay-three', 6, 2, 2)).toBe(false);
  expect(validSheetDigitGroup('8', mode, 10, 1, 4)).toBe(true);
  expect(validSheetDigitGroup('8', mode, 10, 2, 4)).toBe(false);
  expect(validSheetDigitGroup('4', mode, 6, 2, 1)).toBe(true);
  for (const digits of ['0', '9', '11?', '11111', '4', '-1', ''])
    expect(validSheetDigitGroup(digits, mode, 6, 2, 2)).toBe(false);
  const { plan } = open();
  for (const patch of [{ h: 4 }, { grey: [] }, { marks: [] }, { other: [] }, { title: 'A' },
    { clues: [[1, 1, [5]]] }, { clues: [[1, 1, [0]]] }, { clues: [[0, 0, [1]], [0, 0, [1]]] },
    { clues: [[1, 6, [1]]] }, { clues: [[1, 1, [1.5]]] }, { clues: [[1, 1, ['1']]] }])
    expect(() => ringSample(data(patch), plan)).toThrow();
  expect(() => ringSample({ ...data(), items: [...data().items, ...data().items] }, plan)).toThrow();
});

it('preserves edits but prevents a resize that would remove every landing site', () => {
  const { state, request, file, store } = open();
  state.resizeGrid({ rows: 10, cols: 10 });
  const sheets = copySheets(request().puzzle.sheets!);
  sheets[0].clues.push([1, 4, '8']);
  expect(state.setRuleSheets(sheets)).toBe(true);
  expect(validSheets(mode, sheets, 8)).toBe(false);
  const saved = state.exportPuzzle();
  state.resizeGrid({ rows: 8, cols: 8 });
  expect(store.getState().grid.rows).toBe(10);
  state.undo();
  state.resizeGrid({ rows: 6, cols: 6 });
  expect(file()).toEqual(data());
  expect(state.importPuzzle(saved)).toBe(true);
  expect(request().puzzle.sheets).toEqual(sheets);
  state.newPuzzle({ rows: 6, cols: 6 });
  expect(request().puzzle.sheets).toEqual(emptySheets(mode));
});

it('allows black cells at a starting position after renaming the cell', () => {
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

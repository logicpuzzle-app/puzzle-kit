import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { copySheets, emptySheets, resizedSheets, validSheets, type SheetMode } from '../constraints/helpers/clueSheets';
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

const mode = 'assemble-tiles';
const tiles = [
  { black: [[0, 0], [0, 1], [1, 1]], clues: [] },
  { black: [], clues: [[0, 0, [0]], [1, 1, [0]]] },
  { black: [], clues: [[0, 0, [1]], [1, 1, [0]]] },
  { black: [[0, 1]], clues: [] },
];

const data = (patch = {}) => ({
  topo: 'square', size: 4, h: 4, w: 4, m: 'shade', params: [], clues: [],
  items: tiles.map((p, i) => ({ k: 'panel', c: [], v: 0, t: JSON.stringify({
    title: 'タイル ' + (i + 1), h: 2, w: 2, ...p, ...(i === 0 && patch),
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


it('reads tile colors and clues independently of names, constraint order and the answer board', () => {
  const { program, plan, constraints, sample, file } = open();
  expect(plan.sheets).toBe(mode);
  expect(boardPlan(constraints.toReversed())).toEqual(plan);
  for (const i of constraints.keys())
    expect(boardPlan(constraints.filter((_, j) => i !== j))).toBeUndefined();
  expect(boardPlan(constraints.with(0, { type: 'tool', tool: 'ring-runs' }))).toBeUndefined();
  expect(boardPlan([...constraints, constraints[2]])).toBeUndefined();
  expect(sample.sheets?.[0]).toEqual({
    clues: [], black: [[0, 0], [0, 1], [1, 1]],
  });
  expect(file()).toEqual(data());
  const desc = { id: program.doc.id, key: 'arbitrary', constraints, modes: 'shade', composite: false,
    shapes: [[6, 6, 6], [4, 4, 4], [8, 8, 8]], paintClues: true };
  expect(exampleFile(program, desc)).toBe('/rule-tapa/data/arbitrary.json');
});

it('requires square panels, a single color per cell and only the declared fields', () => {
  const { plan, sample, state, request, file } = open();
  for (const patch of [
    { w: 1 }, { h: 3 }, { h: '2' }, { black: undefined }, { black: null },
    { black: [[1, 1], [1, 1]] }, { black: [[0, 0, 0]] }, { black: [[1]] }, { black: [[2, 0]] },
    { black: [[0, -1]] }, { black: [[0, 0.5]] }, { black: [['1', 0]] }, { black: [[false, 0]] },
    { clues: [[1, 1, [2]]] }, { clues: [[1, 0, [0]], [1, 0, [1]]] },
    { marks: [] }, { grey: [] }, { title: 'タイル 2' }, { black: undefined, grey: [] },
  ]) expect(() => ringSample(data(patch), plan)).toThrow();
  for (const n of [3, 5]) {
    const bad = data();
    if (n < 4) bad.items.pop();
    else bad.items.push(bad.items[0]);
    expect(() => ringSample(bad, plan)).toThrow();
  }
  const sheets = copySheets(sample.sheets!);
  for (const other of ['restore-photo', 'translate-pieces', 'assemble-pieces', 'overlay-three'] as const) {
    expect(validSheets(other, sheets, 4)).toBe(false);
    expect(validSheets(mode, emptySheets(other, 4), 4)).toBe(false);
  }
  sheets[1].black!.push([0, 0]);
  expect(state.setRuleSheets(sheets)).toBe(false);
  expect(() => writeSheets(mode, 4, sheets)).toThrow();
  expect(request().puzzle.sheets).toEqual(sample.sheets);
  expect(file()).toEqual(data());
});

it('edits ink separately and never retains references from a write or a read', () => {
  const { state, sample, request, file } = open();
  const sheets = copySheets(sample.sheets!);
  sheets[0].black!.shift();
  sheets[0].clues.push([0, 0, '11']);
  expect(state.setRuleSheets(sheets)).toBe(true);
  const after = request().puzzle.sheets!;
  expect(after).toEqual(sheets);
  expect(file()).toEqual(data({ black: [[0, 1], [1, 1]], clues: [[0, 0, [1, 1]]] }));
  sheets[0].black![0][0] = 1;
  sheets[0].clues[0][2] = '0';
  after[0].black!.length = 0;
  expect(request().puzzle.sheets![0].black).toEqual([[0, 1], [1, 1]]);
  expect(request().puzzle.sheets![0].clues).toEqual([[0, 0, '11']]);
  state.undo();
  expect(file()).toEqual(data());
  state.redo();
  expect(request().puzzle.sheets![0].black).toHaveLength(2);
});

it('grows the stock with the board, keeps the first tiles and records a single resize', () => {
  const { state, sample, store, request, file } = open();
  const count = () => request().puzzle.sheets!.length;
  state.resizeGrid({ rows: 6, cols: 6 });
  expect(store.getState().grid.rows).toBe(6);
  expect(count()).toBe(9);
  expect(request().puzzle.sheets!.slice(0, 4)).toEqual(sample.sheets);
  expect(file()).toHaveProperty('items.length', 9);
  state.resizeGrid({ rows: 8, cols: 8 });
  expect(count()).toBe(16);
  state.undo();
  expect(count()).toBe(9);
  state.redo();
  expect(count()).toBe(16);
  state.resizeGrid({ rows: 4, cols: 4 });
  expect(file()).toEqual(data());
  state.newPuzzle({ rows: 8, cols: 8 });
  expect(request().puzzle.sheets).toEqual(emptySheets(mode, 8));
  expect(count()).toBe(16);
  expect(new Set(request().puzzle.sheets!.map(s => s.black)).size).toBe(16);
});

it('rejects shrinking across a non-empty tile without modifying the grid or history', () => {
  const { state, store, request } = open();
  const origin = request().puzzle;
  expect(resizedSheets(mode, origin.sheets, 6, 4)).toBeUndefined();
  expect(resizedSheets(mode, origin.sheets, 4, 5)).toBeUndefined();
  state.resizeGrid({ rows: 6, cols: 6 });
  const clean = request().puzzle;
  for (const tile of [{ black: [[1, 0]], clues: [] }, { black: [], clues: [[1, 0, '0']] }]) {
    const next = copySheets(clean.sheets!);
    next[8] = tile as typeof next[number];
    expect(state.setRuleSheets(next)).toBe(true);
    const before = request();
    state.resizeGrid({ rows: 4, cols: 4 });
    expect(store.getState().grid.rows).toBe(6);
    expect(request()).toEqual(before);
    state.undo();
    expect(request().puzzle).toEqual(clean);
  }
  state.undo();
  expect(request().puzzle).toEqual(origin);
});

it('allows black cells in the same relative position as a shaded tile cell after renaming the cell', () => {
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

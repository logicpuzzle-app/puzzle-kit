import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { copySheets, emptySheets, validSheets, type SheetMode } from '../constraints/helpers/clueSheets';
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

function puzzle(mode: SheetMode) {
  const pieces = mode === 'assemble-pieces', n = pieces ? 3 : 6;
  const items = ['A', 'B', 'C', 'D'].map((title, i) => ({
    k: 'panel', c: [], v: 0,
    t: JSON.stringify({ title, h: n, w: n, clues: [[1, 1, i === 0 ? [0] : [1, 1]]],
      grey: [], black: [], marks: pieces && i === 1 ? [[2, 2, '★']] : [] }),
  }));
  return { topo: 'square', size: 6, h: 6, w: 6, m: 'shade', params: [], items, clues: [] };
}

function open(mode: SheetMode) {
  const constraints = constraintsFor(mode);
  const plan = boardPlan(constraints)!;
  const sample = ringSample(puzzle(mode), plan);
  const program = { ...base, constraints, board: boardPlan(constraints, sample),
    collection: { no: 1, category: 'test', author: 'A' } };
  const { store } = createProgramSession(program, 'Unnamed', true);
  const request = () => programRequest(program, store.getState(), 'check');
  const file = () => ringProblem(constraints, request().puzzle);
  return { plan, program, constraints, sample, request, file, store, state: store.getState() };
}

for (const mode of ['overlay-three', 'assemble-pieces'] as const) {
  it('selects the complete set for ' + mode + ' independently of the name or predicate order', () => {
    const { program, constraints, plan, sample, file } = open(mode);
    expect(plan.sheets).toBe(mode);
    expect(boardPlan(constraints.toReversed())).toEqual(plan);
    for (const i of constraints.keys())
      expect(boardPlan(constraints.filter((_, j) => i !== j))).toBeUndefined();
    expect(boardPlan([...constraints, constraints[2]])).toBeUndefined();
    expect(boardPlan(constraints.with(0, { type: 'tool', tool: 'ring-runs' }))).toBeUndefined();
    const desc = { id: program.doc.id, key: 'arbitrary', constraints, modes: 'shade', composite: false,
      shapes: [[6, 6, 6], [4, 4, 4]], paintClues: true };
    expect(exampleFile(program, desc)).toBe('/rule-tapa/data/arbitrary.json');
    expect(sample.sheets?.map(s => s.clues[0][2])).toEqual(['0', '11', '11', '11']);
    expect(file()).toEqual(puzzle(mode));
  });

  it('rejects other layouts or malformed positions in ' + mode, () => {
    const { plan, constraints, sample } = open(mode), data = puzzle(mode);
    const a = data.items[0];
    const replace = (patch: object) => ({ ...data, items: data.items.with(0,
      { ...a, t: JSON.stringify({ ...JSON.parse(a.t), ...patch }) }) });
    for (const patch of [{ title: 'B' }, { h: 4 }, { grey: [0] }, { other: [] }, { marks: [[0, 0, '★']] },
      { marks: [[1, 1, '★']] }, { marks: [[0, 0, '?']] }, { clues: [[1, 1, [0]], [1, 1, [0]]] },
      { clues: [[-1, 0, [2]]] }, { clues: [[0, 6, [0]]] }, { clues: [[0, 0, [0, 1]]] },
      { clues: [[0, 0, [7, 1]]] }, { clues: [[0, 1, ['1']]] }, { clues: [[0, 1, []]] }])
      expect(() => ringSample(replace(patch), plan)).toThrow();
    for (const patch of [{ pc: 1 }, { clues: [[1, [2]]] }, { items: data.items.slice(1) },
      { items: [...data.items, a] }, { params: [1] }, { h: 5 }, { w: 4 }])
      expect(() => ringSample({ ...data, ...patch }, plan)).toThrow();
    expect(boardPlan(constraints, { ...sample, cells: sample.cells.with(0, '1') })?.sample).toBeUndefined();
    expect(boardPlan(constraints, { ...sample, sheets: undefined })?.sample).toBeUndefined();
  });

  it('keeps the edited sheets in the problem independently of history and caller-owned arrays for ' + mode, () => {
    const { state, request, file, store } = open(mode);
    const sheets = copySheets(request().puzzle.sheets!);
    sheets[2].clues.push([0, 0, '13']);
    expect(state.setRuleSheets(sheets)).toBe(true);
    const result = file();
    expect(result).not.toEqual(puzzle(mode));
    sheets[2].clues[1][2] = '15';
    expect(file()).toEqual(result);
    const saved = state.exportPuzzle();
    state.undo();
    expect(file()).toEqual(puzzle(mode));
    state.redo();
    expect(file()).toEqual(result);
    expect(state.importPuzzle(saved)).toBe(true);
    expect(file()).toEqual(result);
    state.setActiveLayer('answer');
    expect(state.setRuleSheets(emptySheets(mode))).toBe(false);
    state.setActiveLayer('problem');
    store.setState({ isSolverMode: true });
    expect(state.setRuleSheets(emptySheets(mode))).toBe(false);
    store.setState({ isSolverMode: false });
    expect(state.setRuleSheets(sheets.slice(1))).toBe(false);
    expect(file()).toEqual(result);
  });

  it('does not use diagram clues as board cell IDs or as locked cells for ' + mode, () => {
    const { state, request, file } = open(mode);
    const cell = lattice({ ...state, referenceMode: 'topology' })!.cell(1, 1)!.id;
    const id = 'completely-opaque';
    expect(state.importPuzzle(state.exportPuzzle().replaceAll(JSON.stringify(cell), JSON.stringify(id)))).toBe(true);
    state.setActiveLayer('answer');
    const before = request();
    expect(state.addSurface({ layer: 'answer', color: '#000000', cellId: cell })).toBe('');
    expect(request()).toEqual(before);
    expect(state.addSurface({ layer: 'answer', color: '#000000', cellId: id })).toBeTruthy();
    expect(request()).not.toEqual(before);
    expect(file()).toEqual(puzzle(mode));
  });

  it('prevents clipping or a collision with a moving corner on resize for ' + mode, () => {
    const { state, store, request } = open(mode);
    const sheets = copySheets(request().puzzle.sheets!);
    if (mode === 'overlay-three') sheets[3].clues.push([5, 5, '1']);
    expect(state.setRuleSheets(sheets)).toBe(true);
    state.resizeGrid({ rows: 4, cols: 4 });
    expect(store.getState().grid.rows).toBe(6);
    if (mode === 'overlay-three') sheets[3].clues.pop();
    else sheets[1].clues = [];
    expect(state.setRuleSheets(sheets)).toBe(true);
    state.resizeGrid({ rows: 4, cols: 4 });
    expect(store.getState().grid.rows).toBe(4);
    expect(request().puzzle.sheets).toEqual(sheets);
    state.newPuzzle({ rows: 6, cols: 6 });
    expect(request().puzzle.sheets).toEqual(emptySheets(mode));
    expect(validSheets(mode, request().puzzle.sheets, 6)).toBe(true);
  });
}

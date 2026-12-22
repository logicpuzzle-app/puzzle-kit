import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { readListInput, validList } from '../constraints/helpers/boardLists';
import { dotPattern, dotNames, dotBlock } from '../constraints/helpers/dotPatterns';
import { partitionStyle } from '../constraints/helpers/fixedPartition';
import { dotPanel, readDotPanel } from '../rule-kit/dotPanels';
import { lattice } from '../constraints/helpers/lattice';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { exampleFile, ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;

const constraints: Constraint[] = [
  { type: 'tool', tool: 'tapa:panel' }, { type: 'tool', tool: 'tapa:region' }, { type: 'tool', tool: 'ring-runs' },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'rule', rule: { type: 'placement', operator: 'raised-dots' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'rule', rule: { type: 'whiteClues' } }, { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
];
const names = ['C', 'D', 'L', 'M', 'O', 'R', 'W'];
const rooms = [[0, 1, 4, 5, 8, 9], [2, 3, 6, 7, 10, 11], [12, 13, 16, 17, 20, 21], [14, 15, 18, 19, 22, 23]];
const groups = rooms.map(c => ({ k: 'region', v: 0, c }));
const patterns = names.map(dotPanel);
const datum = {
  topo: 'square', h: 6, w: 4, size: 4, m: 'shade', params: [],
  clues: [[9, [2, 3]], [21, [1]], [22, [1]]], items: [...groups, ...patterns],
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

it('chooses the fixed block size and letter list by the complete set of constraints', () => {
  expect(plan.partition).toEqual({ blockRows: 3, blockCols: 2 });
  expect(plan.list).toBe('dotPatterns');
  expect(boardPlan(constraints.toReversed())).toEqual(plan);
  // Connectivity and the ban on solid squares affect the check, not how the clues are entered.
  for (const [i, omitted] of constraints.entries()) {
    const reduced = boardPlan(constraints.filter((_, j) => i !== j));
    if (omitted.type === 'rule' && ['connected', 'noSquare'].includes(omitted.rule.type))
      expect(reduced, JSON.stringify(omitted)).toEqual(plan);
    else expect(reduced, JSON.stringify(omitted)).toBeUndefined();
  }
  expect(boardPlan([...constraints, constraints[0]])).toBeUndefined();
  expect(boardPlan(constraints.with(1, { type: 'tool', tool: 'tapa:grey' }))).toBeUndefined();
  expect(boardPlan([...constraints, { type: 'rule', rule: { type: 'placement', operator: 'cover-pentominoes' } }])).toBeUndefined();
  const desc = { id: program.doc.id, key: 'arbitrary', constraints, modes: 'shade', composite: false,
    shapes: [[4, 6, 4], [6, 6, 6], [8, 9, 8]], paintClues: false };
  expect(exampleFile(program, desc)).toBe('/rule-tapa/data/arbitrary.json');
  expect(() => exampleFile(program, { ...desc, shapes: desc.shapes.with(0, [4, 4, 6]) })).toThrow('Incompatible rule collection');
});

it('uses all six positions without turning a character, including the fourth and sixth dots', () => {
  expect(dotPattern('W')?.black).toEqual([[1, 0], [0, 1], [1, 1], [2, 1]]);
  expect(dotNames).toHaveLength(26);
  expect(new Set(dotNames.map(n => dotPattern(n)?.points.join(''))).size).toBe(26);
  for (const name of dotNames) expect(readDotPanel(dotPanel(name))).toBe(name);
  expect(validList('dotPatterns', dotNames, 24)).toBe(true);
  expect(readListInput('dotPatterns', 'ａ，Ｚ、l', 24)).toEqual(['A', 'Z', 'L']);
  for (const value of ['A,a', 'AA', '', 'C,', 'R.', 'ß', '1', 'ς'])
    expect(readListInput('dotPatterns', value, 24)).toBeUndefined();
});

it('accepts unordered region members and dots while rejecting overlaps or inconsistent legends', () => {
  expect(sample.list).toEqual(names);
  expect(ringProblem(constraints, sample)).toEqual(datum);
  expect(open().file()).toEqual(datum);
  const reversed = groups.toReversed().map(g => ({ ...g, c: g.c.toReversed() }));
  expect(ringSample({ ...datum, items: [...patterns, ...reversed] }, plan)).toEqual(sample);
  const panel = (patch: object) => ({ ...patterns[0], t: JSON.stringify({ ...JSON.parse(patterns[0].t), ...patch }) });
  expect(readDotPanel(panel({ black: [[0, 1], [0, 0]] }))).toBe('C');
  for (const malformed of [{ title: 'D' }, { h: 2 }, { w: 3 }, { title: 'c' }, { clues: [[0, 1, [1]]] },
    { black: [[0, 0], [0, 0]] }, { black: [[0, 0], [-1, 3]] }, { black: [[2, 0], [2, 1]] }, { labels: [] }])
    expect(() => readDotPanel(panel(malformed))).toThrow();
  for (const change of [
    { size: 6 }, { h: 9, w: 4 }, { items: patterns }, { items: groups }, { items: [...datum.items, patterns[0]] },
    { items: [...groups, panel({ title: 'L' })] }, { items: [...groups, { ...patterns[0], c: [4] }] },
    { items: datum.items.with(0, { ...groups[0], c: rooms[0].with(1, 2) }) },
    { items: datum.items.with(0, { ...groups[0], c: rooms[0].with(1, 0) }) },
    { items: datum.items.with(0, { ...groups[0], c: rooms[0].with(1, 2) }).with(1, { ...groups[1], c: rooms[1].with(0, 1) }) },
  ]) expect(() => ringSample({ ...datum, ...change }, plan)).toThrow();
});

it('keeps the dimensions of blocks through resize, save, undo and reload', () => {
  expect(partitionStyle(dotBlock, 7, 4)).toBeUndefined();
  expect(partitionStyle(dotBlock, 6, 5)).toBeUndefined();
  expect(partitionStyle({ down: 2, across: 2 }, 8, 6)).toMatchObject({ blockRows: 4, blockCols: 3 });
  const { store, state, file, request } = open();
  state.setActiveLayer('problem');
  expect(state.setRuleList(['D', 'W', 'C'])).toBe(true);
  state.resizeGrid({ rows: 9, cols: 8 });
  expect(store.getState().grid).toMatchObject({ rows: 9, cols: 8, blockRows: 3, blockCols: 2 });
  expect(request().puzzle.list).toEqual(['D', 'W', 'C']);
  expect(file()).toMatchObject({ size: 8, h: 9, w: 8 });
  expect(file().items).toHaveLength(15);
  const saved = state.exportPuzzle();
  state.undo();
  state.undo();
  expect(file()).toEqual(datum);
  expect(state.importPuzzle(saved)).toBe(true);
  expect(request().puzzle.list).toEqual(['D', 'W', 'C']);
  expect(store.getState().grid).toMatchObject({ rows: 9, cols: 8, blockRows: 3, blockCols: 2 });
});

it('looks up the current cell before writing a hint in a fixed block', () => {
  const { state, request, file } = open();
  const origin = lattice({ ...state, referenceMode: 'topology' })!.cell(1, 1)!.id;
  expect(state.importPuzzle(state.exportPuzzle().replaceAll(JSON.stringify(origin), '"renamed-cell"'))).toBe(true);
  state.setActiveLayer('problem');
  const first = request();
  expect(state.setRingClue(origin, '3')).toBe(false);
  expect(request()).toEqual(first);
  expect(state.setRingClue('renamed-cell', '3')).toBe(true);
  expect(file().clues).toContainEqual([5, [3]]);
});

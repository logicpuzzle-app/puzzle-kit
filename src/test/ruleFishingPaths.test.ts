import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { resizeOutside } from '../constraints/helpers/resizeOutside';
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
  { type: 'action', action: 'cellLine' }, { type: 'output', layer: 'line' },
  { type: 'tool', tool: 'tapa:sym' }, { type: 'tool', tool: 'ring-runs' }, { type: 'tool', tool: 'tapa:out' },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'rule', rule: { type: 'whiteClues' } }, { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'annotation', operator: 'fishing-paths', optional: true } },
];
const fish = { k: 'sym', c: [11], v: 0, t: '🐟' };
const length = { k: 'out', c: [3, 0], v: 6 };
const sheet = { topo: 'square', m: 'shade,line', h: 3, w: 4, size: 3, params: [], clues: [[10, [3]]],
  items: [fish, length] };
const plan = boardPlan(constraints)!;
const sample = ringSample(sheet, plan);
const program = { ...base, constraints, board: boardPlan(constraints, sample),
  collection: { no: 1, category: 'test', author: 'A' } };
const open = () => createProgramSession(program, 'Sample', true).store;

it('requires both clue tools and an explicit optional line layer, in any order', () => {
  expect(boardPlan([...constraints].reverse())).toEqual(plan);
  expect(plan).toMatchObject({ answer: 'path', path: 'line', cellOrder: 'cell', optionalLines: true,
    runCount: 'path-length', numberClues: 'white', outside: true });
  for (const tool of ['tapa:out', 'tapa:sym']) expect(clueMeaning(tool, plan)).toMatchObject({
    type: 'annotation', operator: 'fishing-paths',
  });
  for (const part of constraints) expect(boardPlan(constraints.filter(c => c !== part))).toBeUndefined();
  for (const fields of [{}, { optional: false }, { optional: true, extra: 0 }]) {
    const rule = { type: 'annotation', operator: 'fishing-paths', ...fields };
    expect(boardPlan([...constraints.slice(0, -1), { type: 'rule', rule }])).toBeUndefined();
  }
  expect(boardPlan([...constraints, constraints.at(-1)!])).toBeUndefined();
  for (const operator of ['path-length', 'fishing-paths'])
    expect(boardPlan([...constraints.slice(0, -1), { type: 'rule', rule: { type: 'placement', operator } }])).toBeUndefined();
});

it('keeps targets, perimeter clues and number cells distinct on a rectangular board', () => {
  const s = open().getState();
  expect(ringProblem(constraints, programRequest(program, s, 'judge').puzzle)).toEqual(sheet);
  const board = lattice({ ...s, referenceMode: 'topology' })!;
  expect(Object.values(s.puzzle.problem.symbols)[0].cellId).toBe(board.cell(2, 3)!.id);
  expect(ringSample({ ...sheet, items: [length, fish] }, plan)).toEqual(sample);
  for (const bad of [{ ...length, v: 0 }, { ...length, v: 13 }, { ...length, c: [1, 3] },
    { ...length, c: [2, 4] }, { ...length, t: '6' }])
    expect(() => ringSample({ ...sheet, items: [fish, bad] }, plan)).toThrow();
  for (const bad of [{ ...fish, t: 'X' }, { ...fish, v: 1 }, { ...fish, c: [10] }, { ...fish, c: [12] }])
    expect(() => ringSample({ ...sheet, items: [bad, length] }, plan)).toThrow();
  for (const item of [fish, length, null])
    expect(() => ringSample({ ...sheet, items: [...sheet.items, item] }, plan)).toThrow();
  for (const v of [1, 12]) expect(ringSample({ ...sheet, items: [fish, { ...length, v }] }, plan).outside).toContain(v);
});

it('uses the area for editing, resize preview and undo even when only the other axis shrinks', () => {
  const store = open(), s = store.getState();
  const outside = () => programRequest(program, store.getState(), 'judge').puzzle.outside;
  for (const bad of ['0', '13', '3,2', '?']) expect(s.setOutsideClue('row', 0, bad, 'left')).toBe(false);
  expect(s.setOutsideClue('row', 0, '１２', 'left')).toBe(true);
  expect(outside()).toContain(12);
  const changed = store.getState();
  expect(resizeOutside(changed, changed.puzzle.problem, { ...changed.grid, rows: 2 }).removed).toBe(1);
  s.resizeGrid({ rows: 2 });
  expect(outside()).not.toContain(12);
  s.undo();
  expect(outside()).toContain(12);
  s.undo();
  expect(outside()).toEqual(sample.outside);
  expect(resizeOutside(s, s.puzzle.problem, { ...s.grid, rows: 2 }).removed).toBe(0);
});

it('permits unknown segments for a unique shading but still validates every target, shade and line value', () => {
  const view = solverBoard(open().getState());
  const { result } = prepareRuleBoard(constraints, view.grid, view.problem);
  const shade = [1, 1, 1, 0, 0, 0, 1, 1, 0, 0, 0, 1];
  const line = Array(17).fill(null);
  const read = (colors: unknown[], segments = line) => result({ status: 'unique', facts: { shade: colors, line: segments } });
  expect(read(shade).success).toBe(true);
  expect(() => read(shade.with(11, 0))).toThrow('Unshaded path symbol');
  expect(() => read(shade.with(10, 1))).toThrow('Shaded white clue');
  expect(() => read([null, ...shade.slice(1)])).toThrow();
  expect(() => read(shade, line.with(0, 2))).toThrow();
  expect(() => read(shade, line.slice(1))).toThrow();
});

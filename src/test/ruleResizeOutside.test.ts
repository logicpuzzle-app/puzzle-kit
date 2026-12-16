import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { resizeOutside } from '../constraints/helpers/resizeOutside';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { createEmptyElements } from '../store/slices/elements/state';

const runtime = readRuleRuntime(checker, puzzleKitHost);
const [counts] = runtime.programs;

it('previews and commits the same playable lines and reopens the resulting counts', () => {
  const session = createProgramSession(counts, 'Counts');
  const current = session.store.getState;
  current().newPuzzle({ gridType: 'square', rows: 5, cols: 5 });
  current().setActiveLayer('problem');
  for (const [axis, index, value] of [['col', 0, '0'], ['row', 1, '2'], ['row', 2, '4'], ['row', 4, '2'],
    ['col', 4, '1']] as const) expect(current().setOutsideClue(axis, index, value)).toBe(true);
  const original = current().puzzle;
  const outside = () => programRequest(counts, current(), 'check').puzzle.outside;
  const target = { gridType: 'square' as const, rows: 3, cols: 3 };
  current().setPreviewGrid(target);
  const preview = current().previewState!.puzzle.problem;
  expect(current().puzzle).toBe(original);
  expect(Object.keys(preview.rowClues!)).toHaveLength(1);
  expect(Object.keys(preview.colClues!)).toHaveLength(1);
  current().setPreviewGrid(null);
  current().resizeGrid(target);
  expect(current().puzzle.problem).toEqual(preview);
  for (const key of ['rowClues', 'colClues'] as const) {
    for (const [id, clue] of Object.entries(preview[key]!)) expect(original.problem[key]![id]).toEqual(clue);
  }
  expect(outside()).toEqual([0, null, null, null, null, null, null, null, null, null, 2, null]);
  const saved = JSON.parse(writeBoardFile(session, 'edit', runtime));
  const restored = readBoardFile(saved, runtime, true).session.store.getState();
  expect(programRequest(counts, restored, 'check').puzzle.outside).toEqual(outside());
  current().undo();
  expect(current().puzzle).toEqual(original);
  current().redo();
  expect(current().puzzle.problem).toEqual(preview);
  current().resizeGrid({ rows: 5, cols: 5 });
  expect(current().puzzle.problem.rowClues).toEqual(preview.rowClues);
  expect(current().puzzle.problem.colClues).toEqual(preview.colClues);
});

it('uses the logical row or column independently of margins, record keys and clue type', () => {
  const state = createProgramSession(counts, 'Renamed').store.getState();
  const grid = { ...state.grid, rows: 4, cols: 5 };
  const target = { ...grid, rows: 3, cols: 3, marginLeft: 1, marginTop: 2 };
  const problem = { ...createEmptyElements(),
    rowClues: { 'cell-0-0': { row: 3, values: [2] }, elsewhere: { row: 0, values: [1, 1] } },
    colClues: { 'cell-0-0': { col: 1, values: [1, 2] }, '42': { col: 2, values: [0] } } };
  const source = { grid, currentSchemaId: null, workspaceOutside: 'outside-runs' as const };
  const result = resizeOutside(source, problem, target);
  expect(result.removed).toBe(2);
  expect(result.problem.rowClues).toEqual({ elsewhere: problem.rowClues.elsewhere });
  expect(result.problem.colClues).toEqual({ '42': problem.colClues['42'] });
  expect(resizeOutside(source, problem, { ...grid, marginLeft: 1 }).problem).toBe(problem);
  const sums = { ...createEmptyElements(), rowClues: { label: { row: 2, values: [8] } } };
  expect(resizeOutside({ ...source, workspaceOutside: 'outside-sum' }, sums, target).problem).toBe(sums);
  const invalid = { ...problem, rowClues: { ...problem.rowClues, duplicate: { row: 3, values: [3] } } };
  expect(resizeOutside(source, invalid, target).problem).toBe(invalid);
  expect(resizeOutside({ grid, currentSchemaId: null }, problem, target).problem).toBe(problem);
});

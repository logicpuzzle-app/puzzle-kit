import { expect, it } from 'vitest';
import { en } from '../i18n/locales/en';
import { ja } from '../i18n/locales/ja';
import { inspectRelation } from '../rule-kit/diagnostics/assess';
import { profiles, type Input, type Kind, type LocalReason } from '../rule-kit/diagnostics/profiles';

type Puzzle = Input['puzzle'];
const blank = (n: number) => Array<null>(n).fill(null);
const none = (n: number) => Array<number>(n).fill(0);
function problem(w: number, cells: Puzzle['cells'], borders?: number[]): Puzzle {
  return { h: cells.length / w, w, cells, borders };
}
function board(kind: Kind, puzzle: Puzzle, values: Input['values'], judge = false): Input {
  return { kind, puzzle, values, judge, numeric: { min: 0, marks: ['?'], overlay: kind === 'photo' ? 'circle' : 'gray' } };
}

const room = problem(3, blank(6), none(7));
const top = problem(3, [1, ...blank(5)], none(7));
const split = problem(2, blank(4), [1, 1, 0, 0]);
const square = problem(2, blank(4));
const two = problem(2, [1, 1, null, null]);
const one = problem(2, [2, null, null, null]);
const arrows = problem(2, blank(4), [1, 1, 0, 0]);
const dots = { ...square, vertexClues: blank(9) };
const corners = { ...square, vertexClues: ['acute', null, 'question', null, null, null, 'question', null, 'question'] };
const branch = [1, 1, null, null, null, 1, null];
const end = [1, null, null, null, 0, null, null];
const visits = [1, ...blank(6)];

// Wire slots in these examples belong solely to the puzzle on the same row.
const cases: [LocalReason, Input][] = [
  ['line-branch', board('country', room, branch)],
  ['line-end', board('country', room, end)],
  ['separate-lines', board('country', room, [1, null, 1, null, 1, 1, 1])],
  ['no-loop', board('country', room, none(7), true)],
  ['room-visits', board('country', top, visits)],
  ['border-unvisited', board('country', split, [0, null, 0, 0])],
  ['line-cross', board('lasso', room, branch)],
  ['loop-shape', board('lasso', problem(3, blank(9), none(12)), [1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 1, 0], true)],
  ['line-end', board('lasso', room, end)],
  ['no-loop', board('lasso', room, none(7), true)],
  ['room-visits', board('lasso', top, visits)],
  ['line-branch', board('detour', room, branch)],
  ['early-loop', board('detour', room, [1, null, 1, null, 1, 1, null])],
  ['line-required', board('detour', room, [0, ...blank(6)])],
  ['room-bends', board('detour', top, [1, 1, null, null, 1, null, 1])],
  ['mat-width', board('tatami', one, [0, null, 0, null])],
  ['missing-clue', board('tatami', square, [1, null, 1, null])],
  ['multiple-clues', board('tatami', two, [0, null, null, null])],
  ['four-mats', board('tatami', square, [1, 1, 1, 1])],
  ['mat-length', board('tatami', one, [0, null, 1, 1])],
  ['missing-clue', board('photo', square, [1, null, 1, null])],
  ['multiple-clues', board('photo', two, [0, null, null, null])],
  ['photo-shape', board('photo', problem(2, [0, null, null, 0]), [0, 1, 0, 1])],
  ['photo-count', board('photo', problem(2, ['circle:0', null, null, null]), blank(4))],
  ['separated-circles', board('photo', problem(2, ['circle:2', null, 'circle', null]), [null, null, 1, null])],
  ['unequal-parts', board('chocolate', problem(2, ['gray', null, null, null]), none(4))],
  ['split-color', board('chocolate', problem(2, ['gray', null, null, 'gray']), none(4))],
  ['different-parts', board('chocolate', problem(4, ['gray', 'gray', 'gray', null, 'gray', 'gray', 'gray', ...blank(5)]), none(17))],
  ['color-count', board('chocolate', problem(2, ['gray:1', 'gray', null, null]), [0, null, null, null])],
  ['room-repeat', board('digits', room, [2, null, 2, null, null, null])],
  ['adjacent-repeat', board('digits', split, [2, 2, null, null])],
  ['missing-digit', board('digits', split, [1, 2, 2, 0], true)],
  ['arrow-maximum', board('digits', problem(3, [null, 'right', null, null, 'wall', null], none(7)),
    [2, 0, 1, null, 0, null])],
  ['missing-arrow', board('arrows', arrows, [0, null, 0, null])],
  ['multiple-arrows', board('arrows', arrows, [2, null, 2, null])],
  ['arrow-pair', board('arrows', arrows, [1, null, null, null])],
  ['facing-rooms', board('arrows', arrows, [2, 4, null, null])],
  ['undirected-arrow', board('arrows', { ...arrows, cells: ['question', null, null, null] }, blank(4))],
  ['invalid-l', board('bends', square, none(4))],
  ['wrong-bend', board('bends', problem(2, [null, 'circle', null, null]), [0, 1, 0, 1])],
  ['arm-direction', board('bends', problem(2, ['right', null, null, null]), [0, 1, 0, 1])],
  ['short-l', board('bends', square, [1, null, 1, null])],
  ['two-corners', board('bends', problem(2, ['circle', 4, null, null]), [0, null, null, null])],
  ['arm-end', board('bends', problem(2, ['right', null, null, null]), [1, null, null, null])],
  ['bend-size', board('bends', problem(2, [3, null, null, null]), none(4))],
  ['letter-offset', board('letters', problem(2, ['A', null, null, 'A']), [0, 0, 1, 1])],
  ['same-outline', board('letters', problem(2, ['A', null, 'a', null]), [0, 0, 1, 1])],
  ['missing-letter', board('letters', square, [1, null, 1, null])],
  ['multiple-letters', board('letters', problem(2, ['A', 'a', null, 'unused']), [0, null, null, null])],
  ['diagonal-count', board('slant', { ...dots, vertexClues: [0, ...blank(8)] }, [1, null, null, null])],
  ['diagonal-cycle', board('slant', dots, [2, 1, 1, 2])],
  ['missing-diagonal', board('slant', dots, [2, 1, 1, 0], true)],
  ['triangle-count', board('triangles', one, [0, 0, null, null])],
  ['white-corner', board('triangles', square, [2, null, null, null])],
  ['missing-triangle', board('triangles', square, none(4), true)],
  ['skipped-mark', board('angles', { ...dots, vertexClues: ['question', 'acute', 'question', ...blank(6)] },
    [null, 1, null])],
  ['crossing-segments', board('angles', corners, [null, null, 1, 1, null, null])],
  ['vertex-branch', board('angles', corners, [1, 1, 1, null, null, null])],
  ['vertex-end', board('angles', corners, none(6), true)],
  ['isolated-mark', board('angles', corners, [1, null, 1, null, 1, null])],
  ['wrong-angle', board('angles', corners, [1, 1, null, null, null, null])],
];

it.each(cases)('locates %s on its declared output layer', (reason, input) => {
  const result = inspectRelation(input);
  expect(result?.reason, input.kind).toBe(reason);
  expect(profiles[input.kind].rules).toHaveProperty(reason);
  for (const language of [ja, en]) expect(language[`ruleDb.violation.${reason}`]).toBeTruthy();
  for (const i of result!.cells) expect(input.puzzle.cells[i]).not.toBeUndefined();
});

it('exercises every declared reason in each of its relations', () => {
  expect(cases.map(([reason, input]) => input.kind + '/' + reason).sort()).toEqual(
    Object.entries(profiles).flatMap(([kind, { rules }]) => Object.keys(rules).map(r => kind + '/' + r)).sort());
});

it('leaves unresolved choices open until a mark or a submission rules them out', () => {
  for (const input of [
    board('country', { ...top, cells: [0, ...blank(5)] }, visits),
    board('lasso', problem(3, blank(9), none(12)), [null, null, 1, 1, null, null, null, 1, null, null, null, null]),
    board('tatami', one, [0, null, null, 1]), board('photo', one, blank(4)),
    board('chocolate', problem(2, ['gray:2', null, null, null]), blank(4)),
    board('bends', problem(2, ['question', 'circle', null, null]), [0, null, null, null]),
    board('letters', problem(2, ['A', 'unused', null, null]), none(4)),
    board('letters', problem(2, ['B', null, 'B', null]), [0, 0, 1, 1]),
    board('letters', problem(2, ['B', null, 'b', null]), [0, null, 1, 1]),
    board('chocolate', problem(4, ['gray', 'gray', 'gray', null, 'gray', null, null, null]), none(10)),
    board('triangles', square, [1, 2, 4, 3], true),
    board('triangles', square, [1, null, 4, null]),
    board('arrows', arrows, [2, null, null, null]), board('digits', split, blank(4)),
    board('slant', { ...dots, vertexClues: [1, ...blank(8)] }, blank(4)),
    board('angles', corners, [1, null, null, null, null, null]),
    board('triangles', one, [0, null, null, null]),
  ]) expect(inspectRelation(input), input.kind).toBeUndefined();
});

it('counts a crossing once and excludes branches from a diagonal cycle', () => {
  const crossing = problem(3, [5, ...blank(8)], none(12));
  const plus = [null, null, 1, 1, null, null, null, 1, null, null, 1, null];
  expect(inspectRelation(board('lasso', crossing, plus))).toBeUndefined();
  const puzzle = { ...problem(3, blank(6)), vertexClues: blank(12) };
  const cycle = inspectRelation(board('slant', puzzle, [2, 1, 2, 1, 2, 1]));
  expect(cycle?.vertexSegments).toHaveLength(4);
  expect(new Set(cycle?.vertexSegments?.flat())).toEqual(new Set([1, 4, 6, 9]));
});

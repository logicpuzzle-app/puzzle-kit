import { expect, it } from 'vitest';
import { en } from '../i18n/locales/en';
import { ja } from '../i18n/locales/ja';
import { inspectRelation } from '../rule-kit/diagnostics/assess';
import { profiles } from '../rule-kit/diagnostics/profiles';
import { blank, board, evidenceCases, none, problem, withoutLocalProof } from './fixtures/relationFeedback';

it.each(evidenceCases)('locates %s on its declared output layer', (reason, input) => {
  const result = inspectRelation(input);
  expect(result?.reason, input.kind).toBe(reason);
  expect(profiles[input.kind].rules).toHaveProperty(reason);
  for (const language of [ja, en]) expect(language[`ruleDb.violation.${reason}`]).toBeTruthy();
  for (const i of result!.cells) expect(input.puzzle.cells[i]).not.toBeUndefined();
});

it('exercises every declared reason in each of its relations', () => {
  expect(evidenceCases.map(([reason, input]) => input.kind + '/' + reason).sort()).toEqual(
    Object.entries(profiles).flatMap(([kind, { rules }]) => Object.keys(rules).map(r => kind + '/' + r)).sort());
});

it('leaves unresolved choices open until a mark or a submission rules them out', () => {
  for (const input of withoutLocalProof) expect(inspectRelation(input), input.kind).toBeUndefined();
});

it('traces only the confirmed path around a divider, never through a gap or excluded cell', () => {
  const puzzle = problem(3, ['A', ...blank(5)]);
  const path = [1, 0, 0, null, 0, 0, null];
  expect(inspectRelation(board('letters', puzzle, path))).toEqual({
    reason: 'internal-border', cells: [0, 3, 4, 1], vertexSegments: [[1, 5]],
  });
  expect(inspectRelation(board('letters', puzzle, [1, 0, 0, null, 0, null, null]))).toBeUndefined();
  const hole = problem(3, ['A', null, null, null, 'unused', null]);
  expect(inspectRelation(board('letters', hole, path))).toBeUndefined();
  // A horizontal border has a different pair of external vertex slots.
  const pair = problem(2, ['gray', 'gray', null, null]);
  expect(inspectRelation(board('chocolate', pair, [0, 0, 1, 0], true))).toEqual({
    reason: 'internal-border', cells: [0, 1, 3, 2], vertexSegments: [[3, 4]],
  });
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

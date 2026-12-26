import { it, expect } from 'vitest';
import { clue, shade, validationFixture } from './validationFixture';

const conditions = ['checkShadeRect', 'checkUnshadeNotRect', 'checkNumberSize'];
it('reports both the black L and the single white cell using their actual references', () => {
  const { answer, problem, run } = validationFixture();
  for (const id of ['a|b', 'cell-0-0', 'A']) answer.surfaces[id] = { ...shade(id), id };
  problem.numbers.n = clue('a|b', '3');
  const result = run(...conditions);
  expect(result.errors.map(e => e.ruleId)).toEqual(conditions.slice(0, 2));
  expect(new Set(result.errors[0].elements)).toEqual(new Set(['a|b', 'cell-0-0', 'A']));
  expect(result.errors[1].elements).toEqual(['a']);
});
it('accepts an isolated black cell and a white L and checks clues in either color', () => {
  const { answer, problem, run } = validationFixture();
  answer.surfaces.one = shade('a|b');
  problem.numbers.black = clue('a|b', '1');
  problem.numbers.white = { ...clue('cell-0-0', '3'), id: 'other' };
  expect(run(...conditions).complete).toBe(true);
  problem.numbers.white.value = '2';
  expect(new Set(run('checkNumberSize').errors[0].elements)).toEqual(new Set(['cell-0-0', 'a', 'A']));
  problem.numbers.white.value = '?';
  expect(run(...conditions).complete).toBe(true);
});
it('never substitutes a matching Grid-formatted name for a deleted cell', () => {
  const { answer, problem, run } = validationFixture();
  answer.surfaces.one = shade('a|b');
  problem.numbers.n = clue('cell-1-0', '3');
  expect(run('checkNumberSize').undecided).toBe(true);
  answer.surfaces.one.cellId = 'cell-1-0';
  expect(run('checkShadeRect').undecided).toBe(true);
});

it('retains the first size error before a later malformed label', () => {
  const { answer, problem, run } = validationFixture();
  answer.surfaces.one = shade('a|b');
  problem.numbers.first = clue('a|b', '3');
  problem.numbers.second = { ...clue('A', '0'), id: 'later' };
  expect(run('checkNumberSize').errors[0]).toMatchObject({ failcode: 'checkNumberSize', elements: ['a|b'] });
  problem.numbers.first.value = '1';
  expect(run('checkNumberSize').errors[0].failcode).toBe('unavailable');
});

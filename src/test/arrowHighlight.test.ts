import { it, expect } from 'vitest';
import { getHighlightProvider } from '../constraints/highlights';
import { yajilinSchema } from '../constraints/schemas/yajilin';
import { shade, clue, validationFixture } from './validationFixture';

function setup() {
  const f = validationFixture();
  const ctx = { ...f.ctx, schema: yajilinSchema, activeLayer: 'answer' as const, currentInputMode: 'auto' as const };
  const satisfied = () => getHighlightProvider('yajilin.clue-satisfied')!(ctx, yajilinSchema.highlight![0])!
    .textStyles?.map(style => style.cellId);
  const hint = f.problem.numbers.hint = { ...clue('a|b', '1'), direction: 4 };
  f.answer.surfaces.cell = shade('cell-0-0');
  return { ...f, hint, satisfied };
}
it.each([
  ['a|b', 'cell-0-0', 4], ['cell-0-0', 'a|b', 3], ['a|b', 'A', 2], ['a', 'cell-0-0', 1],
] as const)('counts the cell reached by the ray from %s to %s', (start, target, direction) => {
  const { hint, answer, satisfied, run } = setup();
  hint.cellId = start;
  hint.direction = direction;
  answer.surfaces.cell.cellId = target;
  expect(satisfied()).toEqual([start]);
  expect(run('checkArrowNumber').complete).toBe(true);
  hint.value = '0';
  expect(satisfied()).toEqual([]);
  expect(run('checkArrowNumber').errors[0].elements).toEqual([start]);
});
it('does not treat an unresolved origin as a count of zero', () => {
  const { hint, satisfied, run } = setup();
  hint.cellId = 'cell-1-1';
  hint.value = '0';
  expect(run('checkArrowNumber').undecided).toBe(true);
  expect(satisfied()).toEqual([]);
});
it('distinguishes a zero count from an unknown, invalid or undirected clue', () => {
  const { hint, satisfied, run, answer } = setup();
  answer.surfaces.cell.displayMode = 'dot';
  hint.value = '0';
  expect(satisfied()).toEqual(['a|b']);
  hint.value = '?';
  expect(satisfied()).toEqual([]);
  hint.value = '0';
  hint.direction = 0;
  expect(satisfied()).toEqual([]);
  hint.direction = 6;
  expect(run('checkArrowNumber').undecided).toBe(true);
  expect(satisfied()).toEqual([]);
});

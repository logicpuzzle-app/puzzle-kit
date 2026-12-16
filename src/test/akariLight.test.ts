import { expect, it } from 'vitest';
import { getHighlightProvider } from '../constraints/highlights';
import { illumination } from '../constraints/helpers/illumination';
import { akariSchema } from '../constraints/schemas/akari';
import { clue, shade, symbol, validationFixture } from './validationFixture';

function setup() {
  const f = validationFixture();
  const ctx = { ...f.ctx, schema: akariSchema, activeLayer: 'answer' as const, currentInputMode: 'auto' as const };
  const lights = () => getHighlightProvider('akari.light-beams')!(ctx, akariSchema.highlight![0])!.fills!.map(x => x.cellId);
  f.answer.symbols.one = symbol('a|b', 'circle', 'answer');
  return { ...f, lights };
}

it('lights the same four real cells for the visual guide and the validator', () => {
  const { answer, lights, run } = setup();
  answer.symbols.two = { ...symbol('a', 'circle', 'answer'), id: 'two' };
  expect(new Set(lights())).toEqual(new Set(['a|b', 'cell-0-0', 'A', 'a']));
  expect(run('checkLightConflict', 'checkUnlit').complete).toBe(true);
  answer.symbols.two.cellId = 'cell-0-0';
  expect(run('checkLightConflict').errors[0].elements).toEqual(['a|b', 'cell-0-0']);
  expect(new Set(lights())).toEqual(new Set(['a|b', 'cell-0-0', 'A', 'a']));
});
it('treats a number alone as a wall and counts actual incident lamps', () => {
  const { problem, run, lights } = setup();
  problem.numbers.wall = clue('cell-0-0', '1');
  expect(run('checkWallNumberNe').complete).toBe(true);
  problem.numbers.wall.value = '0';
  expect(run('checkWallNumberNe').errors[0].elements).toEqual(['cell-0-0']);
  expect(new Set(lights())).toEqual(new Set(['a|b', 'A']));
  problem.surfaces.black = shade('a|b', 'problem');
  expect(run('checkLightConflict').errors[0].elements).toEqual(['a|b']);
  expect(lights()).toEqual([]);
});
it('does not use a vertex symbol or manufacture a missing target', () => {
  const { answer, run, lights } = setup();
  answer.symbols.one.pointType = 'vertex';
  expect(lights()).toEqual([]);
  answer.symbols.one.pointType = 'cell';
  answer.symbols.one.cellId = 'cell-1-1';
  expect(run('checkUnlit').undecided).toBe(true);
  expect(lights()).toEqual([]);
});
it('stops at holes, even when the row on both sides is aligned', () => {
  const { ctx } = setup();
  const view = { ...ctx, grid: { ...ctx.grid, cols: 3, rows: 1, disabledCells: ['cell-0-1'] },
    topology: null, referenceMode: 'grid' as const };
  view.puzzle.answer.symbols.one.cellId = 'cell-0-0';
  expect(illumination(view)?.lit).toEqual(new Set(['cell-0-0']));
});

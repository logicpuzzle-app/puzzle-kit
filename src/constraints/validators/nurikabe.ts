import { registerCheckFunction } from './core';
import { blackCells, cellLabels, checks, components, fail, lattice, noShadedSquare, ok } from '../helpers/lattice';

const check = checks(ctx => {
  const b = lattice(ctx);
  if (!b) return null;
  const clues = cellLabels(b, ctx.puzzle.problem);
  const fixed = blackCells(b, ctx.puzzle.problem), black = blackCells(b, ctx.puzzle.answer);
  if (!clues || !fixed || !black || [...clues.values()].some(n => !/^(?:[1-9]\d*|\?)$/.test(n))) return null;
  for (const id of fixed) black.add(id);
  const white = Array.from(b.cells.keys()).filter(id => !black.has(id));
  const islands = components(b, white).map(cells => ({ cells, labels: cells.filter(id => clues.has(id)) }));
  return { b, black, clues, islands };
});
registerCheckFunction('check2x2ShadeCell', check(({ b, black }) => noShadedSquare(b, black)));
registerCheckFunction('checkConnectShade', check(({ b, black }) =>
  components(b, black).length <= 1 ? ok : fail(...black)));
registerCheckFunction('checkNoNumberInUnshade', check(({ islands, black, clues }) => {
  for (const id of clues.keys()) if (black.has(id)) return fail(id);
  for (const { labels, cells } of islands) if (!labels.length) return fail(...cells);
  return ok;
}));
registerCheckFunction('checkDoubleNumberInUnshade', check(({ islands }) => {
  for (const { labels } of islands) if (labels.length > 1) return fail(...labels);
  return ok;
}));
registerCheckFunction('checkNumberAndUnshadeSize', check(({ islands, clues }) => {
  for (const { labels, cells } of islands) {
    const n = clues.get(labels[0]);
    if (labels.length === 1 && n !== '?' && Number(n) !== cells.length) return fail(...cells);
  }
  return ok;
}));

import { registerCheckFunction } from './core';
import { blackCells, cellLabels, checks, components, fail, lattice, ok, unavailable } from '../helpers/lattice';

const check = checks(ctx => {
  const b = lattice(ctx);
  const black = b && blackCells(b, ctx.puzzle.answer);
  if (!b || !black) return null;
  const groups = components(b, b.cells.keys(), (a, c) => black.has(a) === black.has(c));
  const byCell = new Map<string, string[]>();
  const blocks = groups.map(ids => {
    let top = Infinity, left = Infinity, bottom = -Infinity, right = -Infinity;
    for (const id of ids) {
      byCell.set(id, ids);
      const { row, col } = b.cells.get(id)!;
      top = Math.min(top, row);
      bottom = Math.max(bottom, row);
      left = Math.min(left, col);
      right = Math.max(right, col);
    }
    return { ids, black: black.has(ids[0]), rectangle: ids.length === (bottom-top+1)*(right-left+1) };
  });
  return { b, blocks, byCell, problem: ctx.puzzle.problem };
});

registerCheckFunction('checkShadeRect', check(({ blocks }) => {
  const invalid = blocks.find(block => block.black && !block.rectangle);
  return invalid ? fail(...invalid.ids) : ok;
}));
registerCheckFunction('checkUnshadeNotRect', check(({ blocks }) => {
  const invalid = blocks.find(block => !block.black && block.rectangle);
  return invalid ? fail(...invalid.ids) : ok;
}));
registerCheckFunction('checkNumberSize', check(({ b, problem, byCell }) => {
  const labels = cellLabels(b, problem);
  if (!labels) return unavailable;
  for (const [id, value] of labels) {
    if (value === '?') continue;
    if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) return unavailable;
    const block = byCell.get(id)!;
    if (block.length !== Number(value)) return fail(...block);
  }
  return ok;
}));

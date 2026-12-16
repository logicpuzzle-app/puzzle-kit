import { registerCheckFunction } from './core';
import { blackCells, checks, digits, duplicates, fail, lattice, ok } from '../helpers/lattice';
import { numberRooms } from '../helpers/numberRooms';

const check = checks(ctx => {
  const b = lattice(ctx);
  if (!b) return null;
  const unused = blackCells(b, ctx.puzzle.problem);
  const given = digits(b, ctx.puzzle.problem), entries = digits(b, ctx.puzzle.answer);
  if (!unused || !given || !entries) return null;
  const layout = numberRooms(ctx, b, unused);
  if (!layout || !layout.rooms.length) return null;
  for (const id of unused) if (given.has(id) || entries.has(id)) return null;
  for (const [id, value] of given) if (entries.has(id) && entries.get(id) !== value) return null;
  return { ...layout, b, values: new Map([...entries, ...given]) };
});

registerCheckFunction('checkRowNumber', check(({ b, values }) => duplicates(b.rows, values)));
registerCheckFunction('checkColNumber', check(({ b, values }) => duplicates(b.columns, values)));
registerCheckFunction('checkBlockNumber', check(({ rooms, values }) => duplicates(rooms, values)));
registerCheckFunction('checkEmptyCell', check(({ owner, values }) => {
  for (const [id, group] of owner) {
    const n = values.get(id);
    if (n === undefined || n < 1 || n > group.length) return fail(id);
  }
  return ok;
}));

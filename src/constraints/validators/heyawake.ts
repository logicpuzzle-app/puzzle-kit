import { blackCells, checks, components, fail, lattice, ok, separateShading } from '../helpers/lattice';
import { roomCheck, roomClueCheck } from '../helpers/rooms';
import { registerCheckFunction } from './core';

// These three conditions also apply to boards without rooms.
const shading = checks(ctx => {
  const b = lattice(ctx);
  const black = b && blackCells(b, ctx.puzzle.answer);
  return b && black ? { b, black } : null;
});
registerCheckFunction('checkShadeCellExist', shading(({ black }) => black.size ? ok : fail()));
registerCheckFunction('checkAdjacentShadeCell', shading(({ b, black }) => separateShading(b, black)));
registerCheckFunction('checkConnectUnshadeRB', shading(({ b, black }) => {
  const groups = components(b, Array.from(b.cells.keys()).filter(id => !black.has(id)));
  return groups.length > 1 ? fail(...groups[1]) : ok;
}));
registerCheckFunction('checkShadeCellCount', roomClueCheck(({ black, rooms, clues }) => {
  for (const [room, { value, cell }] of clues) {
    if (rooms.get(room)!.filter(id => black.has(id)).length !== value) return fail(cell);
  }
  return ok;
}));
registerCheckFunction('checkCountinuousUnshadeCell', roomCheck(({ b, black, roomOf }) => {
  for (const line of [...b.rows, ...b.columns]) {
    let crosses = 0, run: string[] = [];
    for (const id of line) {
      const prev = run.at(-1);
      if (black.has(id) || prev !== undefined && !b.cells.get(prev)!.neighbors.includes(id)) {
        run = [];
        crosses = 0;
      }
      if (black.has(id)) continue;
      if (run.length && roomOf.get(run[run.length-1]) !== roomOf.get(id)) crosses++;
      run.push(id);
      if (crosses > 1) return fail(...run);
    }
  }
  return ok;
}));

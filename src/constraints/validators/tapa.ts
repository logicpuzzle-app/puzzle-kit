import { registerCheckFunction } from './core';
import { blackCells, cellLabels, checks, components, fail, lattice, noShadedSquare, ok, runs } from '../helpers/lattice';
import { ringClues } from '../helpers/runClues';

const check = checks(ctx => {
  const b = lattice(ctx);
  if (!b) return null;
  const black = blackCells(b, ctx.puzzle.answer);
  const labels = cellLabels(b, ctx.puzzle.problem);
  const clues = labels && ringClues(b, labels, ctx.puzzle.problem);
  return black && clues ? { b, black, clues } : null;
});

registerCheckFunction('check2x2ShadeCell_tapa', check(({ b, black }) => noShadedSquare(b, black)));

registerCheckFunction('checkConnectShade_tapa', check(({ b, black }) =>
  components(b, black).length <= 1 ? ok : fail(...black)));

const around = [[-1,-1], [-1,0], [-1,1], [0,1], [1,1], [1,0], [1,-1], [0,-1]];
registerCheckFunction('checkNumberAndShade_tapa', check(({ b, black, clues }) => {
  for (const [id, clue] of clues) {
    if (black.has(id)) return fail(id);
    const { row, col } = b.cells.get(id)!;
    const ring = around.map(([dr, dc]) => b.at(row + dr, col + dc));
    const lengths = runs(ring.map(cell => !!cell && black.has(cell.id)), true);
    if (!lengths.length) lengths.push(0);
    if (lengths.length !== clue.length) return fail(id);
    for (const n of clue) if (n !== '?') {
      const index = lengths.indexOf(n);
      if (index < 0) return fail(id);
      lengths.splice(index, 1);
    }
  }
  return ok;
}));

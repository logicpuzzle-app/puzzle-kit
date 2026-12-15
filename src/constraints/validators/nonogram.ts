import { registerCheckFunction } from './core';
import { blackCells, checks, fail, lattice, ok, runs } from '../helpers/lattice';
import { outsideClues } from '../helpers/runClues';

const check = checks(ctx => {
  const board = lattice(ctx);
  if (!board || board.cells.size !== board.w * board.h) return null;
  const black = blackCells(board, ctx.puzzle.answer);
  const clues = outsideClues(ctx.puzzle.problem, 'outside-runs', board.h, board.w);
  return black && clues ? { board, black, clues } : null;
});
for (const [name, axis, field] of [
  ['checkRowClue_nonogram', 'row', 'rows'], ['checkColClue_nonogram', 'column', 'columns'],
] as const) {
  registerCheckFunction(name, check(({ board, black, clues }) => {
    for (const [index, keys] of board[field].entries()) {
      const expected = clues[axis].get(index) ?? [];
      const found = runs(keys.map(id => black.has(id)));
      if (!found.length && expected[0] === 0) continue;
      if (found.length !== expected.length || expected.some((n, i) => n !== '?' && n !== found[i])) return fail(...keys);
    }
    return ok;
  }));
}

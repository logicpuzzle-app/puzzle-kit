import { registerCheckFunction } from './core';
import { blackCells, checks, components, digits, duplicates, fail, lattice, ok, separateShading } from '../helpers/lattice';

const check = checks(ctx => {
  const board = lattice(ctx);
  if (!board) return null;
  const black = blackCells(board, ctx.puzzle.answer);
  const labels = digits(board, ctx.puzzle.problem);
  if (!black || !labels) return null;
  const white = Array.from(board.cells.keys()).filter(key => !black.has(key));
  return { board, black, white, labels };
});

registerCheckFunction('checkAdjacentShadeCell_hitori', check(({ board, black }) => separateShading(board, black)));

registerCheckFunction('checkConnectUnshadeRB_hitori', check(({ board, white }) =>
  components(board, white).length === 1 ? ok : fail(...white)));

registerCheckFunction('checkRowsColsSameQuesNumber_hitori', check(({ board, black, labels }) =>
  duplicates([...board.rows, ...board.columns].map(group => group.filter(id => !black.has(id))), labels)));

import { registerHighlightProvider, type HighlightTextStyle } from './core';
import { arrowCounts, arrowSatisfied } from '../helpers/arrowCounts';
import { blackCells, lattice } from '../helpers/lattice';

registerHighlightProvider('yajilin.clue-satisfied', ctx => {
  const b = lattice(ctx);
  const arrows = b && arrowCounts(b, ctx.puzzle.problem);
  const shaded = b && blackCells(b, ctx.puzzle.answer);
  const textStyles: HighlightTextStyle[] = [];
  if (b && arrows && shaded) for (const [id, arrow] of arrows) {
    if (arrowSatisfied(b, id, arrow, shaded)) textStyles.push({ cellId: id, target: 'directional', color: '#8c8c8c' });
  }
  return { textStyles };
});

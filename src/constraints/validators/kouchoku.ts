import { jointAnswer } from '../helpers/kouchoku';
import { checklist } from './projection';

export const submittedSegments = checklist(({ ctx, b }) => {
  if (b.cells.size !== b.h * b.w || b.h !== ctx.grid.rows || b.w !== ctx.grid.cols) return null;
  const input = jointAnswer(ctx);
  return input && { kouchoku: input };
});

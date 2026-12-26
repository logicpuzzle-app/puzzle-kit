import { loopAnswer, roomLoopLayout } from '../helpers/roomLoopLayout';
import { roomLoopProfile } from '../inputProfile';
import { roomLoopChecks } from '../schemas/roomLoops';
import type { Checklist } from './core';
import { segments } from './lines';
import { cellReport } from './projection';

const supported = new Set(roomLoopChecks);

export const roomLoop: Checklist = ctx => cellReport(ctx, view => {
  const { b, indices, pairs } = view;
  const clue = roomLoopProfile(ctx.schema);
  if (!clue) return null;
  const hints = roomLoopLayout(ctx, clue, b);
  const black = loopAnswer(ctx.puzzle.answer, clue === 'shaded', b);
  const paths = segments(view);
  if (!hints || !black || !paths) return null;
  const checks = ctx.schema.validation.flatMap(rule => rule.pzpr?.checklist ?? []).filter(name => supported.has(name));
  return { roomLoop: {
    paths, checks, black: indices(black), unused: indices(hints.unused), labels: pairs(hints.labels),
    borders: hints.sides.map(cells => indices(cells)),
  } };
})?.checks ?? null;

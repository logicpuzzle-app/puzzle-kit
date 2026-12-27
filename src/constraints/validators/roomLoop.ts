import type { LitsContext } from '../helpers/litsBorders';
import type { RoomLoopClue } from '../types';
import { loopAnswer, roomLoopLayout } from '../helpers/roomLoopLayout';
import { roomLoopProfile } from '../inputProfile';
import { roomLoopChecks } from '../schemas/roomLoops';
import type { Checklist } from './core';
import { segments } from './lines';
import { cellReport } from './projection';

const supported = new Set(roomLoopChecks);

function roomReport(ctx: LitsContext, clue: RoomLoopClue, checks: string[]) {
  return cellReport(ctx, view => {
    const { b, indices, pairs } = view;
    const hints = roomLoopLayout(ctx, clue, b);
    const black = loopAnswer(ctx.puzzle.answer, clue === 'shaded', b);
    const paths = segments(view);
    if (!hints || !black || !paths) return null;
    return { roomLoop: {
      paths, checks, black: indices(black), unused: indices(hints.unused), labels: pairs(hints.labels),
      ...(clue === 'rail' && { lengths: pairs(hints.lengths) }),
      borders: hints.sides.map(cells => indices(cells)),
    } };
  });
}

export const roomLoop: Checklist = ctx => {
  const clue = roomLoopProfile(ctx.schema);
  if (!clue) return null;
  const checks = ctx.schema.validation.flatMap(rule => rule.pzpr?.checklist ?? []).filter(name => supported.has(name));
  return roomReport(ctx, clue, checks)?.checks ?? null;
};

export function diagonalBends(ctx: LitsContext) {
  return roomReport(ctx, 'diagonal', ['diagonalTurn'])?.bends;
}

import { tileClues, tileMarks } from '../helpers/tileClues';
import { tileProfile } from '../inputProfile';
import type { Checklist } from './core';
import { cellReport } from './projection';

export const submittedTiles: Checklist = ctx => cellReport(ctx, ({ b, pairs }) => {
  const kind = tileProfile(ctx.schema);
  if (!kind) return null;
  const hints = tileClues(kind, ctx, b);
  if (!hints) return null;
  const marks = tileMarks(kind, ctx.puzzle.answer, b, hints.given);
  if (!marks) return null;
  const clues = hints.vertices ? { vertices: hints.vertices } : { given: pairs(hints.given) };
  return { tiles: { [kind]: { ...clues, marks: pairs(marks) } } };
})?.checks ?? null;

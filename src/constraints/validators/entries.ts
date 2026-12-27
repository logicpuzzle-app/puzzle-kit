import { entryMarks, entryClues, entryValues } from '../helpers/entryClues';
import { partitionRooms } from '../helpers/rooms';
import { entryProfile } from '../inputProfile';
import { entryChecks, entryRooms } from '../schemas/numberEntries';
import type { Checklist } from './core';
import { cellReport } from './projection';

const supported = new Set(entryChecks);

export const entries: Checklist = ctx => cellReport(ctx, view => {
  const kind = entryProfile(ctx.schema);
  if (!kind) return null;
  const { b, indices, pairs, groups } = view;
  const hints = entryClues(kind, ctx, b);
  const answers = entryValues(kind, 'answer', ctx.puzzle.answer, b, ctx.puzzle.problem);
  if (!hints || !answers) return null;
  const blocked = entryMarks(kind, ctx.puzzle.answer, b, hints, answers);
  if (!blocked) return null;
  const layout = entryRooms(kind) ? partitionRooms(ctx) : undefined;
  if (layout === null) return null;
  const checks = ctx.schema.validation.flatMap(rule => rule.pzpr?.checklist ?? []).filter(name => supported.has(name));
  return { entries: {
    checks, ...(kind === 'signs' && { signs: true }), ...(kind === 'directions' && { arrows: true }),
    entries: pairs(answers), given: pairs(hints.given), blocked: indices(blocked),
    rim: hints.letters ? { letters: hints.letters.length } : kind === 'blocks' ? 'blocks' : undefined,
    rooms: layout && groups(layout.rooms.values()), outside: hints.sides?.flat(), sums: hints.sums, dots: hints.dots,
  } };
})?.checks ?? null;

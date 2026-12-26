import { terrainLayout } from '../helpers/terrainLayout';
import { loopAnswer } from '../helpers/roomLoopLayout';
import { terrainProfile } from '../inputProfile';
import { terrainChecks } from '../schemas/terrainLoops';
import type { Checklist } from './core';
import { segments } from './lines';
import { cellReport } from './projection';

const supported = new Set(terrainChecks);

export const terrain: Checklist = ctx => cellReport(ctx, view => {
  const kind = terrainProfile(ctx.schema);
  if (!kind) return null;
  const { b, indices, pairs } = view;
  const hints = terrainLayout(ctx, kind, b);
  const black = loopAnswer(ctx.puzzle.answer, kind === 'koburin', b);
  const paths = segments(view);
  if (!hints || !black || !paths) return null;
  const checks = ctx.schema.validation.flatMap(rule => rule.pzpr?.checklist ?? []).filter(name => supported.has(name));
  return { terrain: {
    kind, paths, checks, black: indices(black), marks: indices(hints.marks), labels: pairs(hints.labels),
    borders: hints.sides.map(cells => indices(cells)),
  } };
})?.checks ?? null;

import { terrainLayout } from '../helpers/terrainLayout';
import { loopAnswer } from '../helpers/roomLoopLayout';
import { terrainProfile } from '../inputProfile';
import { terrainChecks } from '../schemas/terrainLoops';
import type { LitsContext } from '../helpers/litsBorders';
import type { TerrainKind } from '../types';
import type { Checklist } from './core';
import { segments } from './lines';
import { cellReport, type FireBend } from './projection';

const supported = new Set(terrainChecks);

function terrainReport(ctx: LitsContext, kind: TerrainKind, checks: string[]) {
  return cellReport(ctx, view => {
    const { b, indices, pairs } = view;
    const hints = terrainLayout(ctx, kind, b);
    const edgeNotes = kind === 'reflect';
    const black = loopAnswer(ctx.puzzle.answer, kind === 'koburin', b, edgeNotes);
    const paths = segments(view, false, edgeNotes);
    if (!hints || !black || !paths) return null;
    return { terrain: {
      kind, paths, checks, black: indices(black), marks: indices(hints.marks), labels: pairs(hints.labels),
      ...(kind === 'reflect' && { mirrors: pairs(hints.mirrors) }),
      borders: hints.sides.map(cells => indices(cells)),
    } };
  });
}

export const terrain: Checklist = ctx => {
  const kind = terrainProfile(ctx.schema);
  if (!kind) return null;
  const checks = ctx.schema.validation.flatMap(rule => rule.pzpr?.checklist ?? []).filter(name => supported.has(name));
  return terrainReport(ctx, kind, checks)?.checks ?? null;
};

// Bends are derived from the current strokes only. They never become
// additional symbols, persistent cell references or history records.
export function fireBends(ctx: LitsContext) {
  const report = terrainReport(ctx, 'firewalk', []);
  return report ? report.bends ?? new Map<string, FireBend>() : null;
}

import { coloringClues } from '../helpers/coloringClues';
import { isBlackSurface } from '../helpers/lattice';
import { partitionRooms } from '../helpers/rooms';
import { fillProfile, roomSource } from '../inputProfile';
import { coloringChecks } from '../schemas/coloring';
import type { Checklist } from './core';
import { cellReport } from './projection';

const supported = new Set(coloringChecks);

export const coloring: Checklist = ctx => cellReport(ctx, view => {
  const profile = fillProfile(ctx.schema);
  const { b, indices, pairs, groups } = view;
  if (!profile || b.cells.size !== b.h * b.w) return null;
  const hints = coloringClues(profile, ctx, b);
  if (!hints) return null;
  const { answer } = ctx.puzzle;
  const black = new Set<string>();
  const targets = new Set<string>();
  if (Object.entries(answer).some(([key, contents]) =>
    key !== 'surfaces' && contents && Object.keys(contents).length)) return null;
  for (const [id, mark] of Object.entries(answer.surfaces)) {
    if (mark.id !== id || mark.layer !== 'answer' || !b.cells.has(mark.cellId) || targets.has(mark.cellId) ||
        typeof mark.color !== 'string' || (mark.displayMode !== undefined && mark.displayMode !== 'dot' && mark.displayMode !== 'fill'))
      return null;
    if ((profile.clue === 'island' || profile.clue === 'dots' || profile.clue === 'dual') && hints.labels.has(mark.cellId)) return null;
    if (isBlackSurface(mark)) black.add(mark.cellId);
    else if (mark.displayMode !== 'dot' && !['#a0ffa0', '#ffffff', '#fff', 'white'].includes(mark.color.toLowerCase()))
      return null;
    targets.add(mark.cellId);
  }
  for (const [id, value] of hints.labels) {
    if (hints.printedBlack.has(id) || profile.clue === 'island' || profile.clue === 'dots' && value === 1) black.add(id);
  }
  const checks = ctx.schema.validation.flatMap(rule => rule.pzpr?.checklist ?? []).filter(name => supported.has(name));
  const data = { black: indices(black), labels: pairs(hints.labels), vertices: hints.vertices, checks };
  if (roomSource(ctx.schema) === 'grid') {
    const parts = partitionRooms(ctx);
    return parts && { coloring: { ...data, rooms: groups(parts.rooms.values()) } };
  }
  return { coloring: data };
})?.checks ?? null;

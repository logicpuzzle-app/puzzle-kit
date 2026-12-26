import { coloringClues } from '../helpers/coloringClues';
import { blackCells } from '../helpers/lattice';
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
  const black = blackCells(b, ctx.puzzle.answer);
  if (!black || !hints) return null;
  for (const [id, value] of hints.labels) {
    if (profile.clue === 'island' || profile.clue === 'dots' && value === 1) black.add(id);
  }
  const checks = ctx.schema.validation.flatMap(rule => rule.pzpr?.checklist ?? []).filter(name => supported.has(name));
  const data = { black: indices(black), labels: pairs(hints.labels), vertices: hints.vertices, checks };
  if (roomSource(ctx.schema) === 'grid') {
    const parts = partitionRooms(ctx);
    return parts && { coloring: { ...data, rooms: groups(parts.rooms.values()) } };
  }
  return { coloring: data };
})?.checks ?? null;

import { coloringClues } from '../helpers/coloringClues';
import { isBlackSurface } from '../helpers/lattice';
import { partitionRooms } from '../helpers/rooms';
import { fillProfile, roomSource } from '../inputProfile';
import { coloringChecks, symbolFill } from '../schemas/coloring';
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
    if ((profile.clue === 'island' || symbolFill(profile.clue) || profile.clue === 'dual') && hints.labels.has(mark.cellId)) return null;
    if (isBlackSurface(mark)) black.add(mark.cellId);
    else if (mark.displayMode !== 'dot' && !['#a0ffa0', '#ffffff', '#fff', 'white'].includes(mark.color.toLowerCase()))
      return null;
    targets.add(mark.cellId);
  }
  for (const id of hints.labels.keys()) {
    if (hints.printedBlack.has(id) || profile.clue === 'island') black.add(id);
  }
  const checks = ctx.schema.validation.flatMap(rule => rule.pzpr?.checklist ?? []).filter(name => supported.has(name));
  const directions = hints.directions && {
    star: hints.directions.star === undefined ? undefined : view.index(hints.directions.star),
    entries: Array.from(hints.directions.entries, ([id, [dir, n]]) => [view.index(id), dir, n]),
  };
  const data = { black: indices(black), labels: pairs(hints.labels), vertices: hints.vertices,
    boundary: hints.boundary, dots: hints.dots, directions, checks };
  if (roomSource(ctx.schema) === 'grid') {
    const parts = partitionRooms(ctx);
    if (!parts) return null;
    if (profile.clue === 'water') {
      // A short wall may restrict water without dividing the room.
      const walls: number[][] = [];
      for (const [key, edge] of parts.borders.between) {
        const [a, b] = edge.cells;
        if (parts.borders.blocked.has(key) || parts.roomOf.get(a) !== parts.roomOf.get(b))
          walls.push(indices(edge.cells));
      }
      return { coloring: { ...data, boundary: { ...data.boundary, walls } } };
    }
    return { coloring: { ...data, rooms: groups(parts.rooms.values()) } };
  }
  return { coloring: data };
})?.checks ?? null;

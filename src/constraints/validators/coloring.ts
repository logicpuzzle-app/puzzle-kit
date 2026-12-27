import { growthRequest } from '../helpers/growth';
import { cellPaths } from '../helpers/cellPaths';
import { coloringClues } from '../helpers/coloringClues';
import { isBlackSurface } from '../helpers/lattice';
import { partitionRooms } from '../helpers/rooms';
import { fillProfile, roomSource } from '../inputProfile';
import { coloringChecks, symbolFill } from '../schemas/coloring';
import type { Checklist } from './core';
import { segments } from './lines';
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
    key !== 'surfaces' && !(key === 'lines' && (profile.clue === 'pillars' || profile.clue === 'loopMajority')) && contents && Object.keys(contents).length)) return null;
  for (const [id, mark] of Object.entries(answer.surfaces)) {
    if (mark.id !== id || mark.layer !== 'answer' || !b.cells.has(mark.cellId) || targets.has(mark.cellId) ||
        typeof mark.color !== 'string' || (mark.displayMode !== undefined && mark.displayMode !== 'dot' && mark.displayMode !== 'fill'))
      return null;
    if ((profile.clue === 'growth' || profile.clue === 'island' || symbolFill(profile.clue) || profile.clue === 'dual') && hints.labels.has(mark.cellId)) return null;
    if (isBlackSurface(mark)) black.add(mark.cellId);
    else if (mark.displayMode !== 'dot' && !['#a0ffa0', '#ffffff', '#fff', 'white'].includes(mark.color.toLowerCase()))
      return null;
    targets.add(mark.cellId);
  }
  if (profile.clue === 'pillars') {
    if (targets.size !== black.size) return null;
    const paths = cellPaths(ctx,b);
    if (!paths) return null;
    const beds: number[][] = [];
    // The stroke order carries the pillow. An edge alone is ambiguous.
    for (const [id, l] of Object.entries(answer.lines)) {
      if (id !== l.id || l.layer !== 'answer' || l.lineTarget !== 'cell' || l.style !== 'solid' ||
          l.isFree || l.directed || l.boundaryClue || l.from === undefined || l.to === undefined ||
          !paths.neighbors.get(l.from)?.has(l.to)) return null;
      beds.push(indices([l.from, l.to]));
    }
    return { shugaku: { black: indices(black), pillars: pairs(hints.labels), beds } };
  }
  for (const id of hints.labels.keys()) {
    if (hints.printedBlack.has(id) || profile.clue === 'island') black.add(id);
  }
  if (hints.pieces) {
    const shapes = { black: indices(black), bank: hints.pieces.map(p => p.picture) };
    return profile.clue === 'fleet' ?
      { battleship: { ...shapes, labels: pairs(hints.labels), totals: hints.boundary.totals } } :
      { statuepark: shapes };
  }
  if (hints.growth) return growthRequest(view, hints.growth, black);
  const checks = ctx.schema.validation.flatMap(rule => rule.pzpr?.checklist ?? []).filter(name => supported.has(name));
  const directions = hints.directions && {
    star: hints.directions.star === undefined ? undefined : view.index(hints.directions.star),
    entries: Array.from(hints.directions.entries, ([id, [dir, n]]) => [view.index(id), dir, n]),
  };
  const data = { black: indices(black), labels: pairs(hints.labels), vertices: hints.vertices,
    boundary: hints.boundary, dots: hints.dots, directions, checks };
  if (profile.clue === 'loopMajority') {
    if (black.size !== targets.size) return null;
    for (const [key, line] of Object.entries(answer.lines)) {
      if (key !== line.id || line.layer !== 'answer' || line.lineTarget !== 'cell' || line.style !== 'solid' ||
          line.isFree || line.directed !== undefined || line.boundaryClue || line.strokeId !== undefined ||
          line.fromX !== undefined || line.toX !== undefined || line.fromY !== undefined || line.toY !== undefined ||
          line.arrowDirection !== undefined) return null;
    }
    const paths = segments(view);
    return paths && { coloring: { ...data, paths } };
  }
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

import type { LitsContext } from './litsBorders';
import { getLitsBorders } from './litsBorders';
import { getLitsMappedRooms, getLitsRooms, getLitsRoomsFromBorders } from './lits';
import { lattice } from './lattice';

/** Imported labels can supply implicit borders. A single label is the default
 * room, so an explicitly drawn divider can still split it. Never mix boards. */
export function partitionRooms(ctx: LitsContext) {
  const b = lattice(ctx);
  const borders = b && getLitsBorders(ctx, b);
  if (!b || !borders) return null;
  const saved = ctx.puzzle.problem.roomMap;
  const mapped = saved && Object.keys(saved).length ? getLitsMappedRooms(ctx, b) : undefined;
  if (mapped === null) return null;
  const rooms = mapped && mapped.size > 1 ? getLitsRooms(ctx, b) : getLitsRoomsFromBorders(b, borders.blocked);
  if (!rooms) return null;
  const roomOf = new Map<string, number>();
  for (const [label, cells] of rooms) for (const id of cells) roomOf.set(id, label);
  return { b, borders, roomOf, rooms };
}

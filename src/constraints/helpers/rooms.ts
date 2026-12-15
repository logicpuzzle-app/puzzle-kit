import type { LitsContext } from './litsBorders';
import { getLitsBorders } from './litsBorders';
import { getLitsMappedRooms, getLitsRooms, getLitsRoomsFromBorders } from './lits';
import { blackCells, cellLabels, checks, lattice } from './lattice';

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

export function shadedRooms(ctx: LitsContext) {
  const part = partitionRooms(ctx);
  const black = part && blackCells(part.b, ctx.puzzle.answer);
  if (!part || !black) return null;
  return { ...part, black };
}
export const roomCheck = checks(shadedRooms);
export const roomClueCheck = checks(ctx => {
  const state = shadedRooms(ctx);
  const labels = state && cellLabels(state.b, ctx.puzzle.problem);
  if (!state || !labels) return null;
  const clues = new Map<number, { cell: string; value: number }>();
  for (const [cell, raw] of labels) {
    if (raw === '?') continue;
    const room = state.roomOf.get(cell)!;
    if (clues.has(room) || !/^(?:0|[1-9]\d*)$/.test(raw) || !Number.isSafeInteger(Number(raw))) return null;
    clues.set(room, { cell, value: Number(raw) });
  }
  return { ...state, clues };
});

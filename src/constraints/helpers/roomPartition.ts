import type { GridConfig, PuzzleState } from '../../types';
import { getLitsBoard, getLitsMappedRooms, getLitsRooms, getLitsRoomsFromBorders } from './lits';
import { getLitsBorders } from './litsBorders';

// These checks consume a Grid room map. LITS already uses incidence directly.
const gridRoomPresets = new Set(['heyawake', 'ayeheya', 'akichi', 'norinori', 'nanro']);
export const needsRoomMap = (pid: string | null) => pid !== null && gridRoomPresets.has(pid);

/** Resolve the same room partition for the check functions and puzz.link.
 * Only call after conversion to Grid references. Imported room labels can
 * supply implicit boundaries. A single room has no implicit boundaries. */
export function gridRooms(grid: GridConfig, puzzle: PuzzleState) {
  const ctx = { puzzle, grid, topology: null, referenceMode: 'grid' as const };
  const board = getLitsBoard(ctx);
  const borders = board && getLitsBorders(ctx, board);
  if (!board || !borders) return null;
  const saved = puzzle.problem.roomMap;
  const mapped = saved && Object.keys(saved).length ? getLitsMappedRooms(ctx, board) : undefined;
  if (mapped === null) return null;
  const rooms = mapped && mapped.size > 1
    ? getLitsRooms(ctx, board) : getLitsRoomsFromBorders(board, borders.blocked);
  if (!rooms) return null;
  const roomMap = Object.fromEntries(Array.from(rooms, ([label, ids]) => ids.map(id => [id, label] as const)).flat());
  return { board, borders, roomMap };
}

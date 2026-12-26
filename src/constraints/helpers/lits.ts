import { rectangularBoard, type RectangularBoard, type RectangularCell } from './rectangularBoard';
import { getLitsBorders, litsBorderKey, litsReferenceMode, type LitsContext } from './litsBorders';
import { algorithm } from '../../algorithms/runtime.js';
import { connectedCells } from '../../algorithms/slots.js';

/** Only logical metadata crosses this boundary. */
export function getLitsShape(cells: Pick<RectangularCell, 'row' | 'col'>[]): string | null {
  return algorithm<string>({ tetromino: cells.map(cell => [cell.row, cell.col]) });
}

export function getLitsBoard(ctx: LitsContext): RectangularBoard | null {
  return rectangularBoard({ ...ctx, referenceMode: litsReferenceMode(ctx) });
}

export function getLitsRoomsFromBorders(board: RectangularBoard, blocked: Set<string>) {
  const groups = connectedCells(board, board.cells.keys(), (a, b) => !blocked.has(litsBorderKey(a, b)));
  return groups && new Map(groups.map((room, i) => [i, room]));
}

/** A complete map may preserve imported labels, but cannot refer to unknown
 * cells or join disconnected components under a single room label. */
export function getLitsMappedRooms(ctx: LitsContext, board: RectangularBoard): Map<number, string[]> | null {
  const map = ctx.puzzle.problem.roomMap;
  if (!map || Object.keys(map).some(id => !board.cells.has(id) && !board.excluded.has(id))) return null;
  const rooms = new Map<number, string[]>();
  for (const id of board.cells.keys()) {
    if (!Object.hasOwn(map, id) || !Number.isInteger(map[id])) return null;
    const cells = rooms.get(map[id]) ?? []; cells.push(id); rooms.set(map[id], cells);
  }
  const groups = connectedCells(board, board.cells.keys(), (a, b) => map[a] === map[b]);
  return groups?.length === rooms.size ? rooms : null;
}

export function getLitsRooms(ctx: LitsContext, board = getLitsBoard(ctx)): Map<number, string[]> | null {
  if (!board) return null;
  const borders = getLitsBorders(ctx, board);
  if (!borders) return null;
  const map = ctx.puzzle.problem.roomMap;
  if (!map || !Object.keys(map).length) return getLitsRoomsFromBorders(board, borders.blocked);
  const mapped = getLitsMappedRooms(ctx, board);
  if (!mapped) return null;
  const blocked = new Set(borders.blocked);
  for (const cell of board.cells.values()) for (const neighbor of cell.neighbors) {
    if (map[cell.id] !== map[neighbor]) blocked.add(litsBorderKey(cell.id, neighbor));
  }
  // Imported maps can supply implicit boundaries, but a visible closed divider
  // must not be hidden by a stale map that still claims one room on both sides.
  if (getLitsRoomsFromBorders(board, blocked)?.size !== mapped.size) return null;
  return mapped;
}

const shades = new Set(['#000000', '#444444', '#808080']);
/** Shared by validation and highlights so missing references never look valid. */
export function getLitsState(ctx: LitsContext) {
  const board = getLitsBoard(ctx);
  if (!board) return null;
  const rooms = getLitsRooms(ctx, board);
  if (!rooms) return null;
  const shaded = new Set<string>();
  for (const surface of Object.values(ctx.puzzle.answer.surfaces)) {
    if (surface.displayMode === 'dot' || !shades.has(surface.color) || board.excluded.has(surface.cellId)) continue;
    if (!board.cells.has(surface.cellId)) return null;
    shaded.add(surface.cellId);
  }
  return { ...board, rooms, shaded };
}

import type { Lattice } from './lattice.js';
import type { RingFormat } from './runValues.js';
import { isPolygon, polygonForGrid, type Polygon, type PolygonFormat, type Vertex } from './polygonBoards.js';

export type FaceFormat = 'hex-runs' | PolygonFormat;
export type MeshFormat = FaceFormat | 'hex-rooms';
export const isFaceFormat = (format?: RingFormat): format is FaceFormat => format === 'hex-runs' || isPolygon(format);

export function workspaceFace(state: { workspaceRing?: RingFormat; workspaceHexRooms?: boolean }): MeshFormat | undefined {
  if (state.workspaceHexRooms) return 'hex-rooms';
  return isFaceFormat(state.workspaceRing) ? state.workspaceRing : undefined;
}

export interface Face extends Polygon {
  /** Coordinates in the Kit storage grid, never an entity reference. */
  row: number;
  col: number;
}

export const hexSides = Object.freeze([7, 9]);
export const roomSides = Object.freeze([5]);
const validGrid = (format: MeshFormat, h: number, w: number) =>
  format === 'hex-runs' ? h === w && hexSides.includes(h) :
  format === 'hex-rooms' ? h === w && roomSides.includes(h) : isPolygon(format) && !!polygonForGrid(format, h, w);

/** Commit the origin first and allocate a pair of storage coordinates
 * for each new radius. Growing the playable hexagon then preserves the
 * current row and column of every survivor, including its annotations. */
const axis = (x: number) => x < 0 ? -2 * x - 1 : 2 * x;

function hexagons(format: 'hex-runs' | 'hex-rooms', h: number, w: number) {
  if (!validGrid(format, h, w)) throw Error('Unsupported hexagon');
  const radius = (h - 1) / 2;
  // The fixed room puzzle keeps the provider's entire padded rectangle.
  // The resizable ring layout keeps its original center-first mapping.
  const position = format === 'hex-rooms' ? (v: number) => v + radius : axis;
  const faces: Face[] = [];
  const r = 1 / Math.sqrt(3);
  // Axial order is defined by the provider. Consecutive rows shift by
  // half a cell in the drawing. The six vertices lie on shared edges.
  for (let y = -radius; y <= radius; y++) for (let x = -radius; x <= radius; x++) {
    if (Math.abs(x + y) > radius) continue;
    const cx = x + y / 2, cy = 1.5 * r * y;
    const points: Vertex[] = [
      [cx, cy - r], [cx + .5, cy - r / 2], [cx + .5, cy + r / 2],
      [cx, cy + r], [cx - .5, cy + r / 2], [cx - .5, cy - r / 2],
    ];
    faces.push({ row: position(y), col: position(x), center: [cx, cy], points, span: 1 });
  }
  return { size: radius + 1, faces };
}

export function faceMesh(format: MeshFormat, h: number, w: number) {
  const data = format === 'hex-runs' || format === 'hex-rooms' ? hexagons(format, h, w) :
    isPolygon(format) && polygonForGrid(format, h, w);
  if (!data) throw Error('Unsupported mesh');
  const slots = data.faces.map(({ row, col }) => row * w + col);
  const active = new Set(slots);
  if (active.size !== slots.length || data.faces.some(({ row, col }) =>
    !Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0 || row >= h || col >= w))
    throw Error('Invalid face coordinates');
  return { ...data, slots, active };
}

export function hasFace(format: MeshFormat, board: Lattice | null, id: string) {
  const cell = board?.cells.get(id);
  if (!board || !cell || cell.id !== id || board.excluded.has(id) || !validGrid(format, board.h, board.w)) return false;
  const row = cell.row - board.top, col = cell.col - board.left;
  return board.cell(row, col) === cell && faceMesh(format, board.h, board.w).active.has(row * board.w + col);
}

/** Resolve the entire layout against one live board. No generated key,
 * iteration order, or missing entry can change which polygon is selected. */
export function faceTargets(format: MeshFormat, board: Lattice | null) {
  if (!board || !validGrid(format, board.h, board.w)) return;
  const { faces } = faceMesh(format, board.h, board.w);
  const ids = new Set<string>();
  const targets = [];
  for (const face of faces) {
    const cell = board.cell(face.row, face.col);
    if (!cell || ids.has(cell.id) || board.excluded.has(cell.id) || board.cells.get(cell.id) !== cell ||
        cell.row !== face.row + board.top || cell.col !== face.col + board.left) return;
    ids.add(cell.id);
    targets.push({ ...face, cellId: cell.id });
  }
  return targets;
}

import { hit } from '../../algorithms/runtime.js';
import type { Point } from '../../types';
import type { GridTopology, TopologyCell, TopologyEdge, TopologyVertex } from './types';

// Each double takes eight bytes. Match reserve's upper bound before
// allocating a staging buffer, including for malformed imported boards.
const maxDoubles = 16 * 1024 * 1024 / 8;

function write(view: DataView, offset: number, p: Point) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
  view.setFloat64(offset, p.x, true);
  view.setFloat64(offset + 8, p.y, true);
  return true;
}

export function inPolygon(at: Point, ring: Point[]): boolean | null {
  if (ring.length < 3 || ring.length * 2 > maxDoubles) return null;
  const bytes = new ArrayBuffer(16 * ring.length);
  const view = new DataView(bytes);
  for (let i = 0; i < ring.length; i++) if (!write(view, i * 16, ring[i])) return null;
  const slot = hit('polygon', at.x, at.y, 0, bytes);
  return slot === 0 ? true : slot === -1 ? false : null;
}

// Candidate arrays stay local to the current board, call and entity kind.
// A stale endpoint cannot be recovered from another kind with the same ID.
export function pickPosition<T extends TopologyVertex | TopologyEdge>(
  map: Map<string, T>, at: Point, radius: number, position: (item: T) => Point,
): T | null {
  if (!map.size || map.size * 2 > maxDoubles) return null;
  const bytes = new ArrayBuffer(16 * map.size);
  const view = new DataView(bytes);
  const candidates = new Array<T>(map.size);
  let slotCount = 0;
  for (const [key, item] of map) {
    if (!item || key !== item.id || !write(view, 16 * slotCount, position(item))) return null;
    candidates[slotCount++] = item;
  }
  const slot = hit('points', at.x, at.y, radius, bytes);
  return slot === null || slot < 0 ? null : candidates[slot] ?? null;
}

/** A release on overlapping marked targets must not choose either one. */
export function singleTarget<T extends Point>(candidates: readonly T[], at: Point, radius: number) {
  if (!candidates.length || candidates.length * 2 > maxDoubles) return null;
  const bytes = new ArrayBuffer(16 * candidates.length);
  const view = new DataView(bytes);
  for (let i = 0; i < candidates.length; i++) if (!write(view, i * 16, candidates[i])) return null;
  const slot = hit('single', at.x, at.y, radius, bytes);
  return slot === null || slot < 0 ? null : candidates[slot] ?? null;
}

export function pickCell({ cells, vertices }: GridTopology, at: Point, radius: number) {
  if (!cells.size || cells.size * 9 > maxDoubles) return null;
  const candidates = new Array<TopologyCell>(cells.size);
  let size = 3 * cells.size, slotCount = 0;
  for (const [key, cell] of cells) {
    if (!cell || key !== cell.id || !Array.isArray(cell.boundaryVertices) || cell.boundaryVertices.length < 3) return null;
    size += 2 * cell.boundaryVertices.length;
    if (size > maxDoubles) return null;
    candidates[slotCount++] = cell;
  }
  const bytes = new ArrayBuffer(8 * size);
  const view = new DataView(bytes);
  let offset = 0;
  for (const cell of candidates) {
    if (!write(view, offset, cell.center)) return null;
    view.setFloat64(offset + 16, cell.boundaryVertices.length, true);
    offset += 24;
    for (const id of cell.boundaryVertices) {
      const v = vertices.get(id);
      if (!v || v.id !== id || !write(view, offset, v.position)) return null;
      offset += 16;
    }
  }
  const slot = hit('cells', at.x, at.y, radius, bytes);
  return slot === null || slot < 0 ? null : candidates[slot] ?? null;
}

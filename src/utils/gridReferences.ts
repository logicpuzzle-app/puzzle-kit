import type { GridConfig } from '../types';
import { getCellIndexMap, getEdgeIndexMap, getVertexIndexMap } from './gridUtils';

type Index = { row: number; col: number; type?: 'h' | 'v' };
type Lookup = (r: number, c: number, direction?: 'h' | 'v') => string | undefined;
const reverse = new WeakMap<ReadonlyMap<string, Index>, Lookup>();

/** Invert the immutable legacy Grid format tables. The tables contain all
 * defined keys, including margins. Coordinates never become entity IDs. */
function lookup(source: ReadonlyMap<string, Index>): Lookup {
  const existing = reverse.get(source);
  if (existing) return existing;
  const keys = new Map<string, string | undefined>();
  const slot = (row: number, col: number, type?: 'h' | 'v') => JSON.stringify([row, col, type]);
  for (const [id, { row, col, type }] of source) {
    const at = slot(row, col, type);
    keys.set(at, keys.has(at) ? undefined : id);
  }
  const at: Lookup = (r, c, direction) =>
    Number.isInteger(r) && Number.isInteger(c) ? keys.get(slot(r, c, direction)) : undefined;
  reverse.set(source, at);
  return at;
}

export const gridCellAt = (grid: GridConfig, row: number, col: number) => lookup(getCellIndexMap(grid))(row, col);
export const gridVertexAt = (grid: GridConfig, row: number, col: number) => lookup(getVertexIndexMap(grid))(row, col);
export const gridEdgeAt = (grid: GridConfig, type: 'h' | 'v', row: number, col: number) =>
  lookup(getEdgeIndexMap(grid))(row, col, type);

/** Grid vertex and edge indexes start at the outer margin. Grid cell indexes
 * start at the playable area. A perimeter edge has no pair of cells. */
export function gridEndpoints(grid: GridConfig, edgeId: string, kind: 'cell' | 'vertex'): [string, string] | null {
  const edge = getEdgeIndexMap(grid).get(edgeId);
  if (!edge) return null;
  const { row, col, type } = edge;
  const h = type === 'h';
  const r = row - (grid.marginTop ?? 0), c = col - (grid.marginLeft ?? 0);
  const a = kind === 'vertex' ? gridVertexAt(grid, row, col) : gridCellAt(grid, h ? r-1 : r, h ? c : c-1);
  const b = kind === 'vertex' ? gridVertexAt(grid, h ? row : row+1, h ? col+1 : col) : gridCellAt(grid, r, c);
  return a === undefined || b === undefined ? null : [a, b];
}

/** A rectangular file or worker supplies positions. Resolve each within
 * the one target Grid, aborting the import if any slot is unavailable. */
export function gridSlots(grid: GridConfig) {
  function required(key: string | undefined): string {
    if (key === undefined) throw new Error('Position outside the target grid');
    return key;
  }
  return {
    cell: (r: number, c: number) => required(gridCellAt(grid, r, c)),
    vertex: (r: number, c: number) => required(gridVertexAt(grid, r, c)),
    edge: (kind: 'h' | 'v', r: number, c: number) => required(gridEdgeAt(grid, kind, r, c)),
  };
}

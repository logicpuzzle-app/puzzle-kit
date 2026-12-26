import { algorithm } from '../algorithms/runtime.js';
import type { GridConfig, LineDirection, LineGridPoint, Point } from '../types';
import { getCellIndexById, getEdgeIndexById, getVertexIndexById } from './gridUtils.js';
import { gridCellAt, gridEdgeAt, gridVertexAt } from './gridReferences.js';
import type { BoardPointRef, ResolvedBoardPoint } from './lineReferences';

type Site = { row: number; col: number; type: 'cell' | 'vertex' | 'edge-h' | 'edge-v' };
type Path = Array<[number, number]>;

export const directions = (allowed: readonly LineDirection[], half: boolean) => ({
  orthogonal: allowed.includes('orthogonal'), diagonal: allowed.includes('diagonal'), half,
});

/** A legacy Grid cell starts at the playable origin. The vertex and edge
 * tables start at the outer margin. Require a unique reverse lookup too. */
export function gridSite(grid: GridConfig, id: string, kind?: LineGridPoint): Site | null {
  const cell = (kind === undefined || kind === 'cell') && getCellIndexById(id, grid);
  const vertex = (kind === undefined || kind === 'vertex') && getVertexIndexById(id, grid);
  const edge = (kind === undefined || kind === 'edge') && getEdgeIndexById(id, grid);
  if ([cell, vertex, edge].filter(Boolean).length !== 1) return null;
  let site: Site;
  if (cell) site = { row: cell.row, col: cell.col, type: 'cell' };
  else {
    const point = vertex || edge;
    if (!point || edge && edge.type !== 'h' && edge.type !== 'v') return null;
    site = { row: point.row - (grid.marginTop ?? 0), col: point.col - (grid.marginLeft ?? 0),
      type: vertex ? 'vertex' : edge && edge.type === 'h' ? 'edge-h' : 'edge-v' };
  }
  return siteId(grid, site.row, site.col, site.type) === id ? site : null;
}

export function siteId(grid: GridConfig, row: number, col: number, kind: string) {
  const r = row + (grid.marginTop ?? 0), c = col + (grid.marginLeft ?? 0);
  switch (kind) {
    case 'cell': return gridCellAt(grid, row, col);
    case 'vertex': return gridVertexAt(grid, r, c);
    case 'edge-h': return gridEdgeAt(grid, 'h', r, c);
    case 'edge-v': return gridEdgeAt(grid, 'v', r, c);
  }
}

function request(from: Site, to: Site, allowed: LineDirection[], half: boolean) {
  return { from: [from.type, from.row, from.col], to: [to.type, to.row, to.col], directions: directions(allowed, half) };
}

export function gridHeading(from: Site, to: Site, allowed: LineDirection[]) {
  return algorithm<boolean>({ gridHeading: request(from, to, allowed, false) }) === true;
}

export function gridPath(grid: GridConfig, from: Site, to: Site, allowed: LineDirection[], half: boolean) {
  const path = algorithm<Path>({ gridPath: request(from, to, allowed, half) });
  if (!path?.length) return null;
  const ids = path.map(([r, c]) => siteId(grid, r, c, to.type));
  return ids.every((id): id is string => id !== undefined) ? ids : null;
}

/** Fallback for an off-axis drag between legacy vertices. Topology never
 * enters this adapter. Only positions inside the current table can return. */
export function snapVertices(grid: GridConfig, start: ResolvedBoardPoint, target: BoardPointRef,
  pointer: Point, allowed: LineDirection[]) {
  if (start.type !== 'vertex' || target.type !== 'vertex') return null;
  if (grid.gridType && grid.gridType !== 'square' && !allowed.includes('orthogonal')) return null;
  const a = getVertexIndexById(start.id, grid), b = getVertexIndexById(target.id, grid);
  if (!a || !b || gridVertexAt(grid, a.row, a.col) !== start.id || gridVertexAt(grid, b.row, b.col) !== target.id) return null;
  const { rows, cols, marginTop = 0, marginBottom = 0, marginLeft = 0, marginRight = 0 } = grid;
  const path = algorithm<Path>({ vertexSnap: {
    from: [a.row, a.col], to: [b.row, b.col], bounds: [rows + marginTop + marginBottom, cols + marginLeft + marginRight],
    delta: [pointer.x - start.position.x, pointer.y - start.position.y], directions: directions(allowed, false),
  } });
  if (!path?.length) return null;
  const result: BoardPointRef[] = [];
  for (const [row, col] of path) {
    const id = gridVertexAt(grid, row, col);
    if (id === undefined) return null;
    result.push({ id, type: 'vertex' });
  }
  return result;
}

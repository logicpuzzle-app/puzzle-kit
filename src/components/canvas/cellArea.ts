import type { Point } from '../../types';
import type { ResolveContext } from '../../utils/pointResolver';
import { getCellCenter, getCellIndexById } from '../../utils/gridUtils';
import { getCellPolygon } from '../../utils/topology/queries';
import { shapedVertices } from '../../algorithms/shapedDrawing';

export interface Area {
  center: Point;
  polygon?: Point[];
}

/** Resolve just the requested cell in the active reference mode. Never
 * connect the vertices on either side of a missing or repeated corner. */
export function cellArea(cellId: string, { grid, useTopology, topology }: ResolveContext): Area | null {
  if (useTopology) {
    const cell = topology?.cells.get(cellId);
    if (!topology || !cell || !Number.isFinite(cell.center?.x) || !Number.isFinite(cell.center.y)) return null;
    const polygon = getCellPolygon(topology, cellId);
    if (!polygon.length || new Set(cell.boundaryVertices).size !== polygon.length) return null;
    return { center: cell.center, polygon };
  }
  const index = getCellIndexById(cellId, grid);
  if (!index) return null;
  const { row, col } = index;
  const center = getCellCenter(row, col, grid);
  const shape = grid.gridType;
  // Grid.tsx renders the triangular pyramid only without a retained
  // topology. The editor's other pyramid layout uses rectangular cells.
  if (shape === 'hex' || shape === 'triangle' || (shape === 'pyramid' && !topology))
    return { center, polygon: shapedVertices(shape, row, col, grid) };
  return { center };
}

export function cellCursor(cellId: string | null, ctx: ResolveContext) {
  const area = cellId === null ? null : cellArea(cellId, ctx);
  if (!area) return { polygon: null, rect: null };
  if (area.polygon)
    return { polygon: area.polygon.map(p => p.x + ',' + p.y).join(' '), rect: null };
  const size = ctx.grid.cellSize;
  return { polygon: null, rect: { x: area.center.x - size/2, y: area.center.y - size/2, size } };
}

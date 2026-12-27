import { orderedTarget } from '../algorithms/grid';
import { gridCellAt, gridVertexAt, gridEdgeAt } from './gridReferences';
import type { ResolvedBoardPoint } from './lineReferences';
import type { Point, GridConfig, LineGridPoint } from '../types';
import type { GridTopology, TopologyCell } from './gridTopology';
import {
  findNearestCell,
  findNearestVertex,
  findNearestEdge,
  getCellCenter,
  getVertexPosition,
  getEdgePosition,
  isPointInGrid,
} from './gridUtils';
import {
  findNearestCellInTopology,
  findNearestVertexInTopology,
  findNearestEdgeInTopology,
} from './gridTopology';

export type ResolveContext = {
  grid: GridConfig;
  useTopology: boolean;
  topology: GridTopology | null;
};

export type ResolveOptions = {
  allowOutboard?: boolean;
  maxDistance?: number;
};

/**
 * Fallback snap radius used when a point lies inside the topology bounding box but
 * outside every cell polygon (outer padding, void holes, ragged tiling borders).
 *
 * Without a bound, the nearest-cell lookup would snap such a point to an arbitrarily
 * distant cell, so clicking the grey area around the board would edit the board.
 * Points that are genuinely inside a cell are matched by polygon containment and are
 * unaffected by this radius.
 */
const CELL_SNAP_RADIUS_RATIO = 0.5;

export interface ResolvedCell {
  cellId: string;
  row?: number;
  col?: number;
  center?: Point;
  outboard?: boolean;
}

export interface TargetResult {
  id: string;
  type: 'cell' | 'vertex' | 'edge';
  distance: number;
  position: Point;
}

function getTopologyRowCol(cell: TopologyCell): { row?: number; col?: number } {
  const index = cell.index;
  const row = index && index[0] != null ? index[0] : cell.row;
  const col = index && index[1] != null ? index[1] : cell.col;
  return { row: row ?? undefined, col: col ?? undefined };
}

export function isPointInBounds(point: Point, ctx: ResolveContext): boolean {
  const { grid, useTopology, topology } = ctx;
  if (useTopology && !topology) return false;
  if (useTopology && topology) {
    const { bounds } = topology;
    return (
      point.x >= bounds.minX &&
      point.x <= bounds.maxX &&
      point.y >= bounds.minY &&
      point.y <= bounds.maxY
    );
  }
  return isPointInGrid(point, grid);
}

export function resolveCell(point: Point, ctx: ResolveContext, options: ResolveOptions = {}): ResolvedCell | null {
  return isPointInBounds(point, ctx) ? cellInBounds(point, ctx, options) : null;
}

function cellInBounds(point: Point, ctx: ResolveContext, options: ResolveOptions): ResolvedCell | null {
  const { grid, useTopology, topology } = ctx;
  const allowOutboard = options.allowOutboard ?? false;
  if (useTopology && topology) {
    const snapRadius = options.maxDistance ?? grid.cellSize * CELL_SNAP_RADIUS_RATIO;
    const topoCell = findNearestCellInTopology(topology, point, snapRadius);
    if (!topoCell) return null;
    if (topoCell.outboard && !allowOutboard) return null;
    const { row, col } = getTopologyRowCol(topoCell);
    return {
      cellId: topoCell.id,
      row,
      col,
      center: topoCell.center,
      outboard: topoCell.outboard,
    };
  }

  const cell = findNearestCell(point, grid, allowOutboard);
  if (!cell) return null;
  const cellId = gridCellAt(grid, cell.row, cell.col);
  if (cellId === undefined) return null;
  return {
    cellId,
    row: cell.row,
    col: cell.col,
    center: getCellCenter(cell.row, cell.col, grid),
  };
}

export function resolveVertex(point: Point, ctx: ResolveContext, options: ResolveOptions = {}): TargetResult | null {
  return resolveTarget(point, ctx, ['vertex'], options);
}

// Vertex clues straddle the frame, including its outside half. Limit the
// snap to the mark, even inside the board. Other tools keep their old bounds.
export function resolveVertexClue(point: Point, ctx: ResolveContext): TargetResult | null {
  if (ctx.useTopology && !ctx.topology) return null;
  const radius = ctx.grid.cellSize * 0.35;
  if (!(radius > 0) || ![point.x, point.y, radius].every(Number.isFinite)) return null;
  // The grid and topology queries already reject tied picks. The topology
  // adapter also checks every key against the vertex it projects.
  return targetAt(point, ctx, ['vertex'], { maxDistance: radius });
}

// Keep the candidate kind attached even when a vertex and a cell
// have the same opaque ID. An unresolved winner must never be replaced
// with a runner-up from another collection.
type Candidate = { id: string | undefined; position: Point; type: LineGridPoint };

function nearestSite(point: Point, ctx: ResolveContext, kind: 'vertex' | 'edge', radius: number): Candidate | null {
  const { grid, useTopology, topology } = ctx;
  if (useTopology) {
    if (!topology) return null;
    if (kind === 'vertex') {
      const vertex = findNearestVertexInTopology(topology, point);
      return vertex && { id: vertex.id, type: kind, position: vertex.position };
    }
    const edge = findNearestEdgeInTopology(topology, point);
    return edge && { id: edge.id, type: kind, position: edge.midpoint };
  }
  if (kind === 'vertex') {
    const vertex = findNearestVertex(point, grid, radius);
    return vertex && {
      id: gridVertexAt(grid, vertex.row, vertex.col), type: kind,
      position: getVertexPosition(vertex.row, vertex.col, grid),
    };
  }
  const edge = findNearestEdge(point, grid, radius);
  return edge && {
    id: gridEdgeAt(grid, edge.type, edge.row, edge.col), type: kind,
    position: getEdgePosition(edge.type, edge.row, edge.col, grid),
  };
}

export function resolveEdge(point: Point, ctx: ResolveContext, options: ResolveOptions = {}): TargetResult | null {
  return resolveTarget(point, ctx, ['edge'], options);
}

/** A mark on a frame edge also covers the outer half of the stroke. Only
 * accept an unambiguous edge midpoint close to the pointer. */
export function resolveEdgeClue(point: Point, ctx: ResolveContext): TargetResult | null {
  if (ctx.useTopology && !ctx.topology) return null;
  const radius = ctx.grid.cellSize * 0.35;
  if (!(radius > 0) || ![point.x, point.y, radius].every(Number.isFinite)) return null;
  return targetAt(point, ctx, ['edge'], { maxDistance: radius });
}

export function resolveTarget(
  point: Point,
  ctx: ResolveContext,
  targetTypes: Array<'cell' | 'vertex' | 'edge'>,
  options: ResolveOptions = {}
): TargetResult | null {
  return isPointInBounds(point, ctx) ? targetAt(point, ctx, targetTypes, options) : null;
}

function targetAt(
  point: Point, ctx: ResolveContext, types: readonly LineGridPoint[], options: ResolveOptions,
): TargetResult | null {
  // A containing cell can be selected anywhere in its polygon. A radius
  // on a topology site includes its boundary. Grid sites check their own
  // radius inside the lattice query, before applying the stored position.
  const limit = ctx.useTopology ? options.maxDistance ?? Infinity : Infinity;
  const separate = limit !== Infinity && types.includes('cell');
  const candidates: ResolvedBoardPoint[] = [];
  for (let i = 0; i < types.length; i++) {
    const type = types[i];
    if (types.indexOf(type) !== i) continue;
    if (type === 'cell') {
      const cell = cellInBounds(point, ctx, options);
      if (cell?.center) candidates.push({ id: cell.cellId, type, position: cell.center });
    } else if (type === 'edge' || type === 'vertex') {
      const site = nearestSite(point, ctx, type, options.maxDistance ?? ctx.grid.cellSize * 0.6);
      if (!site || site.id === undefined) continue;
      if (separate && !orderedTarget(point, [site], limit, 'inclusive')) continue;
      candidates.push({ id: site.id, type, position: site.position });
    }
  }
  const selected = orderedTarget(point, candidates, separate ? Infinity : limit, 'inclusive');
  return selected && { ...selected.target, distance: selected.distance };
}

export function resolveGridPoint(
  point: Point,
  ctx: ResolveContext,
  allowedTypes: LineGridPoint[],
  halfMode: boolean = false,
  options: ResolveOptions = {}
): ResolvedBoardPoint | null {
  if (!isPointInBounds(point, ctx)) return null;
  const { grid, useTopology, topology } = ctx;
  const { allowOutboard = false, maxDistance } = options;
  const candidates: Candidate[] = [];
  // Line input always gives the cell priority over a vertex, then an
  // edge. Unlike resolveTarget, it has one strict radius across all kinds.
  if (allowedTypes.includes('cell')) {
    if (useTopology && topology) {
      const cell = findNearestCellInTopology(topology, point);
      if (cell && (!cell.outboard || allowOutboard))
        candidates.push({ id: cell.id, type: 'cell', position: cell.center });
    } else {
      const cell = findNearestCell(point, grid, allowOutboard);
      if (cell) candidates.push({
        id: gridCellAt(grid, cell.row, cell.col), type: 'cell',
        position: getCellCenter(cell.row, cell.col, grid),
      });
    }
  }
  for (const kind of ['vertex', 'edge'] as const) {
    if (!allowedTypes.includes(kind)) continue;
    const site = nearestSite(point, ctx, kind, Infinity);
    if (site) candidates.push(site);
  }
  const single = allowedTypes.length === 1 && allowedTypes[0] !== 'edge';
  const mode = maxDistance !== undefined ? 'exclusive' : single ? 'single' : halfMode ? 'half' : 'mixed';
  const best = orderedTarget(point, candidates, maxDistance ?? grid.cellSize, mode)?.target;
  return best?.id === undefined ? null : { id: best.id, type: best.type, position: best.position };
}

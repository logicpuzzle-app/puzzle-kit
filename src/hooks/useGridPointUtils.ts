import { gridHeading, gridPath, gridSite, siteId } from '../utils/gridPath';
import { useCallback } from 'react';
import type { Point, LineGridPoint, LineDirection, GridConfig } from '../types';
import { usePuzzleStore } from '../store/puzzleStoreContext';
import { resolveGridPoint, type ResolveOptions } from '../utils/pointResolver';
import { resolveTopologyPointPath } from '../utils/topologyPath';
import { resolveBoardPoint, type BoardPointRef, type ResolvedBoardPoint } from '../utils/lineReferences';

/**
 * Hook providing grid point utilities for line/edge tools
 */
export function useGridPointUtils(grid: GridConfig) {
  const { useTopology, topology } = usePuzzleStore();
  /**
   * Find the nearest grid point based on allowed grid point types
   * Returns the resolved ID, kind and position, or null
   */
  const findNearestGridPoint = useCallback(
    (
      point: Point,
      allowedTypes: LineGridPoint[],
      halfMode: boolean = false,
      options: ResolveOptions = {}
    ): ResolvedBoardPoint | null => {
      return resolveGridPoint(
        point,
        { grid, useTopology, topology },
        allowedTypes,
        halfMode,
        options
      );
    },
    [grid, useTopology, topology]
  );

  const lookupPoint = useCallback((id: string) => useTopology ? null : gridSite(grid, id), [grid, useTopology]);
  const lookupId = useCallback((row: number, col: number, type: string) =>
    useTopology ? undefined : siteId(grid, row, col, type), [grid, useTopology]);

  /**
   * Check if a line between two points is allowed based on direction settings
   */
  const isLineDirectionAllowed = useCallback(
    (fromId: string, toId: string, allowedDirections: LineDirection[]): boolean => {
      const from = lookupPoint(fromId);
      const to = lookupPoint(toId);
      if (useTopology) {
        if (!topology) return false;
        const ctx = { grid, topology, useTopology };
        const a = resolveBoardPoint(fromId, undefined, ctx), b = resolveBoardPoint(toId, undefined, ctx);
        return !!a && !!b && resolveTopologyPointPath(topology, a, b, allowedDirections, false) !== null;
      }
      return !!from && !!to && gridHeading(from, to, allowedDirections);
    },
    [lookupPoint, grid, topology, useTopology]
  );

  /**
   * Get intermediate points between two points for line interpolation
   * Returns array of point IDs including start (excluded) and end (included)
   * Returns null if path is not possible with given directions
   *
   * @param halfMode - If true, allows lines between different grid point types:
   *   - Cell + Edge (Orthogonal): center to edge
   *   - Vertex + Edge (Orthogonal): vertex to edge
   *   - Cell + Vertex (Diagonal): center to vertex
   *   - Edge-h + Edge-v (Diagonal): horizontal edge to vertical edge
   */
  const getInterpolatedPath = useCallback(
    (fromId: string, toId: string, allowedDirections: LineDirection[], halfMode: boolean = false): string[] | null => {
      if (useTopology) {
        if (!topology) return null;
        const ctx = { grid, topology, useTopology };
        const a = resolveBoardPoint(fromId, undefined, ctx), b = resolveBoardPoint(toId, undefined, ctx);
        return a && b ? resolveTopologyPointPath(topology, a, b, allowedDirections, halfMode)?.map(p => p.id) ?? null : null;
      }
      const from = lookupPoint(fromId), to = lookupPoint(toId);
      return from && to ? gridPath(grid, from, to, allowedDirections, halfMode) : null;
    },
    [lookupPoint, useTopology, topology, grid]
  );

  const getInterpolatedPointPath = useCallback((from: BoardPointRef, to: BoardPointRef, directions: LineDirection[], halfMode = false): BoardPointRef[] | null => {
    if (useTopology) return topology ? resolveTopologyPointPath(topology, from, to, directions, halfMode) : null;
    const ctx = { grid, topology, useTopology };
    const a = gridSite(grid, from.id, from.type), b = gridSite(grid, to.id, to.type);
    const ids = a && b && gridPath(grid, a, b, directions, halfMode);
    if (!ids) return null;
    const points = ids.map(id => resolveBoardPoint(id, to.type, ctx));
    return points.every((p): p is ResolvedBoardPoint => p !== null) ? points : null;
  }, [grid, topology, useTopology]);

  return {
    findNearestGridPoint,
    parsePointId: lookupPoint,
    buildPointId: lookupId,
    isLineDirectionAllowed,
    getInterpolatedPath,
    getInterpolatedPointPath,
  };
}

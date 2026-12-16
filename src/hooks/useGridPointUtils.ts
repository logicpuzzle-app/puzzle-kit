import { gridCellAt, gridVertexAt, gridEdgeAt } from '../utils/gridReferences';
import { useCallback } from 'react';
import { getCellIndexById, getEdgeIndexById, getVertexIndexById } from '../utils/gridUtils';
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

  // Normalize the Grid format's outer vertex / edge origin to the playable
  // cell origin for half-segment adjacency. Topology has a separate path API.
  const lookupPoint = useCallback((id: string) => {
    if (useTopology) return null;
    const cell = getCellIndexById(id, grid), vertex = getVertexIndexById(id, grid), edge = getEdgeIndexById(id, grid);
    if ([cell, vertex, edge].filter(Boolean).length !== 1) return null;
    if (cell) return { ...cell, type: 'cell' };
    const point = vertex ?? edge;
    if (!point) return null;
    return { row: point.row - (grid.marginTop ?? 0), col: point.col - (grid.marginLeft ?? 0),
      type: vertex ? 'vertex' : edge?.type === 'h' ? 'edge-h' : 'edge-v' };
  }, [grid, useTopology]);

  const lookupId = useCallback((row: number, col: number, type: string) => {
    if (useTopology) return undefined;
    const r = row + (grid.marginTop ?? 0), c = col + (grid.marginLeft ?? 0);
    switch (type) {
      case 'cell': return gridCellAt(grid, row, col);
      case 'vertex': return gridVertexAt(grid, r, c);
      case 'edge-h': return gridEdgeAt(grid, 'h', r, c);
      case 'edge-v': return gridEdgeAt(grid, 'v', r, c);
    }
  }, [grid, useTopology]);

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
      if (!from || !to) return false;

      const dRow = Math.abs(to.row - from.row);
      const dCol = Math.abs(to.col - from.col);

      // Orthogonal: one of dRow or dCol is 0
      const isOrthogonal = dRow === 0 || dCol === 0;
      // Diagonal: dRow === dCol and both > 0
      const isDiagonal = dRow === dCol && dRow > 0;

      if (isOrthogonal && allowedDirections.includes('orthogonal')) return true;
      if (isDiagonal && allowedDirections.includes('diagonal')) return true;

      // If neither strictly orthogonal nor diagonal, check if at least one is allowed
      // For mixed cases (like 2,1 knight moves), allow if both directions are enabled
      if (!isOrthogonal && !isDiagonal) {
        return allowedDirections.includes('orthogonal') && allowedDirections.includes('diagonal');
      }

      return false;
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
      if (!from || !to) return null;

      const fromIsCell = from.type === 'cell';
      const toIsCell = to.type === 'cell';
      const fromIsVertex = from.type === 'vertex';
      const toIsVertex = to.type === 'vertex';
      const fromIsEdgeH = from.type === 'edge-h';
      const toIsEdgeH = to.type === 'edge-h';
      const fromIsEdgeV = from.type === 'edge-v';
      const toIsEdgeV = to.type === 'edge-v';
      const fromIsEdge = fromIsEdgeH || fromIsEdgeV;
      const toIsEdge = toIsEdgeH || toIsEdgeV;

      // Half mode handling for different point type combinations
      if (halfMode) {
        // 1. Cell + Edge (Orthogonal): center to edge
        if ((fromIsCell && toIsEdge) || (fromIsEdge && toIsCell)) {
          if (!allowedDirections.includes('orthogonal')) return null;

          const cellPt = fromIsCell ? from : to;
          const edgePt = fromIsCell ? to : from;

          let isAdjacent = false;
          if (edgePt.type === 'edge-h') {
            // edge-h at (r, c) is adjacent to cell (r-1, c) [below] and cell (r, c) [above]
            isAdjacent = (
              (edgePt.row === cellPt.row && edgePt.col === cellPt.col) ||     // top edge of cell
              (edgePt.row === cellPt.row + 1 && edgePt.col === cellPt.col)    // bottom edge of cell
            );
          } else if (edgePt.type === 'edge-v') {
            // edge-v at (r, c) is adjacent to cell (r, c-1) [right] and cell (r, c) [left]
            isAdjacent = (
              (edgePt.row === cellPt.row && edgePt.col === cellPt.col) ||     // left edge of cell
              (edgePt.row === cellPt.row && edgePt.col === cellPt.col + 1)    // right edge of cell
            );
          }

          if (isAdjacent) return [toId];
          return null;
        }

        // 2. Vertex + Edge (Orthogonal): vertex to edge
        if ((fromIsVertex && toIsEdge) || (fromIsEdge && toIsVertex)) {
          if (!allowedDirections.includes('orthogonal')) return null;

          const vertexPt = fromIsVertex ? from : to;
          const edgePt = fromIsVertex ? to : from;

          let isAdjacent = false;
          if (edgePt.type === 'edge-h') {
            // edge-h at (r, c) is adjacent to vertex (r, c) [left] and vertex (r, c+1) [right]
            isAdjacent = (
              (edgePt.row === vertexPt.row && edgePt.col === vertexPt.col) ||     // left vertex
              (edgePt.row === vertexPt.row && edgePt.col === vertexPt.col - 1)    // right vertex
            );
          } else if (edgePt.type === 'edge-v') {
            // edge-v at (r, c) is adjacent to vertex (r, c) [top] and vertex (r+1, c) [bottom]
            isAdjacent = (
              (edgePt.row === vertexPt.row && edgePt.col === vertexPt.col) ||     // top vertex
              (edgePt.row === vertexPt.row - 1 && edgePt.col === vertexPt.col)    // bottom vertex
            );
          }

          if (isAdjacent) return [toId];
          return null;
        }

        // 3. Cell + Vertex (Diagonal): center to vertex
        if ((fromIsCell && toIsVertex) || (fromIsVertex && toIsCell)) {
          if (!allowedDirections.includes('diagonal')) return null;

          const cellPt = fromIsCell ? from : to;
          const vertexPt = fromIsCell ? to : from;

          // vertex (r, c) is diagonally adjacent to cells:
          // (r-1, c-1) [top-left], (r-1, c) [top-right], (r, c-1) [bottom-left], (r, c) [bottom-right]
          const isAdjacent = (
            (vertexPt.row === cellPt.row && vertexPt.col === cellPt.col) ||         // bottom-right vertex
            (vertexPt.row === cellPt.row && vertexPt.col === cellPt.col + 1) ||     // bottom-left vertex
            (vertexPt.row === cellPt.row + 1 && vertexPt.col === cellPt.col) ||     // top-right vertex
            (vertexPt.row === cellPt.row + 1 && vertexPt.col === cellPt.col + 1)    // top-left vertex
          );

          if (isAdjacent) return [toId];
          return null;
        }

        // 4. Edge-h + Edge-v (Diagonal): horizontal edge to vertical edge
        if ((fromIsEdgeH && toIsEdgeV) || (fromIsEdgeV && toIsEdgeH)) {
          if (!allowedDirections.includes('diagonal')) return null;

          const edgeH = fromIsEdgeH ? from : to;
          const edgeV = fromIsEdgeH ? to : from;

          // edge-h at (r, c) is diagonally adjacent to edge-v at:
          // (r-1, c) [top-left], (r-1, c+1) [top-right], (r, c) [bottom-left], (r, c+1) [bottom-right]
          const isAdjacent = (
            (edgeV.row === edgeH.row - 1 && edgeV.col === edgeH.col) ||     // top-left
            (edgeV.row === edgeH.row - 1 && edgeV.col === edgeH.col + 1) || // top-right
            (edgeV.row === edgeH.row && edgeV.col === edgeH.col) ||         // bottom-left
            (edgeV.row === edgeH.row && edgeV.col === edgeH.col + 1)        // bottom-right
          );

          if (isAdjacent) return [toId];
          return null;
        }
      }

      // For same-type connections or non-half mode
      // Check if types are compatible (same type only)
      if (from.type !== to.type) {
        return null; // Different point types without half mode, can't interpolate
      }

      const dRow = to.row - from.row;
      const dCol = to.col - from.col;
      const absDRow = Math.abs(dRow);
      const absDCol = Math.abs(dCol);

      // Same type handling
      if (from.type === to.type) {
        // Already adjacent (distance 1), just return the end point
        if ((absDRow === 1 && absDCol === 0) || (absDRow === 0 && absDCol === 1)) {
          if (allowedDirections.includes('orthogonal')) return [toId];
          return null;
        }
        if (absDRow === 1 && absDCol === 1) {
          if (allowedDirections.includes('diagonal')) return [toId];
          return null;
        }

        // Orthogonal path (straight line)
        if (absDRow === 0 && absDCol > 0 && allowedDirections.includes('orthogonal')) {
          const path: string[] = [];
          const step = dCol > 0 ? 1 : -1;
          for (let c = from.col + step; ; c += step) {
            const id = lookupId(from.row, c, from.type);
            if (id === undefined) return null;
            path.push(id);
            if (c === to.col) break;
          }
          return path;
        }
        if (absDCol === 0 && absDRow > 0 && allowedDirections.includes('orthogonal')) {
          const path: string[] = [];
          const step = dRow > 0 ? 1 : -1;
          for (let r = from.row + step; ; r += step) {
            const id = lookupId(r, from.col, from.type);
            if (id === undefined) return null;
            path.push(id);
            if (r === to.row) break;
          }
          return path;
        }

        // Diagonal path (45 degree line) - same type
        if (absDRow === absDCol && absDRow > 0 && allowedDirections.includes('diagonal')) {
          const path: string[] = [];
          const stepR = dRow > 0 ? 1 : -1;
          const stepC = dCol > 0 ? 1 : -1;
          let r = from.row + stepR;
          let c = from.col + stepC;
          while (true) {
            const id = lookupId(r, c, from.type);
            if (id === undefined) return null;
            path.push(id);
            if (r === to.row && c === to.col) break;
            r += stepR;
            c += stepC;
          }
          return path;
        }
      }

      // Not a valid path
      return null;
    },
    [lookupPoint, lookupId, useTopology, topology, grid]
  );

  const getInterpolatedPointPath = useCallback((from: BoardPointRef, to: BoardPointRef, directions: LineDirection[], halfMode = false): BoardPointRef[] | null => {
    if (useTopology) return topology ? resolveTopologyPointPath(topology, from, to, directions, halfMode) : null;
    const ctx = { grid, topology, useTopology };
    if (!resolveBoardPoint(from.id, from.type, ctx) || !resolveBoardPoint(to.id, to.type, ctx)) return null;
    const ids = getInterpolatedPath(from.id, to.id, directions, halfMode);
    if (!ids) return null;
    const points = ids.map(id => resolveBoardPoint(id, undefined, ctx));
    return points.every((p): p is ResolvedBoardPoint => p !== null) ? points : null;
  }, [grid, topology, useTopology, getInterpolatedPath]);

  return {
    findNearestGridPoint,
    parsePointId: lookupPoint,
    buildPointId: lookupId,
    isLineDirectionAllowed,
    getInterpolatedPath,
    getInterpolatedPointPath,
  };
}

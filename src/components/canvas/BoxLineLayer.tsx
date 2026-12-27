import { drawsRetainedCells, retainedCell } from '../../utils/retainedCell';
import React, { useMemo } from 'react';
import { useCanvasRenderState } from '../../hooks/useCanvasRenderState';
import { getCellCenter, getCellIndexById } from '../../utils/gridUtils';
import type { BoxLineElement, DataLayerType } from '../../types';
import { getCellPolygon } from '../../utils/topology/queries';

interface BoxLineLayerProps {
  layer: DataLayerType;
}

type Point = { x: number; y: number };

/**
 * Scale a polygon's vertices around a center point
 */
function scalePolygon(polygon: Point[], center: Point, scale: number): Point[] {
  return polygon.map(p => ({
    x: center.x + (p.x - center.x) * scale,
    y: center.y + (p.y - center.y) * scale,
  }));
}

/**
 * Find the shared edge vertices between two polygons (scaled)
 * Returns the 4 points forming the connection polygon:
 * [curr_v1, curr_v2, next_v2, next_v1] (counterclockwise)
 */
function findConnectionPolygon(
  currPolygon: Point[],
  nextPolygon: Point[],
  currCenter: Point,
  nextCenter: Point,
  scale: number
): Point[] | null {
  const currScaled = scalePolygon(currPolygon, currCenter, scale);
  const nextScaled = scalePolygon(nextPolygon, nextCenter, scale);

  // Find the two vertices of currPolygon closest to nextCenter
  const currWithDist = currScaled.map((p, i) => ({
    point: p,
    origPoint: currPolygon[i],
    dist: Math.hypot(p.x - nextCenter.x, p.y - nextCenter.y),
  }));
  currWithDist.sort((a, b) => a.dist - b.dist);
  const currClosest = currWithDist.slice(0, 2);

  // Find the two vertices of nextPolygon closest to currCenter
  const nextWithDist = nextScaled.map((p, i) => ({
    point: p,
    origPoint: nextPolygon[i],
    dist: Math.hypot(p.x - currCenter.x, p.y - currCenter.y),
  }));
  nextWithDist.sort((a, b) => a.dist - b.dist);
  const nextClosest = nextWithDist.slice(0, 2);

  // Order points to form a proper quadrilateral
  // Sort curr points by angle from center to next center
  const angle = Math.atan2(nextCenter.y - currCenter.y, nextCenter.x - currCenter.x);
  const perpAngle = angle + Math.PI / 2;

  const sortByPerp = (a: Point, b: Point) => {
    const aDot = (a.x - currCenter.x) * Math.cos(perpAngle) + (a.y - currCenter.y) * Math.sin(perpAngle);
    const bDot = (b.x - currCenter.x) * Math.cos(perpAngle) + (b.y - currCenter.y) * Math.sin(perpAngle);
    return aDot - bDot;
  };

  const currSorted = [...currClosest].sort((a, b) => sortByPerp(a.point, b.point));
  const nextSorted = [...nextClosest].sort((a, b) => sortByPerp(a.point, b.point));

  // Form polygon: curr1, curr2, next2, next1
  return [
    currSorted[0].point,
    currSorted[1].point,
    nextSorted[1].point,
    nextSorted[0].point,
  ];
}

/**
 * Get default square polygon for a cell
 */
function getSquarePolygon(center: Point, cellSize: number): Point[] {
  const half = cellSize / 2;
  return [
    { x: center.x - half, y: center.y - half },
    { x: center.x + half, y: center.y - half },
    { x: center.x + half, y: center.y + half },
    { x: center.x - half, y: center.y + half },
  ];
}

/**
 * BoxLineLayer renders BoxLine elements - hybrid of filled cell and connecting line
 * Used for Snake, Object Placement, Patrol puzzles
 * Each cell is filled at 90% size, with connections as polygons connecting shared edge vertices
 */
export const BoxLineLayer: React.FC<BoxLineLayerProps> = ({ layer }) => {
  const { grid, puzzle, showProblemLayer, showAnswerLayer, useTopology, topology } = useCanvasRenderState();

  const boxLinesData = puzzle[layer].boxLines;
  const { cellSize } = grid;

  const isVisible =
    (layer === 'problem' && showProblemLayer) ||
    (layer === 'answer' && showAnswerLayer);

  const SCALE = 0.9;

  const boxLines = useMemo(() => {
    if (!isVisible) return null;

    return Object.values(boxLinesData ?? {}).map((boxLine: BoxLineElement) => {
      const elements: React.ReactNode[] = [];
      const cells = boxLine.cells;
      const context = { grid, useTopology, topology };
      const retained = drawsRetainedCells(context);

      // Build all cell positions with their polygons
      const positions = cells.map((cellId) => {
        if (retained) {
          const cell = retainedCell(cellId, context);
          if (!topology || !cell) return null;
          const polygon = getCellPolygon(topology, cell.id);
          return polygon.length ? { cellId: cell.id, center: cell.center, polygon } : null;
        }

        const index = getCellIndexById(cellId, grid);
        if (!index) return null;
        const center = getCellCenter(index.row, index.col, grid);
        return {
          cellId,
          index,
          center,
          polygon: getSquarePolygon(center, cellSize),
        };
      }).filter(Boolean) as (
        | { cellId: string; center: Point; polygon: Point[] }
        | { cellId: string; index: { row: number; col: number }; center: Point; polygon: Point[] }
      )[];

      if (positions.length !== cells.length) return null;

      // Draw connections between adjacent cells first (so boxes overlay them)
      for (let i = 0; i < positions.length - 1; i++) {
        const curr = positions[i];
        const next = positions[i + 1];

        const isAdjacent = (() => {
          if (retained && topology) {
            const currCell = topology.cells.get(curr.cellId);
            return currCell?.adjacentCells.includes(next.cellId) ?? false;
          }
          if ('index' in curr && 'index' in next) {
            const rowDiff = Math.abs(next.index.row - curr.index.row);
            const colDiff = Math.abs(next.index.col - curr.index.col);
            return (rowDiff === 1 && colDiff === 0) || (rowDiff === 0 && colDiff === 1);
          }
          return false;
        })();

        if (isAdjacent) {
          // Find the connection polygon using shared edge vertices
          const connPolygon = findConnectionPolygon(
            curr.polygon,
            next.polygon,
            curr.center,
            next.center,
            SCALE
          );

          if (connPolygon) {
            elements.push(
              <polygon
                key={`${boxLine.id}-conn-${i}`}
                points={connPolygon.map(p => `${p.x},${p.y}`).join(' ')}
                fill={boxLine.color}
              />
            );
          }
        }
      }

      // Draw scaled polygons for each cell
      positions.forEach((pos, idx) => {
        const scaledPoints = scalePolygon(pos.polygon, pos.center, SCALE);
        elements.push(
          <polygon
            key={`${boxLine.id}-box-${idx}`}
            points={scaledPoints.map(p => `${p.x},${p.y}`).join(' ')}
            fill={boxLine.color}
          />
        );
      });

      return (
        <g key={boxLine.id}>
          {elements}
        </g>
      );
    });
  }, [boxLinesData, isVisible, grid, cellSize, useTopology, topology]);

  if (!isVisible) return null;

  return <g className={`boxline-layer-${layer}`}>{boxLines}</g>;
};

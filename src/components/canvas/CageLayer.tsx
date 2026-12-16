/**
 * Cage Layer Component
 *
 * Renders Penpa-compatible cage regions (killer cages, etc.).
 * Cages are groups of cells with dashed boundaries and optional labels.
 */

import React, { useMemo } from 'react';
import { useCanvasRenderState } from '../../hooks/useCanvasRenderState';
import { getPenpaColor } from '../../types/penpaElements';
import type { GridPoints } from '../../types/point';
import { PointType } from '../../types/point';
import { CageRenderer } from './SpecialLayer';
import { getCellIndexById } from '../../utils/gridUtils';

interface CageLayerProps {
  gridPoints?: GridPoints;
  layer?: 'problem' | 'answer';
}

/**
 * Calculate cage boundary using cell geometry
 */
function calculateSimpleCageBoundary(
  cellIndices: number[],
  gridPoints: GridPoints,
  cellSize: number,
  inset: number = 4
): string {
  if (cellIndices.length === 0) return '';

  const cellSet = new Set(cellIndices);
  const pathParts: string[] = [];

  for (const cellIdx of cellIndices) {
    const cell = gridPoints.points[cellIdx];
    if (!cell || cell.type !== PointType.CELL) continue;

    const cx = cell.x;
    const cy = cell.y;
    const half = cellSize / 2 - inset;

    // Check each direction for neighbors
    const adjacent = cell.adjacent || [];

    // Top edge
    const hasTopNeighbor = adjacent.some((adj) => {
      const adjCell = gridPoints.points[adj];
      return adjCell && cellSet.has(adj) && adjCell.y < cy;
    });

    // Right edge
    const hasRightNeighbor = adjacent.some((adj) => {
      const adjCell = gridPoints.points[adj];
      return adjCell && cellSet.has(adj) && adjCell.x > cx;
    });

    // Bottom edge
    const hasBottomNeighbor = adjacent.some((adj) => {
      const adjCell = gridPoints.points[adj];
      return adjCell && cellSet.has(adj) && adjCell.y > cy;
    });

    // Left edge
    const hasLeftNeighbor = adjacent.some((adj) => {
      const adjCell = gridPoints.points[adj];
      return adjCell && cellSet.has(adj) && adjCell.x < cx;
    });

    // Draw edges that don't have cage neighbors
    if (!hasTopNeighbor) {
      pathParts.push(`M ${cx - half} ${cy - half} L ${cx + half} ${cy - half}`);
    }
    if (!hasRightNeighbor) {
      pathParts.push(`M ${cx + half} ${cy - half} L ${cx + half} ${cy + half}`);
    }
    if (!hasBottomNeighbor) {
      pathParts.push(`M ${cx + half} ${cy + half} L ${cx - half} ${cy + half}`);
    }
    if (!hasLeftNeighbor) {
      pathParts.push(`M ${cx - half} ${cy + half} L ${cx - half} ${cy - half}`);
    }
  }

  return pathParts.join(' ');
}

/**
 * Get the top-left cell position for cage label
 */
function getCageLabelPosition(
  cellIndices: number[],
  gridPoints: GridPoints,
  cellSize: number
): { x: number; y: number } | null {
  if (cellIndices.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;

  for (const cellIdx of cellIndices) {
    const cell = gridPoints.points[cellIdx];
    if (!cell) continue;

    if (cell.y < minY || (cell.y === minY && cell.x < minX)) {
      minX = cell.x;
      minY = cell.y;
    }
  }

  if (!isFinite(minX) || !isFinite(minY)) return null;

  // Position label in top-left corner of top-left cell
  return {
    x: minX - cellSize / 2 + 4,
    y: minY - cellSize / 2 + 12,
  };
}

/**
 * Render a single cage
 */
const CageElement: React.FC<{
  id: string;
  path: string;
  label?: string;
  labelPos?: { x: number; y: number } | null;
  style: 'dashed' | 'solid' | 'dotted';
  color: string;
}> = ({ id, path, label, labelPos, style, color }) => {
  let strokeDasharray = '4,4';
  if (style === 'solid') {
    strokeDasharray = '';
  } else if (style === 'dotted') {
    strokeDasharray = '2,2';
  }

  return (
    <g className={`cage cage-${id}`}>
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeDasharray={strokeDasharray}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {label && labelPos && (
        <text
          x={labelPos.x}
          y={labelPos.y}
          fontSize={10}
          fontFamily="Helvetica, Verdana, Arial, sans-serif"
          fill={color}
        >
          {label}
        </text>
      )}
    </g>
  );
};

/**
 * Cage Layer - renders all cage regions
 */
export const CageLayer: React.FC<CageLayerProps> = ({
  gridPoints,
  layer = 'problem',
}) => {
  const { puzzle, grid, useTopology, topology } = useCanvasRenderState();

  const cages = useMemo(() => {
    if (useTopology || !gridPoints) return [];
    const positions = new Map<string, number | null>();
    for (const slot of gridPoints.centerList) {
      const pt = gridPoints.points[slot];
      if (pt?.type !== PointType.CELL || !pt.index) continue;
      const key = JSON.stringify(pt.index);
      positions.set(key, positions.has(key) ? null : slot);
    }

    const puzzleLayer = layer === 'problem' ? puzzle.problem : puzzle.answer;
    const cageElements = puzzleLayer.cages || {};

    return Object.entries(cageElements).map(([id, cage]) => {
      const cellIndices: number[] = [];
      for (const id of cage.cells) {
        const p = getCellIndexById(id, grid);
        if (!p) return null;
        const idx = positions.get(JSON.stringify([p.row, p.col]));
        if (idx == null) return null;
        cellIndices.push(idx);
      }
      if (cellIndices.length === 0) return null;

      const path = calculateSimpleCageBoundary(
        cellIndices,
        gridPoints,
        grid.cellSize
      );

      const labelPos = getCageLabelPosition(
        cellIndices,
        gridPoints,
        grid.cellSize
      );

      return {
        id,
        path,
        label: cage.label,
        labelPos,
        style: (cage.style || 'dashed') as 'dashed' | 'solid' | 'dotted',
        color: getPenpaColor(cage.color ?? 3),
      };
    }).filter(Boolean);
  }, [gridPoints, puzzle, layer, grid, useTopology]);

  if (useTopology || !gridPoints) {
    return <g className="cage-layer">
      {Object.values(puzzle[layer].cages).map(cage =>
        <CageRenderer key={cage.id} cage={cage} grid={grid} useTopology={useTopology} topology={topology} />)}
    </g>;
  }

  return (
    <g className="cage-layer">
      {cages.map((cage) =>
        cage ? (
          <CageElement
            key={cage.id}
            id={cage.id}
            path={cage.path}
            label={cage.label}
            labelPos={cage.labelPos}
            style={cage.style}
            color={cage.color}
          />
        ) : null
      )}
    </g>
  );
};

export default CageLayer;

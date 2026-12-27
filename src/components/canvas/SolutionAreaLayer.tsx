/**
 * Solution Area Layer Components
 *
 * Split into two components for proper layering:
 * - SolutionAreaMaskLayer: Renders the mask fills (same layer as surfaces)
 * - SolutionAreaBorderLayer: Renders the boundary lines (on top of everything)
 */

import { drawsRetainedCells, retainedCell } from '../../utils/retainedCell';
import React, { useMemo } from 'react';
import { useCanvasRenderState } from '../../hooks/useCanvasRenderState';
import { gridCellAt } from '../../utils/gridReferences';
import { getCellCorners, getCellIndexMap, getCellIndexById } from '../../utils/gridUtils';

interface SolutionAreaMaskLayerProps {
  /** Whether to show the mask overlay */
  visible?: boolean;
  /** Opacity of the mask for cells outside solution area */
  maskOpacity?: number;
  /** Color of the mask overlay */
  maskColor?: string;
}

/**
 * SolutionAreaMaskLayer - Renders mask fills for non-solution cells
 * Should be rendered at the same layer as SurfaceLayer (after grid background, before grid lines)
 */
export const SolutionAreaMaskLayer: React.FC<SolutionAreaMaskLayerProps> = ({
  visible = true,
  maskOpacity = 0.3,
  maskColor = '#888888',
}) => {
  const { grid, puzzle, useTopology, topology } = useCanvasRenderState();
  const solutionArea = puzzle.solutionArea;

  const { cellData, nonSolutionCellIds } = useMemo(() => {
    const data: Map<string, { x: number; y: number; polygon?: string }> = new Map();
    const nonSolutionSet = new Set<string>();

    if (!solutionArea || !solutionArea.enabled) {
      return { cellData: data, nonSolutionCellIds: nonSolutionSet };
    }

    const context = { grid, useTopology, topology };
    const retained = drawsRetainedCells(context);
    const solutionSet = new Set<string>();
    for (const id of solutionArea.cells) {
      const key = retained ? retainedCell(id, context)?.id : id;
      if (key !== undefined) solutionSet.add(key);
    }

    if (retained) {
      if (topology) for (const [cellId, cell] of topology.cells) {
        if (cell.outboard || solutionSet.has(cellId)) continue;
        if (cell.boundaryVertices.length < 3 || cell.boundaryVertices.some(id => !topology.vertices.has(id))) continue;
        const polygon = cell.boundaryVertices.map(id => {
          const { x, y } = topology.vertices.get(id)!.position;
          return `${x},${y}`;
        }).join(' ');
        data.set(cellId, { x: 0, y: 0, polygon });
      }
    } else {
      for (const [cellId, { row, col }] of getCellIndexMap(grid)) {
        if (row < 0 || col < 0 || row >= grid.rows || col >= grid.cols || solutionSet.has(cellId)) continue;
        data.set(cellId, getCellCorners(row, col, grid)[0]);
      }
    }
    for (const id of data.keys()) nonSolutionSet.add(id);

    return { cellData: data, nonSolutionCellIds: nonSolutionSet };
  }, [grid, solutionArea, useTopology, topology]);

  if (!visible || !solutionArea?.enabled) {
    return null;
  }

  return (
    <g className="solution-area-mask-layer">
      {Array.from(nonSolutionCellIds).map((cellId) => {
        const cellInfo = cellData.get(cellId);
        if (!cellInfo) return null;

        if (cellInfo.polygon) {
          // Render as polygon in topology mode
          return (
            <polygon
              key={`mask-${cellId}`}
              points={cellInfo.polygon}
              fill={maskColor}
              opacity={maskOpacity}
              pointerEvents="none"
            />
          );
        }

        // Render as rect in standard mode
        return (
          <rect
            key={`mask-${cellId}`}
            x={cellInfo.x}
            y={cellInfo.y}
            width={grid.cellSize}
            height={grid.cellSize}
            fill={maskColor}
            opacity={maskOpacity}
            pointerEvents="none"
          />
        );
      })}
    </g>
  );
};

interface SolutionAreaBorderLayerProps {
  /** Whether to show the border */
  visible?: boolean;
  /** Border color */
  borderColor?: string;
}

/**
 * SolutionAreaBorderLayer - Renders boundary lines around solution area
 * Should be rendered on top of all puzzle elements
 */
export const SolutionAreaBorderLayer: React.FC<SolutionAreaBorderLayerProps> = ({
  visible = true,
  borderColor = '#0000ff',
}) => {
  const { grid, puzzle, useTopology, topology } = useCanvasRenderState();
  const solutionArea = puzzle.solutionArea;

  const boundaryEdges = useMemo(() => {
    if (!solutionArea || !solutionArea.enabled) {
      return [];
    }

    const context = { grid, useTopology, topology };
    const retained = drawsRetainedCells(context);
    const solutionSet = new Set<string>();
    for (const id of solutionArea.cells) {
      const key = retained ? retainedCell(id, context)?.id : id;
      if (key !== undefined) solutionSet.add(key);
    }
    const edges: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];

    if (retained && !topology) return edges;
    for (const cellId of solutionSet) {
      if (retained && topology) {
        // Get cell from topology and use its edges
        const topoCell = topology.cells.get(cellId);
        if (!topoCell) continue;

        // Check each boundary edge of the cell
        for (const edgeId of topoCell.boundaryEdges) {
          const topoEdge = topology.edges.get(edgeId);
          if (!topoEdge) continue;

          // Find the adjacent cell that is NOT the current cell
          const adjacentCellId = topoEdge.adjacentCells.find(id => id !== cellId);

          // If no adjacent cell or adjacent cell is not in solution area, draw the edge
          if (adjacentCellId === undefined || !solutionSet.has(adjacentCellId)) {
            const startVertex = topology.vertices.get(topoEdge.startVertex);
            const endVertex = topology.vertices.get(topoEdge.endVertex);
            if (startVertex && endVertex) {
              edges.push({
                x1: startVertex.position.x,
                y1: startVertex.position.y,
                x2: endVertex.position.x,
                y2: endVertex.position.y,
              });
            }
          }
        }
      } else {
        const index = getCellIndexById(cellId, grid);
        if (!index) continue;
        const row = index.row;
        const col = index.col;

        // Standard grid calculation
        const [topLeft] = getCellCorners(row, col, grid);
        const x = topLeft.x;
        const y = topLeft.y;
        const size = grid.cellSize;

        // Top edge
        const topCellId = gridCellAt(grid, row - 1, col);
        if (topCellId === undefined || !solutionSet.has(topCellId)) {
          edges.push({ x1: x, y1: y, x2: x + size, y2: y });
        }

        // Bottom edge
        const bottomCellId = gridCellAt(grid, row + 1, col);
        if (bottomCellId === undefined || !solutionSet.has(bottomCellId)) {
          edges.push({ x1: x, y1: y + size, x2: x + size, y2: y + size });
        }

        // Left edge
        const leftCellId = gridCellAt(grid, row, col - 1);
        if (leftCellId === undefined || !solutionSet.has(leftCellId)) {
          edges.push({ x1: x, y1: y, x2: x, y2: y + size });
        }

        // Right edge
        const rightCellId = gridCellAt(grid, row, col + 1);
        if (rightCellId === undefined || !solutionSet.has(rightCellId)) {
          edges.push({ x1: x + size, y1: y, x2: x + size, y2: y + size });
        }
      }
    }

    return edges;
  }, [solutionArea, grid, useTopology, topology]);

  if (!visible || !solutionArea?.enabled || boundaryEdges.length === 0) {
    return null;
  }

  return (
    <g className="solution-area-border-layer">
      {boundaryEdges.map((edge, index) => (
        <line
          key={`boundary-${index}`}
          x1={edge.x1}
          y1={edge.y1}
          x2={edge.x2}
          y2={edge.y2}
          stroke={borderColor}
          strokeWidth={3}
          strokeLinecap="square"
          pointerEvents="none"
        />
      ))}
    </g>
  );
};

interface SolutionAreaLayerProps {
  /** Whether to show the solution area overlay */
  visible?: boolean;
  /** Opacity of the mask for cells outside solution area */
  maskOpacity?: number;
  /** Color of the mask overlay */
  maskColor?: string;
  /** Whether to show border around solution area */
  showBorder?: boolean;
  /** Border color */
  borderColor?: string;
}

/**
 * SolutionAreaLayer - Combined component for backward compatibility
 * Renders both mask and border together (use separate components for proper layering)
 */
export const SolutionAreaLayer: React.FC<SolutionAreaLayerProps> = ({
  visible = true,
  maskOpacity = 0.3,
  maskColor = '#888888',
  showBorder = true,
  borderColor = '#0000ff',
}) => {
  return (
    <>
      <SolutionAreaMaskLayer
        visible={visible}
        maskOpacity={maskOpacity}
        maskColor={maskColor}
      />
      {showBorder && (
        <SolutionAreaBorderLayer visible={visible} borderColor={borderColor} />
      )}
    </>
  );
};

export default SolutionAreaLayer;

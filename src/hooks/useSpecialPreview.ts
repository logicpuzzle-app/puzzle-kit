/**
 * useSpecialPreview - Hook for special tool preview calculations
 *
 * Handles preview rendering for thermo, path, arrow, cage, and boxline tools.
 * Extracted from InputHandlerLayer to separate concerns.
 */

import { drawsRetainedCells, retainedCell } from '../utils/retainedCell';
import { useMemo } from 'react';
import { usePuzzleStore } from '../store/puzzleStoreContext';
import { getCellCenter, getCellIndexById } from '../utils/gridUtils';
import type { GridConfig, Point } from '../types';
import type { GridTopology } from '../utils/topology/types';
import { getCellPolygon } from '../utils/topology/queries';

export interface SpecialPreviewCell {
  center: Point;
  polygon: Point[];
  cellId: string;
}

interface UseSpecialPreviewOptions {
  /** Current special tool path (cell IDs) */
  specialPath: string[];
  /** Current hover cell ID */
  hoverCell: string | null;
}

function resolvePreview(
  pathCells: readonly string[], grid: GridConfig, useTopology: boolean, topology: GridTopology | null,
): SpecialPreviewCell[] {
  if (pathCells.length === 0) return [];

  const cells: SpecialPreviewCell[] = [];
  // A partial path invents a segment across a missing cell. Use one
  // reference mode for the entire gesture, including the hover target.
  for (const cellId of pathCells) {
    if (grid.disabledCells?.includes(cellId) || grid.voidCells?.includes(cellId) || grid.outboardCells?.includes(cellId)) return [];
    if (drawsRetainedCells({ grid, topology, useTopology })) {
      const cell = retainedCell(cellId, { grid, topology, useTopology });
      if (!topology || !cell || cell.outboard ||
          !Number.isFinite(cell.center?.x) || !Number.isFinite(cell.center?.y)) return [];
      const polygon = getCellPolygon(topology, cell.id);
      if (!polygon.length) return [];
      cells.push({ center: cell.center, polygon, cellId });
    } else {
      const index = getCellIndexById(cellId, grid);
      if (!index) return [];
      const center = getCellCenter(index.row, index.col, grid);
      const half = grid.cellSize / 2;
      cells.push({
        center,
        polygon: [
          { x: center.x - half, y: center.y - half },
          { x: center.x + half, y: center.y - half },
          { x: center.x + half, y: center.y + half },
          { x: center.x - half, y: center.y + half },
        ],
        cellId,
      });
    }
  }
  return cells;
}

/**
 * Hook for calculating special tool preview data
 */
export function useSpecialPreview({ specialPath, hoverCell }: UseSpecialPreviewOptions) {
  const { grid, toolSettings, useTopology, topology } = usePuzzleStore();

  // Get current special tool type
  const specialToolType = useMemo((): 'thermo' | 'path' | 'arrow' | 'cage' | 'boxline' | null => {
    const tool = toolSettings.currentTool;
    if (tool === 'special-path') return 'path';
    if (tool === 'special-thermo') return 'thermo';
    if (tool === 'special-arrow') return 'arrow';
    if (tool === 'special-cage') return 'cage';
    if (tool === 'special-boxline') return 'boxline';
    return null;
  }, [toolSettings.currentTool]);

  // Calculate special preview cells (for thermo/arrow/cage/boxline)
  const specialPreviewCells = useMemo((): SpecialPreviewCell[] => {
    // Build the path including current hover cell
    const pathCells = [...specialPath];

    // Add hover cell if it's a special tool and we have a hover cell
    if (specialToolType && hoverCell !== null) {
      if (!pathCells.includes(hoverCell)) {
        pathCells.push(hoverCell);
      }
    }

    return resolvePreview(pathCells, grid, useTopology, topology);
  }, [specialPath, grid, useTopology, topology, specialToolType, hoverCell]);

  // For backward compatibility, extract just the center points
  const specialPreviewPoints = useMemo(() =>
    specialPreviewCells.map(c => c.center),
    [specialPreviewCells]
  );

  return {
    specialToolType,
    specialPreviewCells,
    specialPreviewPoints,
  };
}

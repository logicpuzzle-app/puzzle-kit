/**
 * Pyramid Grid
 *
 * Pyramid grid made of squares, increasing one cell per row.
 * Rows define the height; each subsequent row is 1 cell wider and centered.
 * Top row has 1 cell, bottom row has `rows` cells.
 */

import type { GridConfig } from '../../../types';
import { pyramidSquares } from '../../../algorithms/stackedPyramid';
import { pyramidCounts } from '../../../algorithms/shapedDrawing';
import type { GridTopology, CellDefinition } from '../types';
import { buildTopologyFromCells } from '../builder';

/**
 * Convert a pyramid GridConfig to GridTopology.
 *
 * @param config Grid configuration
 * @returns GridTopology
 */
export function pyramidGridToTopology(config: GridConfig): GridTopology {
  const disabled = new Set(config.disabledCells);
  const cellDefs: CellDefinition[] = [];
  for (let r = 0; r < config.rows; r++) {
    const [width] = pyramidCounts(r);
    for (let start = 0; start < width; start += 256) {
      const strip = pyramidSquares(config, r, start, Math.min(width - start, 256));
      if (!strip) throw new RangeError('Invalid pyramid geometry');
      for (const { col, vertices, center } of strip) {
        // Initial allocation only. Keep the historic keys of pre-snapshot
        // Topology files. Consumers use the actual graph, never this format.
        const cellId = `cell-${r}-${col}`;
        if (!disabled.has(cellId)) cellDefs.push({ id: cellId, vertices, center, row: r, col });
      }
    }
  }

  return buildTopologyFromCells(cellDefs, config);
}

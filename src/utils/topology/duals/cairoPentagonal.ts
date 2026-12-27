/**
 * Cairo pentagonal topology. WASM supplies each clockwise perimeter
 * in the legacy center order. Only this generator allocates the initial
 * cell IDs for a new board. Existing boards retain their own references.
 */
import type { GridConfig, Point } from '../../../types';
import { gridSample } from '../../../algorithms/runtime.js';
import type { CellDefinition, GridTopology } from '../types';
import { buildTopologyFromCells } from '../builder';

const stride = 12;

export function cairoPentagonalGridToTopology(config: GridConfig): GridTopology {
  const { rows = 1, cols = 1, cellSize = 50, outerPadding = 0, disabledCells = [] } = config;
  const disabledSet = new Set(disabledCells);
  const records = gridSample(40, 0, 0, cellSize, [cols, rows, outerPadding, 0, 0, 0, 0, 0], 'records');
  if (!records || records.length !== rows * cols * 4 * stride) {
    throw new RangeError('Invalid or unavailable Cairo grid');
  }

  const cellDefs: CellDefinition[] = [];
  for (let i = 0; i < records.length; i += stride) {
    const row = records[i], col = records[i+1];
    if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || row >= 2*rows ||
        col < 0 || col >= 2*cols || row * 2*cols + col !== i / stride) {
      throw new RangeError('Invalid Cairo cell position');
    }
    const id = `cell-${row}-${col}`;
    if (disabledSet.has(id)) continue;
    const vertices: Point[] = [];
    for (let j = i+2; j < i+stride; j += 2) vertices.push({ x: records[j], y: records[j+1] });
    cellDefs.push({ id, vertices, row, col });
  }

  const board = buildTopologyFromCells(cellDefs, config);
  for (const cell of board.cells.values()) {
    if (new Set(cell.boundaryVertices).size !== 5) throw new RangeError('Collapsed Cairo pentagon');
  }
  return board;
}

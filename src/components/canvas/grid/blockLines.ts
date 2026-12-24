import { rectangularBoard } from '../../../constraints/helpers/rectangularBoard';
import type { GridConfig } from '../../../types';
import type { GridTopology } from '../../../utils/gridTopology';

export function isBlockLine(index: number, margin: number, count: number, blockSize: number) {
  return Number.isInteger(blockSize) && blockSize > 0 &&
    index >= margin && index <= margin + count &&
    count % blockSize === 0 && (index - margin) % blockSize === 0;
}

/** A bent segment keeps the position of its two incident cells. Never infer
 * an index from a key, the drawing direction, or screen coordinates. */
export function topologyBlockEdges(grid: GridConfig, topology: GridTopology) {
  if (grid.gridStyle !== 'sudoku' || grid.gridType !== 'square') return;
  const board = rectangularBoard({ grid, topology, referenceMode: 'topology' });
  if (!board) return;

  const { marginTop = 0, marginLeft = 0, rows, cols, blockRows = 3, blockCols = 3 } = grid;
  const result = new Set<string>();
  for (const [key, edge] of topology.edges) {
    if (edge.isBoundary || edge.adjacentCells.length !== 2 || edge.id !== key) continue;
    const [a, b] = edge.adjacentCells.map(id => board.cells.get(id));
    if (!a || !b || !a.neighbors.includes(b.id)) continue;
    if (!edge.adjacentCells.every(id => topology.cells.get(id)?.boundaryEdges.includes(key))) continue;
    const bold = a.row !== b.row
      ? isBlockLine(Math.max(a.row, b.row), marginTop, rows, blockRows)
      : isBlockLine(Math.max(a.col, b.col), marginLeft, cols, blockCols);
    if (bold) result.add(key);
  }
  return result;
}

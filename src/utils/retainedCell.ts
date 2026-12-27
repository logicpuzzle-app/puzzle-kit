import type { GridConfig } from '../types';
import type { ResolveContext } from './pointResolver';
import type { GridTopology, TopologyCell } from './topology/types';
import { findCellByIndex } from './topology/queries';
import { pyramidLocal, pyramidSquare } from '../algorithms/stackedPyramid';
import { getCellIndexById } from './gridUtils';
import { gridCellAt } from './gridReferences';

/** Grid.tsx draws the retained square pyramid even for Grid-format
 * annotations. Only the geometry is shared. Always return IDs in the
 * declared reference mode, including when the same key exists in both. */
export function drawsRetainedCells({ grid, useTopology, topology }: ResolveContext) {
  return useTopology || (grid.gridType === 'pyramid' && topology !== null);
}

function uniqueCell(topology: GridTopology, row: number, col: number) {
  const cell = findCellByIndex(topology, row, col);
  return cell && topology.cells.get(cell.id) === cell ? cell : null;
}

export function retainedCell(id: string, { grid, useTopology, topology }: ResolveContext) {
  if (!topology) return null;
  if (useTopology) {
    const cell = topology.cells.get(id);
    return cell?.id === id ? cell : null;
  }
  if (grid.gridType !== 'pyramid') return null;
  const p = getCellIndexById(id, grid);
  const expected = p && pyramidSquare(grid, p.row, p.col);
  return expected ? uniqueCell(topology, expected.row, expected.col) : null;
}

export function pyramidGridTarget(grid: GridConfig, topology: GridTopology, cell: TopologyCell) {
  const [row, col] = cell.index ?? [];
  if (grid.gridType !== 'pyramid' || row == null || col == null ||
      uniqueCell(topology, row, col) !== cell) return null;
  const index = pyramidLocal(grid, row, col);
  if (!index) return null;
  const id = gridCellAt(grid, index.row, index.col);
  return id === undefined ? null : { ...index, cellId: id, center: cell.center, outboard: cell.outboard };
}

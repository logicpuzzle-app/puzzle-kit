import { createGridReferenceMaps } from '../referenceModeMigration';
import { pyramidSquare } from '../../algorithms/stackedPyramid';
import type { GridConfig } from '../../types';
import { getCellIndexById } from '../gridUtils';
import type { GridTopology } from './types';
import { gridConfigToTopology } from './converter';
import { applyTopologyPreset } from './presets';
import { applyCellExclusions } from './exclusions';
import { normalizeTriangleColumns } from '../triangleLayout';

/** Compatibility boundary for Grid-rendered documents (useTopology=false).
 * Their cell references use playable-board indices; the retained topology uses
 * physical indices including margins or staggered offsets. IDs are never parsed or
 * treated as interchangeable, even when their spelling happens to match.
 */
export function applyGridCellExclusions(topology: GridTopology, grid: GridConfig): GridTopology {
  return projectVisibility(topology, grid, false);
}

function projectVisibility(topology: GridTopology, grid: GridConfig, legacyMask: boolean): GridTopology {
  const base = topology.exclusionBase ?? topology;
  const cellsByIndex = new Map<string, string | null>();
  for (const cell of base.cells.values()) {
    const [row, col] = cell.index ?? [];
    if (row == null || col == null) continue;
    const key = JSON.stringify([row, col]);
    cellsByIndex.set(key, cellsByIndex.has(key) ? null : cell.id);
  }
  const hasMargins = ['square', 'hex', 'triangle'].includes(grid.gridType ?? 'square');
  const translate = (ids: string[] | undefined) => ids?.flatMap(id => {
    const index = getCellIndexById(id, grid);
    if (!index) return [];
    const square = grid.gridType === 'pyramid' ? pyramidSquare(grid, index.row, index.col) : null;
    if (grid.gridType === 'pyramid' && !square) return [];
    const key = JSON.stringify([
      index.row + (hasMargins ? grid.marginTop ?? 0 : 0),
      !legacyMask && square ? square.col : index.col + (hasMargins ? grid.marginLeft ?? 0 : 0),
    ]);
    const cellId = cellsByIndex.get(key);
    return cellId != null ? [cellId] : [];
  });
  return { ...applyCellExclusions(topology, { ...grid,
    voidCells: translate(grid.voidCells), disabledCells: translate(grid.disabledCells),
    outboardCells: translate(grid.outboardCells),
  }), sourceConfig: grid };
}

/** Grid files predating staggered-column projection can contain an old
 * visibility mask even when the retained base and Grid slots are intact.
 * Repair only an exact match for that old projection, never a custom graph. */
export function restorePyramidMask(topology: GridTopology, grid: GridConfig): GridTopology {
  if (grid.gridType !== 'pyramid') return topology;
  const slots = [...grid.disabledCells ?? [], ...grid.voidCells ?? [], ...grid.outboardCells ?? []];
  if (!slots.length || slots.some(id => !getCellIndexById(id, grid))) return topology;
  const sameMask = (candidate: GridTopology) => candidate.cells.size === topology.cells.size &&
    [...candidate.cells].every(([id, cell]) => {
      const actual = topology.cells.get(id);
      return actual?.id === id && !!cell.outboard === !!actual.outboard;
    });
  const corrected = applyGridCellExclusions(topology, grid);
  if (sameMask(corrected) || !sameMask(projectVisibility(topology, grid, true))) return topology;
  // Reuse the mesh, including hidden entities and every original key.
  // A partial or ambiguous board cannot be repaired by guessing at slots.
  createGridReferenceMaps(grid, topology);
  return corrected;
}

/** Materialize a pre-snapshot Grid file once, including its restorable hidden cells. */
export function createGridReferenceTopology(grid: GridConfig, generate = gridConfigToTopology): GridTopology {
  grid = normalizeTriangleColumns(grid, false);
  const full = { ...grid, voidCells: undefined, disabledCells: undefined, outboardCells: undefined };
  return applyGridCellExclusions(applyTopologyPreset(generate(full), { preset: 'square', intensity: 0.5 }), grid);
}

/**
 * Topology Resize Functions
 *
 * Functions for resizing topologies while preserving existing data.
 */

import type { GridConfig } from '../../types';
import type { GridTopology, TopologyCell, TopologyVertex, TopologyEdge } from './types';
import { gridConfigToTopology } from './converter';
import { resizeRetainedExtent } from './retainedExtent';

/**
 * Direction for adding/removing rows or columns
 */
export type ResizeDirection = 'top' | 'bottom' | 'left' | 'right';

/**
 * Resize operation result
 */
export interface ResizeResult {
  /** New topology */
  topology: GridTopology;
  /** Cell IDs that were added */
  addedCells: string[];
  /** Cell IDs that were removed */
  removedCells: string[];
  /** Mapping from old cell IDs to new cell IDs (for shifted cells) */
  cellIdMapping: Map<string, string>;
}

/**
 * Resize a topology by changing the grid configuration.
 *
 * This function:
 * 1. Creates a new topology with the new dimensions
 * 2. Identifies which cells were added/removed
 * 3. Maps old cell IDs to new cell IDs for shifted cells
 *
 * @param oldTopology Current topology
 * @param oldConfig Current grid configuration
 * @param newConfig New grid configuration
 * @returns ResizeResult with new topology and mapping information
 */
export function resizeTopology(
  oldTopology: GridTopology,
  oldConfig: GridConfig,
  newConfig: GridConfig
): ResizeResult {
  // The public API follows the same identity-preserving regular lattice edit as the UI.
  // Other tilings still use the legacy generator until their edit semantics migrate.
  const retained = resizeRetainedExtent(oldTopology, oldConfig, newConfig);
  if (!retained && oldTopology.editBase) throw new Error('Cannot resize this edited source without changing cut references');
  if (!retained && oldConfig.gridType === 'iso' && newConfig.gridType === 'iso') {
    throw new Error('Cannot resize this isometric source without changing references');
  }
  const newTopology = retained ?? gridConfigToTopology(newConfig);

  const addedCells: string[] = [];
  const removedCells: string[] = [];
  const cellIdMapping = new Map<string, string>();

  // Get old and new cell IDs
  const oldCellIds = new Set((oldTopology.exclusionBase ?? oldTopology).cells.keys());
  const newCellIds = new Set((newTopology.exclusionBase ?? newTopology).cells.keys());

  // Independently generated graphs have no implied survivors, even if a
  // generator happens to reuse a spelling. Hidden cells on a retained graph
  // still belong to that graph.
  if (!retained) return { topology: newTopology, addedCells: [...newCellIds],
    removedCells: [...oldCellIds], cellIdMapping };

  // Find added cells (in new but not in old)
  for (const cellId of newCellIds) {
    if (!oldCellIds.has(cellId)) {
      addedCells.push(cellId);
    }
  }

  // Find removed cells (in old but not in new)
  for (const cellId of oldCellIds) {
    if (!newCellIds.has(cellId)) {
      removedCells.push(cellId);
    }
  }

  // For cells that exist in both, create identity mapping
  for (const cellId of oldCellIds) {
    if (newCellIds.has(cellId)) {
      cellIdMapping.set(cellId, cellId);
    }
  }

  return {
    topology: newTopology,
    addedCells,
    removedCells,
    cellIdMapping,
  };
}

/**
 * Add rows or columns to a topology in a specific direction.
 *
 * @param topology Current topology
 * @param config Current grid configuration
 * @param direction Direction to add (top, bottom, left, right)
 * @param count Number of rows/columns to add
 * @returns ResizeResult
 */
export function expandTopology(
  topology: GridTopology,
  config: GridConfig,
  direction: ResizeDirection,
  count: number = 1
): ResizeResult {
  const newConfig = { ...config };

  switch (direction) {
    case 'top':
      newConfig.marginTop = (config.marginTop || 0) + count;
      break;
    case 'bottom':
      newConfig.marginBottom = (config.marginBottom || 0) + count;
      break;
    case 'left':
      newConfig.marginLeft = (config.marginLeft || 0) + count;
      break;
    case 'right':
      newConfig.marginRight = (config.marginRight || 0) + count;
      break;
  }

  return resizeTopology(topology, config, newConfig);
}

/**
 * Remove rows or columns from a topology in a specific direction.
 *
 * @param topology Current topology
 * @param config Current grid configuration
 * @param direction Direction to remove from (top, bottom, left, right)
 * @param count Number of rows/columns to remove
 * @returns ResizeResult or null if operation would result in invalid topology
 */
export function shrinkTopology(
  topology: GridTopology,
  config: GridConfig,
  direction: ResizeDirection,
  count: number = 1
): ResizeResult | null {
  const newConfig = { ...config };
  const totalRows = config.rows + (config.marginTop || 0) + (config.marginBottom || 0);
  const totalCols = config.cols + (config.marginLeft || 0) + (config.marginRight || 0);

  switch (direction) {
    case 'top':
      if ((config.marginTop || 0) >= count) {
        newConfig.marginTop = (config.marginTop || 0) - count;
      } else if (config.rows > count - (config.marginTop || 0)) {
        const fromMargin = config.marginTop || 0;
        const fromRows = count - fromMargin;
        newConfig.marginTop = 0;
        newConfig.rows = config.rows - fromRows;
      } else {
        return null; // Cannot shrink further
      }
      break;
    case 'bottom':
      if ((config.marginBottom || 0) >= count) {
        newConfig.marginBottom = (config.marginBottom || 0) - count;
      } else if (config.rows > count - (config.marginBottom || 0)) {
        const fromMargin = config.marginBottom || 0;
        const fromRows = count - fromMargin;
        newConfig.marginBottom = 0;
        newConfig.rows = config.rows - fromRows;
      } else {
        return null;
      }
      break;
    case 'left':
      if ((config.marginLeft || 0) >= count) {
        newConfig.marginLeft = (config.marginLeft || 0) - count;
      } else if (config.cols > count - (config.marginLeft || 0)) {
        const fromMargin = config.marginLeft || 0;
        const fromCols = count - fromMargin;
        newConfig.marginLeft = 0;
        newConfig.cols = config.cols - fromCols;
      } else {
        return null;
      }
      break;
    case 'right':
      if ((config.marginRight || 0) >= count) {
        newConfig.marginRight = (config.marginRight || 0) - count;
      } else if (config.cols > count - (config.marginRight || 0)) {
        const fromMargin = config.marginRight || 0;
        const fromCols = count - fromMargin;
        newConfig.marginRight = 0;
        newConfig.cols = config.cols - fromCols;
      } else {
        return null;
      }
      break;
  }

  // Ensure we still have at least 1 row and 1 column
  if (newConfig.rows < 1 || newConfig.cols < 1) {
    return null;
  }

  return resizeTopology(topology, config, newConfig);
}

/**
 * Get the cells in a specific row or column.
 *
 * @param topology The topology
 * @param type 'row' or 'col'
 * @param index The row or column index
 * @returns Array of cell IDs
 */
export function getCellsInRowOrCol(
  topology: GridTopology,
  type: 'row' | 'col',
  index: number
): string[] {
  const cells: string[] = [];

  for (const cell of topology.cells.values()) {
    if (type === 'row' && cell.row === index) {
      cells.push(cell.id);
    } else if (type === 'col' && cell.col === index) {
      cells.push(cell.id);
    }
  }

  return cells;
}

/**
 * Get the boundary cells of a topology.
 *
 * @param topology The topology
 * @param direction Which boundary to get
 * @returns Array of cell IDs on that boundary
 */
export function getBoundaryCells(
  topology: GridTopology,
  direction: ResizeDirection
): string[] {
  const cells: string[] = [];

  // Find min/max row/col
  let minRow = Infinity, maxRow = -Infinity;
  let minCol = Infinity, maxCol = -Infinity;

  for (const cell of topology.cells.values()) {
    if (cell.row !== undefined) {
      minRow = Math.min(minRow, cell.row);
      maxRow = Math.max(maxRow, cell.row);
    }
    if (cell.col !== undefined) {
      minCol = Math.min(minCol, cell.col);
      maxCol = Math.max(maxCol, cell.col);
    }
  }

  for (const cell of topology.cells.values()) {
    switch (direction) {
      case 'top':
        if (cell.row === minRow) cells.push(cell.id);
        break;
      case 'bottom':
        if (cell.row === maxRow) cells.push(cell.id);
        break;
      case 'left':
        if (cell.col === minCol) cells.push(cell.id);
        break;
      case 'right':
        if (cell.col === maxCol) cells.push(cell.id);
        break;
    }
  }

  return cells;
}

/**
 * Apply an explicit cell map to a layer. The keys of annotation collections
 * are annotation IDs. Only roomMap uses actual cell IDs as its keys. A map
 * for cells cannot establish the identity of any vertices or edges.
 */
export function remapPuzzleElements<T extends object>(
  elements: T, cellIdMapping: ReadonlyMap<string, string>, removedCells: readonly string[],
): T {
  const removed = new Set(removedCells);
  const reverse = new Map<string, string>();
  const reference = (id: string): string | null => {
    if (removed.has(id)) return null;
    const target = cellIdMapping.get(id) ?? id;
    if (reverse.has(target) && reverse.get(target) !== id) throw Error('Ambiguous cell mapping');
    reverse.set(target, id);
    return target;
  };
  for (const key of cellIdMapping.keys()) {
    if (removed.has(key)) throw Error('Removed cell cannot survive');
    reference(key);
  }
  const field = (value: unknown, kind: unknown) => {
    if (typeof value !== 'string') return value;
    if (kind === 'cell') return reference(value);
    if (kind !== 'edge' && kind !== 'vertex' &&
        (removed.has(value) || cellIdMapping.has(value) && cellIdMapping.get(value) !== value))
      throw Error('Reference kind required for cell migration');
    return value;
  };
  type Item = Record<string, unknown>;
  const migrate = (collection: string, value: Item) => {
    const item = { ...value };
    if (typeof item.cellId === 'string') {
      const next = field(item.cellId, collection === 'symbols' ? item.pointType : 'cell');
      if (next === null) return null;
      item.cellId = next;
    }
    if (collection === 'lines' || collection === 'walls' || collection === 'edges') {
      if (item.isFree) return item;
      const kind = item.lineTarget === 'cell' ? 'cell'
        : item.lineTarget === 'edge' || item.lineTarget === 'wall' || collection !== 'lines' ? 'vertex' : undefined;
      for (const key of ['from', 'to']) if (typeof item[key] === 'string') {
        item[key] = field(item[key], item[key + 'Type'] ?? kind);
        if (item[key] === null) return null;
      }
    }
    for (const key of ['cells', 'points']) if (Array.isArray(item[key])) {
      const ids = item[key].map(id => field(id, 'cell'));
      if (ids.includes(null)) return null;
      item[key] = ids;
    }
    return item;
  };
  const layer: Item = { ...elements } as Item;
  for (const name of ['surfaces', 'lines', 'edges', 'walls', 'numbers', 'symbols', 'cages', 'specials', 'boxLines',
    'clueCells', 'tapaClues', 'multicolorSurfaces']) {
    const collection = layer[name];
    if (!collection || typeof collection !== 'object') continue;
    layer[name] = Object.fromEntries(Object.entries(collection).flatMap(([key, item]) => {
      const next = migrate(name, item);
      return next === null ? [] : [[key, next]];
    }));
  }
  if (layer.roomMap) layer.roomMap = Object.fromEntries(Object.entries(layer.roomMap).flatMap(([key, label]) => {
    const next = reference(key);
    return next === null ? [] : [[next, label]];
  }));
  if (layer.lineGroups && layer.lines) layer.lineGroups = Object.fromEntries(Object.entries(layer.lineGroups)
    .flatMap(([id, group]) => {
      const lineIds = group.lineIds.filter((key: string) => Object.hasOwn(layer.lines as object, key));
      return lineIds.length ? [[id, { ...group, lineIds }]] : [];
    }));
  return layer as T;
}

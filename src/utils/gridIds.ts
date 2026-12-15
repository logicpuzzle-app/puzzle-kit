/**
 * Grid ID Utilities
 *
 * Provides ID generation, parsing, and conversion utilities for bridging
 * Grid mode (pzpr/puzz.link format) and Topology mode.
 *
 * The formats below describe legacy encodings, not a contract for consumers.
 * Application code must treat IDs as opaque and resolve them in a known board.
 * See docs/board-id-contract.md and docs/board-id-migration.md.
 *
 * Legacy Grid mode IDs:
 *   - cell-{row}-{col}
 *   - vertex-{row}-{col}
 *   - edge-h-{row}-{col} (horizontal edge above row at col)
 *   - edge-v-{row}-{col} (vertical edge to left of row at col)
 *
 * Examples from current topology generators (not universal or stable on rebuild):
 *   - cell-{row}-{col} (regular square cells; other cell IDs also exist)
 *   - vertex-{n} (auto-generated counter)
 *   - edge-{n} (auto-generated counter)
 */

import type { GridConfig, Point } from '../types';
import type { GridTopology, TopologyVertex, TopologyEdge } from './topology/types';
import { getVertexIndexById } from './gridUtils';
import { resolveBoardPoint } from './lineReferences';
import { createGridReferenceMaps } from './referenceModeMigration';

// =============================================================================
// ID Generation (Grid Mode)
// =============================================================================

/**
 * Generate cell ID in grid format
 */
export function makeCellId(row: number, col: number): string {
  return `cell-${row}-${col}`;
}

/**
 * Generate vertex ID in grid format
 */
export function makeVertexId(row: number, col: number): string {
  return `vertex-${row}-${col}`;
}

/**
 * Generate horizontal edge ID in grid format
 * Horizontal edge at (row, col) is the edge between cells (row-1, col) and (row, col)
 */
export function makeEdgeHId(row: number, col: number): string {
  return `edge-h-${row}-${col}`;
}

/**
 * Generate vertical edge ID in grid format
 * Vertical edge at (row, col) is the edge between cells (row, col-1) and (row, col)
 */
export function makeEdgeVId(row: number, col: number): string {
  return `edge-v-${row}-${col}`;
}

// =============================================================================
// ID Parsing (Grid Mode)
// =============================================================================

export interface CellCoord {
  row: number;
  col: number;
}

export interface EdgeCoord {
  type: 'h' | 'v';
  row: number;
  col: number;
}

/**
 * Parse cell ID to row/col coordinates
 * @deprecated Legacy-format adapter only. Resolve a cell in its topology, or
 * use getCellIndexById with an explicitly known Grid-format board.
 * @returns null if invalid format
 */
export function parseGridCellId(id: string): CellCoord | null {
  const match = id.match(/^cell-(-?\d+)-(-?\d+)$/);
  if (match) {
    return { row: parseInt(match[1]), col: parseInt(match[2]) };
  }
  return null;
}

/**
 * Parse vertex ID to row/col coordinates
 * @deprecated Legacy-format adapter only. Resolve a vertex in its topology, or
 * use getVertexIndexById with an explicitly known Grid-format board.
 * @returns null if invalid format
 */
export function parseGridVertexId(id: string): CellCoord | null {
  const match = id.match(/^vertex-(-?\d+)-(-?\d+)$/);
  if (match) {
    return { row: parseInt(match[1]), col: parseInt(match[2]) };
  }
  return null;
}

/**
 * Parse edge ID to type and row/col coordinates
 * @deprecated Legacy-format adapter only. Resolve an edge in its topology, or
 * use getEdgeIndexById with an explicitly known Grid-format board.
 * @returns null if invalid format
 */
export function parseEdgeId(id: string): EdgeCoord | null {
  const matchH = id.match(/^edge-h-(-?\d+)-(-?\d+)$/);
  if (matchH) {
    return { type: 'h', row: parseInt(matchH[1]), col: parseInt(matchH[2]) };
  }
  const matchV = id.match(/^edge-v-(-?\d+)-(-?\d+)$/);
  if (matchV) {
    return { type: 'v', row: parseInt(matchV[1]), col: parseInt(matchV[2]) };
  }
  return null;
}

/**
 * Check if an ID is in grid mode format (has row-col)
 * @deprecated Recognizes a legacy spelling only; does not identify board mode.
 */
export function isGridModeId(id: string): boolean {
  return /^(cell|vertex)-\d+-\d+$/.test(id) || /^edge-[hv]-\d+-\d+$/.test(id);
}

/**
 * Check if an ID is in topology mode format (auto-generated counter)
 * @deprecated Recognizes a legacy spelling only; does not identify board mode.
 */
export function isTopologyModeId(id: string): boolean {
  return /^(vertex|edge)-\d+$/.test(id) && !id.includes('-', id.indexOf('-') + 1);
}

// =============================================================================
// Position Calculation (Grid Mode)
// =============================================================================

/**
 * Calculate cell center position from grid coordinates
 */
export function getCellCenterFromGrid(row: number, col: number, grid: GridConfig): Point {
  const { cellSize, outerPadding, marginTop = 0, marginLeft = 0 } = grid;
  const actualCol = col + marginLeft;
  const actualRow = row + marginTop;
  return {
    x: outerPadding + actualCol * cellSize + cellSize / 2,
    y: outerPadding + actualRow * cellSize + cellSize / 2,
  };
}

/**
 * Calculate vertex position from grid coordinates
 */
export function getVertexPositionFromGrid(row: number, col: number, grid: GridConfig): Point {
  const { cellSize, outerPadding } = grid;
  return {
    x: outerPadding + col * cellSize,
    y: outerPadding + row * cellSize,
  };
}

/**
 * Calculate edge midpoint position from grid coordinates
 */
export function getEdgePositionFromGrid(
  type: 'h' | 'v',
  row: number,
  col: number,
  grid: GridConfig
): Point {
  const { cellSize, outerPadding } = grid;

  if (type === 'h') {
    // Horizontal edge - spans horizontally, centered vertically at row
    return {
      x: outerPadding + col * cellSize + cellSize / 2,
      y: outerPadding + row * cellSize,
    };
  } else {
    // Vertical edge - spans vertically, centered horizontally at col
    return {
      x: outerPadding + col * cellSize,
      y: outerPadding + row * cellSize + cellSize / 2,
    };
  }
}

// =============================================================================
// Topology Lookup Maps
// =============================================================================

/**
 * Build a lookup map from grid-mode vertex ID to topology vertex
 * Used for converting pzpr data to topology-compatible data
 */
export function buildVertexGridToTopologyMap(
  topology: GridTopology,
  grid: GridConfig
): Map<string, TopologyVertex> {
  const result = new Map<string, TopologyVertex>();
  try {
    const full = topology.exclusionBase ?? topology;
    for (const [key, id] of createGridReferenceMaps(grid, topology).vertex) {
      result.set(key, full.vertices.get(id)!);
    }
  } catch {
    // A malformed or edited board cannot be identified with a regular Grid.
    return new Map();
  }
  return result;
}

export function buildEdgeGridToTopologyMap(topology: GridTopology, grid: GridConfig): Map<string, TopologyEdge> {
  const result = new Map<string, TopologyEdge>();
  try {
    const full = topology.exclusionBase ?? topology;
    for (const [key, id] of createGridReferenceMaps(grid, topology).edge) {
      result.set(key, full.edges.get(id)!);
    }
  } catch {
    return new Map();
  }
  return result;
}

/** @deprecated Use resolveBoardPoint with an explicit reference mode and kind.
 * This compatibility API takes a topology for Topology data and no topology
 * for Grid data. Untyped references must resolve in exactly one collection.
 */
export function resolveGridIdToPosition(id: string, grid: GridConfig, topology?: GridTopology | null): Point | null {
  return resolveBoardPoint(id, undefined, { grid, topology: topology ?? null, useTopology: topology != null })?.position ?? null;
}

export function resolveVertexId(
  id: string, grid: GridConfig, topology?: GridTopology | null, vertexMap?: Map<string, TopologyVertex>
): { position: Point; topoVertex?: TopologyVertex } | null {
  if (vertexMap || topology) {
    const topoVertex = vertexMap ? vertexMap.get(id) : topology?.vertices.get(id);
    if (!topoVertex || topology && topology.vertices.get(topoVertex.id) !== topoVertex) return null;
    return { position: topoVertex.position, topoVertex };
  }
  const coord = getVertexIndexById(id, grid);
  return coord ? { position: getVertexPositionFromGrid(coord.row, coord.col, grid) } : null;
}

/**
 * Get two vertices' positions for an edge, handling both grid-mode and topology-mode IDs
 */
export function resolveEdgeVertices(
  fromId: string,
  toId: string,
  grid: GridConfig,
  topology?: GridTopology | null,
  vertexMap?: Map<string, TopologyVertex>
): { from: Point; to: Point } | null {
  const fromResult = resolveVertexId(fromId, grid, topology, vertexMap);
  const toResult = resolveVertexId(toId, grid, topology, vertexMap);

  if (fromResult && toResult) {
    return { from: fromResult.position, to: toResult.position };
  }

  return null;
}

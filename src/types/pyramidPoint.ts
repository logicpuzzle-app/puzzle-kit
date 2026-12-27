/**
 * Pyramid Grid Point System
 *
 * Implements Penpa-compatible Point generation for pyramid grids.
 * Pyramid grids are triangular grids arranged in a pyramid shape,
 * with 1, 3, 5, ... cells in successive rows.
 */

import type { GridPoints } from './point.js';
import {
  pyramidPosition, trianglePosition, triangleCenter, triangleGrid, triangleNeighbors,
  triangleNumbers, triangleVertices,
} from '../algorithms/triangles.js';

// ========================================
// Pyramid Grid Utilities
// ========================================

/**
 * Check if a triangle at position (row, col) points upward in pyramid grid
 * In pyramid rows, triangles alternate direction starting with upward
 */
export function isPyramidUpward(row: number, col: number): boolean {
  return triangleNumbers('up', col, row, { pyramid: true })[0] === 1;
}

/**
 * Get the number of cells in a pyramid row
 * Row 0 has 1 cell, row 1 has 3 cells, row 2 has 5 cells, etc.
 */
export function getPyramidRowCellCount(row: number): number {
  return triangleNumbers('rowIndex', 0, row)[0];
}

/**
 * Get total cells in a pyramid of given height
 */
export function getPyramidTotalCells(height: number): number {
  return getPyramidRowStartIndex(height);
}

/**
 * Get the starting cell index for a pyramid row
 */
export function getPyramidRowStartIndex(row: number): number {
  return triangleNumbers('rowIndex', 0, row)[1];
}

// ========================================
// Pyramid Grid Point Generation
// ========================================

/**
 * Generate points for a pyramid grid (Penpa-compatible)
 *
 * Pyramid grids use equilateral triangles arranged in rows:
 * - Row 0: 1 upward triangle (the apex)
 * - Row 1: 3 triangles (up, down, up)
 * - Row 2: 5 triangles (up, down, up, down, up)
 * - etc.
 *
 * @param height Number of rows in the pyramid
 * @param size Cell size (side length of triangles)
 * @param border Border size for extended grid
 */
export function generatePyramidGridPoints(
  height: number,
  size: number,
  border: number = 2
): GridPoints {
  return triangleGrid(true, 0, height, size, border);
}

// ========================================
// Pyramid Grid Coordinate Utilities
// ========================================

/**
 * Convert pixel coordinates to pyramid grid coordinates
 */
export function pixelToPyramid(
  x: number,
  y: number,
  height: number,
  size: number,
  border: number = 2
): { row: number; col: number; isUpward: boolean } | null {
  const p = trianglePosition(x, y, { pyramid: true, height, size, border });
  return p && { row: p.row, col: p.col, isUpward: p.isUpward };
}

/**
 * Convert pyramid grid coordinates to pixel center
 */
export function pyramidToPixel(
  row: number,
  col: number,
  height: number,
  size: number,
  border: number = 2
): { x: number; y: number } {
  return triangleCenter(col, row, { pyramid: true, height, size, border });
}

/**
 * Get the 3 vertices of a pyramid triangle at given center
 */
export function getPyramidVertices(
  centerX: number,
  centerY: number,
  size: number,
  isUpward: boolean
): Array<{ x: number; y: number }> {
  return triangleVertices(centerX, centerY, size, isUpward);
}

/**
 * Get adjacent pyramid cells for a given cell
 */
export function getPyramidNeighbors(
  row: number,
  col: number,
  height: number
): Array<{ row: number; col: number }> {
  return triangleNeighbors(col, row, { pyramid: true, height }).map(({ row, col }) => ({ row, col }));
}

/**
 * Get cell index from pyramid row and column
 */
export function getPyramidCellIndex(row: number, col: number): number {
  return triangleNumbers('rowIndex', col, row)[1];
}

/**
 * Get row and column from pyramid cell index
 */
export function getPyramidCellPosition(
  index: number,
  height: number
): { row: number; col: number } | null {
  return pyramidPosition(index, height);
}

/**
 * Triangular Grid Point System
 *
 * Implements Penpa-compatible Point generation for triangular grids.
 * Uses alternating upward/downward pointing triangles.
 */

import type { GridPoints } from './point.js';
import {
  triangleAtPixel, triangleCenter, triangleGrid, triangleNeighbors,
  triangleNumbers, triangleVertices,
} from '../algorithms/triangles.js';

// ========================================
// Triangle Grid Point Generation
// ========================================

/**
 * Check if a triangle at position (row, col) points upward
 * In triangular grids, triangles alternate direction
 */
export function isUpwardTriangle(row: number, col: number): boolean {
  return triangleNumbers('up', col, row)[0] === 1;
}

/**
 * Generate points for a triangular grid (Penpa-compatible)
 *
 * Triangular grids use equilateral triangles:
 * - Each cell is a triangle pointing up or down
 * - 3 adjacent neighbors per cell
 * - 3 vertices per cell (shared with neighbors)
 * - 3 edges per cell (shared with neighbors)
 */
export function generateTriGridPoints(
  nx: number,
  ny: number,
  size: number,
  border: number = 2
): GridPoints {
  return triangleGrid(false, nx, ny, size, border);
}

// ========================================
// Triangle Grid Utilities
// ========================================

/**
 * Convert pixel coordinates to triangle grid coordinates
 */
export function pixelToTri(
  x: number,
  y: number,
  size: number
): { col: number; row: number; isUpward: boolean } {
  return triangleAtPixel(x, y, size);
}

/**
 * Convert triangle grid coordinates to pixel center
 */
export function triToPixel(
  col: number,
  row: number,
  size: number
): { x: number; y: number } {
  return triangleCenter(col, row, { size });
}

/**
 * Get the 3 vertices of a triangle at given center
 */
export function getTriVertices(
  centerX: number,
  centerY: number,
  size: number,
  isUpward: boolean
): Array<{ x: number; y: number }> {
  return triangleVertices(centerX, centerY, size, isUpward);
}

/**
 * Get adjacent triangle cells for a given cell
 */
export function getTriNeighbors(
  col: number,
  row: number,
  nx: number,
  ny: number
): Array<{ col: number; row: number }> {
  return triangleNeighbors(col, row, { width: nx, height: ny });
}

/**
 * Calculate distance between two triangle cells (in grid units)
 * Estimates distance from coordinate deltas. The public signature retains
 * the grid dimensions for compatibility with existing callers.
 */
export function triDistance(
  col1: number,
  row1: number,
  col2: number,
  row2: number,
  nx: number,
  ny: number
): number;
export function triDistance(col1: number, row1: number, col2: number, row2: number): number {
  return triangleNumbers('distance', col1, row1, { x2: col2, y2: row2 })[0];
}

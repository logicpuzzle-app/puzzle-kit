// Hexagonal and Triangular grid utilities
import { GridConfig, Point } from '../types';
import { shapedCenter, shapedVertices, shapedSize, triangleOrientation, pyramidCounts } from '../algorithms/shapedDrawing.js';
import { shapedDimensions, shapedLocation } from '../algorithms/grid.js';

// === Hexagonal Grid (pointy-top orientation) ===
// Hexagons are arranged in an offset coordinate system (odd-r offset)
// Each hex has 6 vertices and 6 edges

export function getHexSize(cellSize: number): { width: number; height: number } {
  return shapedSize('hex', cellSize);
}

export function getHexCenter(row: number, col: number, grid: GridConfig): Point {
  return shapedCenter('hex', row, col, grid);
}

export function getHexVertices(row: number, col: number, grid: GridConfig): Point[] {
  return shapedVertices('hex', row, col, grid);
}

export function findNearestHexCell(
  point: Point,
  grid: GridConfig
): { row: number; col: number } | null {
  return shapedLocation(grid, 'hex', point);
}

export function getHexGridDimensions(grid: GridConfig): { width: number; height: number } {
  return shapedDimensions(grid, 'hex');
}

// === Triangular Grid ===
// Triangles alternate between pointing up and pointing down
// Each cell is identified by row, col, and orientation (up/down)

export type TriangleOrientation = 'up' | 'down';

export function getTriangleOrientation(row: number, col: number): TriangleOrientation {
  return triangleOrientation(row, col);
}

export function getTriangleSize(cellSize: number): { width: number; height: number } {
  return shapedSize('triangle', cellSize);
}

export function getTriangleCenter(row: number, col: number, grid: GridConfig): Point {
  return shapedCenter('triangle', row, col, grid);
}

export function getTriangleVertices(row: number, col: number, grid: GridConfig): Point[] {
  return shapedVertices('triangle', row, col, grid);
}

export function findNearestTriangleCell(
  point: Point,
  grid: GridConfig
): { row: number; col: number } | null {
  return shapedLocation(grid, 'triangle', point);
}

export function getTriangleGridDimensions(grid: GridConfig): { width: number; height: number } {
  return shapedDimensions(grid, 'triangle');
}

// === Pyramid Grid ===
// Pyramid is a triangular arrangement of cells (like bowling pins)
// Row 0 has 1 cell, row 1 has 2 cells, etc.

export function getPyramidCellCount(rows: number): number {
  return pyramidCounts(rows)[1];
}

export function getPyramidRowCols(row: number): number {
  return pyramidCounts(row)[0];
}

export function getPyramidCenter(row: number, col: number, grid: GridConfig): Point {
  return shapedCenter('pyramid', row, col, grid);
}

export function getPyramidVertices(row: number, col: number, grid: GridConfig): Point[] {
  return shapedVertices('pyramid', row, col, grid);
}

export function findNearestPyramidCell(
  point: Point,
  grid: GridConfig
): { row: number; col: number } | null {
  return shapedLocation(grid, 'pyramid', point);
}

export function getPyramidGridDimensions(grid: GridConfig): { width: number; height: number } {
  return shapedDimensions(grid, 'pyramid');
}

// === Cell ID generation for non-square grids ===

export function getHexCellId(row: number, col: number): string {
  return `hex-${row}-${col}`;
}

export function getTriCellId(row: number, col: number): string {
  return `tri-${row}-${col}`;
}

export function getPyramidCellId(row: number, col: number): string {
  return `pyr-${row}-${col}`;
}

export function parseHexCellId(id: string): { row: number; col: number } | null {
  const match = id.match(/^hex-(\d+)-(\d+)$/);
  if (match) {
    return { row: parseInt(match[1]), col: parseInt(match[2]) };
  }
  return null;
}

export function parseTriCellId(id: string): { row: number; col: number } | null {
  const match = id.match(/^tri-(\d+)-(\d+)$/);
  if (match) {
    return { row: parseInt(match[1]), col: parseInt(match[2]) };
  }
  return null;
}

export function parsePyramidCellId(id: string): { row: number; col: number } | null {
  const match = id.match(/^pyr-(\d+)-(\d+)$/);
  if (match) {
    return { row: parseInt(match[1]), col: parseInt(match[2]) };
  }
  return null;
}

// Hexagonal and Triangular grid utilities
import { GridConfig, Point } from '../types';
import { shapedDimensions, shapedLocation } from '../algorithms/grid.js';

// === Hexagonal Grid (pointy-top orientation) ===
// Hexagons are arranged in an offset coordinate system (odd-r offset)
// Each hex has 6 vertices and 6 edges

export function getHexSize(cellSize: number): { width: number; height: number } {
  // Interpret cellSize as diameter (2 * circumradius). Side length == circumradius.
  // For pointy-top hex, width = sqrt(3) * R, height = 2 * R, where R = cellSize / 2.
  const radius = cellSize / 2;
  return {
    width: Math.sqrt(3) * radius,
    height: cellSize,
  };
}

export function getHexCenter(row: number, col: number, grid: GridConfig): Point {
  const { cellSize, outerPadding } = grid;
  const { width, height } = getHexSize(cellSize);

  // Offset for odd rows (odd-r horizontal layout, pointy-top)
  const absoluteRow = row + (grid.marginTop ?? 0);
  const absoluteCol = col + (grid.marginLeft ?? 0);
  const xOffset = (absoluteRow + (grid.hexRowOffset ?? 0)) % 2 === 1 ? width / 2 : 0;
  const rowHeight = height * 0.75;

  return {
    x: outerPadding + absoluteCol * width + xOffset + width / 2,
    y: outerPadding + absoluteRow * rowHeight + height / 2,
  };
}

export function getHexVertices(row: number, col: number, grid: GridConfig): Point[] {
  const center = getHexCenter(row, col, grid);
  const { cellSize } = grid;
  const radius = cellSize / 2;

  // 6 vertices for pointy-top hexagon, starting from top
  const vertices: Point[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 6) + (Math.PI / 3) * i; // 30° offset for pointy-top
    vertices.push({
      x: center.x + radius * Math.cos(angle),
      y: center.y + radius * Math.sin(angle),
    });
  }
  return vertices;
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
  // Alternating pattern: (row + col) % 2 determines orientation
  return (row + col) % 2 === 0 ? 'up' : 'down';
}

export function getTriangleSize(cellSize: number): { width: number; height: number } {
  // Equilateral triangle: height = sqrt(3)/2 * side
  return {
    width: cellSize,
    height: (Math.sqrt(3) / 2) * cellSize,
  };
}

export function getTriangleCenter(row: number, col: number, grid: GridConfig): Point {
  row += grid.marginTop ?? 0;
  col += grid.marginLeft ?? 0;
  const { cellSize, outerPadding } = grid;
  const { width, height } = getTriangleSize(cellSize);
  const orientation = getTriangleOrientation(row + (grid.trianglePhase ?? 0), col);

  // X position: col * (width/2)
  const x = outerPadding + col * (width / 2) + width / 2;

  // Y position depends on orientation
  // For up-pointing: center is lower (2/3 from top)
  // For down-pointing: center is higher (1/3 from top)
  let y = outerPadding + row * height + height / 2;

  if (orientation === 'up') {
    y += height / 6; // Centroid of up-pointing triangle
  } else {
    y -= height / 6; // Centroid of down-pointing triangle
  }

  return { x, y };
}

export function getTriangleVertices(row: number, col: number, grid: GridConfig): Point[] {
  row += grid.marginTop ?? 0;
  col += grid.marginLeft ?? 0;
  const { cellSize, outerPadding } = grid;
  const { width, height } = getTriangleSize(cellSize);
  const orientation = getTriangleOrientation(row + (grid.trianglePhase ?? 0), col);

  // Base X position for the triangle
  const baseX = outerPadding + col * (width / 2);
  const baseY = outerPadding + row * height;

  if (orientation === 'up') {
    return [
      { x: baseX + width / 2, y: baseY },           // top
      { x: baseX + width, y: baseY + height },      // bottom-right
      { x: baseX, y: baseY + height },               // bottom-left
    ];
  } else {
    return [
      { x: baseX, y: baseY },                        // top-left
      { x: baseX + width, y: baseY },               // top-right
      { x: baseX + width / 2, y: baseY + height },  // bottom
    ];
  }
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
  // Total cells = 1 + 2 + 3 + ... + rows = rows*(rows+1)/2
  return (rows * (rows + 1)) / 2;
}

export function getPyramidRowCols(row: number): number {
  return row + 1;
}

export function getPyramidCenter(row: number, col: number, grid: GridConfig): Point {
  const { cellSize, outerPadding, rows } = grid;
  const { width, height } = getTriangleSize(cellSize);

  // Calculate pyramid width at this row
  const maxRowWidth = rows * width;
  const currentRowWidth = (row + 1) * width;
  const rowOffset = (maxRowWidth - currentRowWidth) / 2;

  return {
    x: outerPadding + rowOffset + col * width + width / 2,
    y: outerPadding + row * height + height / 2,
  };
}

export function getPyramidVertices(row: number, col: number, grid: GridConfig): Point[] {
  const { cellSize, outerPadding, rows } = grid;
  const { width, height } = getTriangleSize(cellSize);

  // Calculate pyramid width at this row
  const maxRowWidth = rows * width;
  const currentRowWidth = (row + 1) * width;
  const rowOffset = (maxRowWidth - currentRowWidth) / 2;

  const baseX = outerPadding + rowOffset + col * width;
  const baseY = outerPadding + row * height;

  // All pyramid cells are down-pointing triangles
  return [
    { x: baseX, y: baseY },                        // top-left
    { x: baseX + width, y: baseY },               // top-right
    { x: baseX + width / 2, y: baseY + height },  // bottom
  ];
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

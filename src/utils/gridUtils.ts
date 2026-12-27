import { GridConfig, GridPoint, Point, GridPointType, GridType } from '../types';
import { edgeLocation, gridLocation, gridNeighbors, snapPosition, withinFrame } from '../algorithms/grid.js';
import { squareCorners, squareDimensions, squarePosition } from '../algorithms/squareDrawing.js';
import { triangleColumns } from './triangleLayout';
import {
  getHexCenter,
  getHexGridDimensions,
  findNearestHexCell,
  getHexCellId,
  getTriangleCenter,
  getTriangleGridDimensions,
  findNearestTriangleCell,
  getTriCellId,
  getPyramidCenter,
  getPyramidGridDimensions,
  findNearestPyramidCell,
  getPyramidCellId,
  getPyramidRowCols,
} from './hexGridUtils';

type CellIndex = { row: number; col: number };
type EdgeIndex = { type: 'h' | 'v'; row: number; col: number };

function gridIndexCacheKey(grid: GridConfig): string {
  const {
    gridType = 'square',
    rows,
    cols,
    marginTop = 0,
    marginBottom = 0,
    marginLeft = 0,
    marginRight = 0,
  } = grid;
  return `${gridType}|${rows}|${cols}|${marginTop}|${marginBottom}|${marginLeft}|${marginRight}|${grid.triangleColumnUnit ?? 'pair'}`;
}

const cellIndexByIdCache = new Map<string, Map<string, CellIndex>>();
const vertexIndexByIdCache = new Map<string, Map<string, CellIndex>>();
const edgeIndexByIdCache = new Map<string, Map<string, EdgeIndex>>();

export function getCellIndexById(cellId: string, grid: GridConfig): CellIndex | null {
  return getCellIndexMap(grid).get(cellId) ?? null;
}

export function getVertexIndexById(vertexId: string, grid: GridConfig): CellIndex | null {
  return getVertexIndexMap(grid).get(vertexId) ?? null;
}

export function getEdgeIndexById(edgeId: string, grid: GridConfig): EdgeIndex | null {
  return getEdgeIndexMap(grid).get(edgeId) ?? null;
}

export function getCellIndexMap(grid: GridConfig): Map<string, CellIndex> {
  const key = gridIndexCacheKey(grid);
  const cached = cellIndexByIdCache.get(key);
  if (cached) return cached;

  const map = new Map<string, CellIndex>();
  const { gridType = 'square', rows, cols, marginTop = 0, marginBottom = 0, marginLeft = 0, marginRight = 0 } = grid;

  if (gridType === 'hex') {
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        map.set(getHexCellId(row, col), { row, col });
      }
    }
  } else if (gridType === 'triangle') {
    const triColsPerRow = triangleColumns(grid, 'pair');
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < triColsPerRow; col++) {
        map.set(getTriCellId(row, col), { row, col });
      }
    }
  } else if (gridType === 'pyramid') {
    for (let row = 0; row < rows; row++) {
      const colsInRow = getPyramidRowCols(row);
      for (let col = 0; col < colsInRow; col++) {
        map.set(getPyramidCellId(row, col), { row, col });
      }
    }
  } else {
    // Square-like IDs, including margin cells which use negative row/col in IDs.
    const rowStart = -marginTop;
    const rowEnd = rows + marginBottom - 1;
    const colStart = -marginLeft;
    const colEnd = cols + marginRight - 1;
    for (let row = rowStart; row <= rowEnd; row++) {
      for (let col = colStart; col <= colEnd; col++) {
        map.set(`cell-${row}-${col}`, { row, col });
      }
    }
  }

  cellIndexByIdCache.set(key, map);
  return map;
}

export function getVertexIndexMap(grid: GridConfig): Map<string, CellIndex> {
  const key = gridIndexCacheKey(grid);
  const cached = vertexIndexByIdCache.get(key);
  if (cached) return cached;

  const map = new Map<string, CellIndex>();
  const { gridType = 'square' } = grid;

  if (gridType !== 'square') {
    vertexIndexByIdCache.set(key, map);
    return map;
  }

  const { rows, cols, marginTop = 0, marginBottom = 0, marginLeft = 0, marginRight = 0 } = grid;
  const totalRows = rows + marginTop + marginBottom;
  const totalCols = cols + marginLeft + marginRight;

  for (let row = 0; row <= totalRows; row++) {
    for (let col = 0; col <= totalCols; col++) {
      map.set(`vertex-${row}-${col}`, { row, col });
    }
  }

  vertexIndexByIdCache.set(key, map);
  return map;
}

export function getEdgeIndexMap(grid: GridConfig): Map<string, EdgeIndex> {
  const key = gridIndexCacheKey(grid);
  const cached = edgeIndexByIdCache.get(key);
  if (cached) return cached;

  const map = new Map<string, EdgeIndex>();
  const { gridType = 'square' } = grid;

  if (gridType !== 'square') {
    edgeIndexByIdCache.set(key, map);
    return map;
  }

  const { rows, cols, marginTop = 0, marginBottom = 0, marginLeft = 0, marginRight = 0 } = grid;
  const totalRows = rows + marginTop + marginBottom;
  const totalCols = cols + marginLeft + marginRight;

  for (let row = 0; row <= totalRows; row++) {
    for (let col = 0; col < totalCols; col++) {
      map.set(`edge-h-${row}-${col}`, { type: 'h', row, col });
    }
  }

  for (let row = 0; row < totalRows; row++) {
    for (let col = 0; col <= totalCols; col++) {
      map.set(`edge-v-${row}-${col}`, { type: 'v', row, col });
    }
  }

  edgeIndexByIdCache.set(key, map);
  return map;
}

export function generateGridPoints(grid: GridConfig): GridPoint[] {
  const { rows, cols } = grid;
  const points: GridPoint[] = [];
  // Preserve the physical point order of this generator. Margins affect
  // the separate logical cell API, never the identities emitted here.
  function add(type: GridPointType, height: number, width: number, allocate: (r: number, c: number) => string) {
    const target = type === 'cell' ? 'physical-cell' : type;
    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; col++) {
        const { x, y } = squarePosition(grid, row, col, target);
        points.push({ id: allocate(row, col), row, col, type, x, y });
      }
    }
  }
  add('cell', rows, cols, getCellId);
  add('vertex', rows + 1, cols + 1, getVertexId);
  add('edge-h', rows + 1, cols, getEdgeHId);
  add('edge-v', rows, cols + 1, getEdgeVId);
  return points;
}

export function getCellId(row: number, col: number, gridType: GridType = 'square'): string {
  switch (gridType) {
    case 'hex':
      return getHexCellId(row, col);
    case 'triangle':
      return getTriCellId(row, col);
    case 'pyramid':
      return getPyramidCellId(row, col);
    default:
      return `cell-${row}-${col}`;
  }
}

export function getVertexId(row: number, col: number): string {
  return `vertex-${row}-${col}`;
}

export function getEdgeHId(row: number, col: number): string {
  return `edge-h-${row}-${col}`;
}

export function getEdgeVId(row: number, col: number): string {
  return `edge-v-${row}-${col}`;
}

export function screenToSvg(
  screenX: number,
  screenY: number,
  zoom: number,
  panX: number,
  panY: number,
  svgElement: SVGSVGElement | null,
  offsetX: number = 0,
  offsetY: number = 0
): Point {
  if (!svgElement) {
    return { x: screenX, y: screenY };
  }

  const rect = svgElement.getBoundingClientRect();
  const x = (screenX - rect.left - panX) / zoom - offsetX;
  const y = (screenY - rect.top - panY) / zoom - offsetY;

  return { x, y };
}

export function svgToScreen(
  svgX: number,
  svgY: number,
  zoom: number,
  panX: number,
  panY: number
): Point {
  return {
    x: svgX * zoom + panX,
    y: svgY * zoom + panY,
  };
}

export function findNearestCell(
  point: Point,
  grid: GridConfig,
  allowMargin: boolean = false
): { row: number; col: number } | null {
  const gridType = grid.gridType || 'square';

  // Handle non-square grids
  if (gridType === 'hex') {
    return findNearestHexCell(point, grid);
  } else if (gridType === 'triangle') {
    return findNearestTriangleCell(point, grid);
  } else if (gridType === 'pyramid') {
    return findNearestPyramidCell(point, grid);
  }

  return gridLocation(grid, allowMargin ? 'margin' : 'cell', point);
}

export function findNearestVertex(
  point: Point,
  grid: GridConfig,
  threshold: number = 10
): { row: number; col: number } | null {
  return gridLocation(grid, 'vertex', point, threshold);
}

export function findNearestEdge(
  point: Point,
  grid: GridConfig,
  threshold: number = 10
): { type: 'h' | 'v'; row: number; col: number } | null {
  return edgeLocation(grid, point, threshold);
}

export function getCellCenter(row: number, col: number, grid: GridConfig): Point {
  const gridType = grid.gridType || 'square';

  // Handle non-square grids
  if (gridType === 'hex') {
    return getHexCenter(row, col, grid);
  } else if (gridType === 'triangle') {
    return getTriangleCenter(row, col, grid);
  } else if (gridType === 'pyramid') {
    return getPyramidCenter(row, col, grid);
  }

  return squarePosition(grid, row, col, 'cell');
}

export function getVertexPosition(row: number, col: number, grid: GridConfig): Point {
  return squarePosition(grid, row, col, 'vertex');
}

export function getEdgePosition(
  type: 'h' | 'v',
  row: number,
  col: number,
  grid: GridConfig
): Point {
  return squarePosition(grid, row, col, type === 'h' ? 'edge-h' : 'edge-v');
}

export function getAdjacentCells(
  row: number,
  col: number,
  grid: GridConfig
): { row: number; col: number }[] {
  return gridNeighbors(grid, 'adjacent', row, col);
}

export function getDiagonalCells(
  row: number,
  col: number,
  grid: GridConfig
): { row: number; col: number }[] {
  return gridNeighbors(grid, 'diagonal', row, col);
}

export function getCellCorners(
  row: number,
  col: number,
  grid: GridConfig
): Point[] {
  return squareCorners(grid, row, col);
}

export function getGridDimensions(grid: GridConfig): { width: number; height: number } {
  const gridType = grid.gridType || 'square';

  // Handle non-square grids
  if (gridType === 'hex') {
    return getHexGridDimensions(grid);
  } else if (gridType === 'triangle') {
    return getTriangleGridDimensions(grid);
  } else if (gridType === 'pyramid') {
    return getPyramidGridDimensions(grid);
  }

  return squareDimensions(grid);
}

export function isPointInGrid(point: Point, grid: GridConfig): boolean {
  return withinFrame(grid, point);
}

export function snapToGrid(
  point: Point,
  grid: GridConfig,
  snapType: GridPointType
): Point {
  const pos = snapPosition(grid, snapType, point);
  if (!pos) return point;
  const { row, col } = pos;
  if (snapType === 'cell') return getCellCenter(row, col, grid);
  if (snapType === 'vertex') return getVertexPosition(row, col, grid);
  return getEdgePosition(snapType === 'edge-h' ? 'h' : 'v', row, col, grid);
}

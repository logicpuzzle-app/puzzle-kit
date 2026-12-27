/** Penpa-compatible pointy-top hexes. Positions in the returned array
 * belong to that list only. They never refer to editor entities. */
import { PointType, PointUse, type GridPoints, type Point } from './point.js';
import { gridSample } from '../algorithms/runtime.js';

const op = { locate: 33, center: 34, vertices: 35, neighbors: 36, distance: 37, dimensions: 38, row: 39 };
const fields = [0, 0, 0, 0, 0, 0, 0, 0];

function invalid(): never {
  throw new RangeError('Hex geometry is unavailable or outside the supported range');
}

/** Select the rectangular row and column strip, without clipping to a board. */
export function pixelToHex(x: number, y: number, size: number) {
  const p = gridSample(op.locate, x, y, size, fields);
  if (p?.length !== 2) return invalid();
  return { q: p[0], r: p[1] };
}

export function hexToPixel(q: number, r: number, size: number) {
  const p = gridSample(op.center, q, r, size, fields, 'pixels');
  if (p?.length !== 2) return invalid();
  return { x: p[0], y: p[1] };
}

/** Clockwise from the top. */
export function getHexVertices(centerX: number, centerY: number, size: number) {
  const v = gridSample(op.vertices, centerX, centerY, size, fields, 'pixels');
  if (v?.length !== 12) return invalid();
  return Array.from({ length: 6 }, (_, i) => ({ x: v[2*i], y: v[2*i+1] }));
}

export function getHexNeighbors(q: number, r: number, nx: number, ny: number) {
  const n = gridSample(op.neighbors, q, r, 1, [nx, ny, 0, 0, 0, 0, 0, 0], 'pixels');
  if (!n || n.length % 2) return invalid();
  return Array.from({ length: n.length / 2 }, (_, i) => ({ q: n[2*i], r: n[2*i+1] }));
}

export function hexDistance(q1: number, r1: number, q2: number, r2: number): number {
  const d = gridSample(op.distance, q1, r1, 1, [0, 0, 0, q2, r2, 0, 0, 0], 'pixels');
  if (d?.length !== 1) return invalid();
  return d[0];
}

function boundary(type: PointType, x: number, y: number, use: PointUse): Point {
  return {
    x, y, type, adjacent: [], adjacent_dia: [], surround: [], neighbor: [], use, index: null,
    degree: type === PointType.VERTEX ? 3 : 2,
  };
}

const cellWidth = 22, vertexWidth = 4;
const slot = (v: number, a: number, b: number) => Number.isInteger(v) && v >= a && v < b;

/** One ABI call per padded row. The fixed edge block separates the
 * rectangular vertex block from any overflow on the outer boundary. */
export function generateHexGridPoints(nx: number, ny: number, size: number, border = 2): GridPoints {
  const options = [nx, ny, border, 0, 0, 0, 0, 0];
  const dims = gridSample(op.dimensions, 0, 0, size, options);
  if (dims?.length !== 5 || dims.some(n => n < 0)) return invalid();
  const [nx0, ny0, cells, edgeStart, end] = dims;
  const afterEdges = edgeStart + 3 * cells;
  if (cells !== nx0 * ny0 || edgeStart < cells || afterEdges > end || end > 0xffffffff) return invalid();
  const points: Point[] = new Array(end);
  const centerList: number[] = [];
  const vertexStart = nx0 * cellWidth;
  let cell = 0, edge = edgeStart, vertices = 0;
  const isVertex = (n: number) => slot(n, cells, edgeStart) || slot(n, afterEdges, end);
  for (let row = 0; cells && row < ny0; row++) {
    const line = gridSample(op.row, 0, row, size, options, 'records');
    if (!line || line.length < vertexStart || (line.length - vertexStart) % vertexWidth) return invalid();
    for (let k = vertexStart; k < line.length; k += vertexWidth) {
      const key = line[k], inside = line[k+3];
      if (!isVertex(key) || points[key] || (inside !== 0 && inside !== 1)) return invalid();
      points[key] = boundary(PointType.VERTEX, line[k+1], line[k+2], inside ? PointUse.INSIDE : PointUse.OUTSIDE);
      vertices++;
    }
    for (let k = 0; k < vertexStart; k += cellWidth) {
      const r = line[k+2], c = line[k+3], inside = r !== -1;
      if (inside ? !slot(r, 0, ny) || !slot(c, 0, nx) : c !== -1) return invalid();
      const use = inside ? PointUse.INSIDE : PointUse.OUTSIDE;
      const adjacent: number[] = [], surround: number[] = [];
      for (let j = 0; j < 6; j++) {
        const neighbor = line[k+4+j], corner = line[k+10+j];
        if (neighbor !== -1) {
          if (!slot(neighbor, 0, cells)) return invalid();
          adjacent.push(neighbor);
        }
        if (!isVertex(corner) || !points[corner]) return invalid();
        surround.push(corner);
      }
      if (inside) centerList.push(cell);
      points[cell++] = {
        x: line[k], y: line[k+1], type: PointType.CELL, adjacent, adjacent_dia: [], surround, neighbor: [],
        use, index: inside ? [r, c] : null, degree: 6,
      };
      for (let j = 16; j < cellWidth; j += 2) {
        points[edge++] = boundary(PointType.EDGE_H, line[k+j], line[k+j+1], use);
      }
    }
  }
  if (cell !== cells || edge !== afterEdges || 4 * cells + vertices !== end || centerList.length !== nx * ny) {
    return invalid();
  }
  return { points, centerList, nx0, ny0, nx, ny, size, border };
}

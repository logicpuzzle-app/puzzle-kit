import { PointType, PointUse, type GridPoints, type Point } from '../types/point.js';
import { gridSample } from './runtime.js';

const operation = {
  column: 20, locate: 21, center: 22, vertices: 23, neighbors: 24, distance: 25,
  up: 26, rowIndex: 27, fromIndex: 28, dimensions: 29, cells: 30, corners: 31, edges: 32,
} as const;
type Op = keyof typeof operation;
interface Options {
  pyramid?: boolean;
  width?: number;
  height?: number;
  border?: number;
  size?: number;
  flag?: number;
  x2?: number;
  y2?: number;
}

function query(op: Op, x: number, y: number, opts: Options) {
  const { pyramid = false, width = 0, height = 0, border = 0, size = 1, flag = 0, x2 = 0, y2 = 0 } = opts;
  const format = op === 'cells' || op === 'corners' || op === 'edges' ? 'records'
    : op === 'center' || op === 'vertices' || op === 'distance' ? 'pixels' : 'slots';
  return gridSample(operation[op], x, y, size, [Number(pyramid), width, height, border, flag, x2, y2, 0], format);
}

function invalid(): never {
  throw new RangeError('Triangle geometry is unavailable or outside the supported range');
}

export function triangleNumbers(op: 'column' | 'up' | 'distance' | 'rowIndex', x: number, y: number, opts: Options = {}) {
  const values = query(op, x, y, opts);
  if (values?.length !== (op === 'rowIndex' ? 2 : 1)) return invalid();
  return values;
}

export function trianglePosition(x: number, y: number, opts: Options) {
  const pos = query('locate', x, y, opts);
  if (pos?.length !== 3 || (pos[2] !== 0 && pos[2] !== 1)) return null;
  return { col: pos[0], row: pos[1], isUpward: pos[2] === 1 };
}

export function triangleAtPixel(x: number, y: number, size: number) {
  return trianglePosition(x, y, { size }) ?? invalid();
}

export function triangleCenter(col: number, row: number, opts: Options) {
  const point = query('center', col, row, opts);
  if (point?.length !== 2) return invalid();
  return { x: point[0], y: point[1] };
}

export function triangleVertices(x: number, y: number, size: number, up: boolean) {
  const v = query('vertices', x, y, { size, flag: Number(up) });
  if (v?.length !== 6) return invalid();
  return [{ x: v[0], y: v[1] }, { x: v[2], y: v[3] }, { x: v[4], y: v[5] }];
}

export function triangleNeighbors(col: number, row: number, opts: Options) {
  const pairs = query('neighbors', col, row, opts);
  const result: { col: number; row: number }[] = [];
  if (!pairs || pairs.length % 2 || pairs.length > 6) return result;
  for (let i = 0; i < pairs.length; i += 2) result.push({ col: pairs[i], row: pairs[i + 1] });
  return result;
}

export function pyramidPosition(index: number, height: number) {
  const pos = query('fromIndex', index, 0, { pyramid: true, height });
  return pos?.length === 2 ? { row: pos[1], col: pos[0] } : null;
}

// These are transient point-list offsets, never board IDs. The whole
// list is committed only when every row has the expected format.
export function triangleGrid(pyramid: boolean, width: number, height: number, size: number, border: number): GridPoints {
  const options = { pyramid, width, height, size, border };
  const dims = query('dimensions', 0, 0, options);
  if (dims?.length !== 8 || dims.some(n => n < 0)) return invalid();
  const [nx, ny, nx0, ny0, rows, cells, vertices, edges] = dims;
  const points: Point[] = [];
  const centerList: number[] = [];
  const slot = (value: number, start: number, end: number) =>
    Number.isInteger(value) && value >= start && value < end;
  const endVertex = cells + vertices;
  for (let row = 0; row < rows; row++) {
    const line = query('cells', 0, row, options);
    if (!line || line.length % 11) return invalid();
    for (let k = 0; k < line.length; k += 11) {
      const type2 = line[k + 2], r = line[k + 3], c = line[k + 4];
      const inside = r !== -1;
      if ((type2 !== 0 && type2 !== 1) ||
          (inside ? !slot(r, 0, ny) || !slot(c, 0, nx) : c !== -1)) return invalid();
      const adjacent: number[] = [];
      const surround = [line[k + 8], line[k + 9], line[k + 10]];
      for (let j = 0; j < 3; j++) {
        const neighbor = line[k + 5 + j];
        if (neighbor !== -1) {
          if (!slot(neighbor, 0, cells)) return invalid();
          adjacent.push(neighbor);
        }
        if (!slot(surround[j], cells, endVertex)) return invalid();
      }
      if (inside) centerList.push(points.length);
      points.push({
        x: line[k], y: line[k + 1], type: PointType.CELL,
        adjacent, adjacent_dia: [], surround, neighbor: [],
        use: inside ? PointUse.INSIDE : PointUse.OUTSIDE,
        index: inside ? [r, c] : null, degree: 3, type2,
      });
    }
  }
  if (points.length !== cells) return invalid();
  for (const op of ['corners', 'edges'] as const) {
    const vertex = op === 'corners';
    for (let row = 0; row < rows + Number(vertex); row++) {
      const line = query(op, 0, row, options);
      if (!line || line.length % 4) return invalid();
      for (let k = 0; k < line.length; k += 4) {
        const inside = line[k + 2], code = line[k + 3];
        if ((inside !== 0 && inside !== 1) || (vertex ? code !== 2 && code !== 6
          : code !== PointType.EDGE_H && code !== PointType.EDGE_V)) return invalid();
        points.push({
          x: line[k], y: line[k + 1], type: vertex ? PointType.VERTEX : code,
          adjacent: [], adjacent_dia: [], surround: [], neighbor: [],
          use: inside ? PointUse.INSIDE : PointUse.OUTSIDE, index: null, degree: vertex ? code : 2,
        });
      }
    }
    if (points.length !== (vertex ? endVertex : endVertex + edges)) return invalid();
  }
  return { points, centerList, nx0, ny0, nx, ny, size, border };
}

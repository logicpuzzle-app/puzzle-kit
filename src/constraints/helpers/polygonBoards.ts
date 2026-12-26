import { fitsReading, fitsRuns } from '../../algorithms/clues.js';
import { algorithm } from '../../algorithms/runtime.js';
import { areaRuns } from './subdividedSquares.js';

export type Vertex = readonly [x: number, y: number];
export interface Polygon {
  points: readonly Vertex[];
  center: Vertex;
  span: number;
  cube?: Readonly<{ x: number; y: number; z: number }>;
}

interface Diagram {
  size: number;
  h: number;
  w: number;
  side: number;
  faces: (Polygon & { row: number; col: number })[];
  adj: number[][];
  bridges: { ends: readonly [number, number]; path: readonly [Vertex, Vertex, Vertex] }[];
  markers: Vertex[];
}

const maxRuns = {
  'outlined-cells': 13,
  'cube-faces': 8,
  'perspective-projection': 8,
  'merged-squares': 12,
  'arched-strips': 8,
  'subdivided-squares': null,
  'stacked-cubes': 26,
  'irregular-tiling': 10,
  'rhombuses': 11,
};
export type PolygonFormat = keyof typeof maxRuns;
export const isPolygon = (value: unknown): value is PolygonFormat =>
  typeof value === 'string' && Object.hasOwn(maxRuns, value);

export function polygonRuns(format: PolygonFormat, raw: string) {
  if (format === 'subdivided-squares') return areaRuns(raw);
  if (/[^0-9０-９,，、·\s]/u.test(raw)) return null;
  const parts = raw.normalize('NFKC').trim().split(/\s*[,、·]\s*|\s+/u);
  if (parts.length > 8 || !parts.every(part => /^(0|[1-9]\d?)$/.test(part))) return null;
  const values = parts.map(Number);
  const groups = format === 'stacked-cubes' || format === 'irregular-tiling' || format === 'rhombuses';
  const capacity = maxRuns[format];
  const valid = groups ? fitsReading({ groups: { values, capacity } }) : fitsRuns(values, capacity);
  return valid ? values : null;
}

// Cache only immutable collection geometry. Positions identify storage
// sites in this format. The live grid resolves their IDs on every use.
function compile(format: PolygonFormat) {
  const boards = algorithm<Diagram[]>({ faces: format });
  if (!boards) return null;
  return Object.freeze(boards.map(({ size, h, w, side, faces, adj, bridges, markers }) => {
    const frozen = faces.map(({ row, col, points, center, span, cube }) => Object.freeze({
      row, col, points: Object.freeze(points.map(p => Object.freeze(p))),
      center: Object.freeze(center), span, cube: cube && Object.freeze(cube),
    }));
    const connections = bridges.map(({ ends, path }) => {
      path.forEach(p => Object.freeze(p));
      return Object.freeze({ ends: Object.freeze(ends), path: Object.freeze(path) });
    });
    return Object.freeze({ size, h, w, side, faces: Object.freeze(frozen),
      adj: Object.freeze(adj.map(row => Object.freeze(row))),
      bridges: Object.freeze(connections), markers: Object.freeze(markers.map(p => Object.freeze(p))) });
  }));
}

const cache = new Map<PolygonFormat, NonNullable<ReturnType<typeof compile>>>();
export function polygonBoards(format: PolygonFormat) {
  const saved = cache.get(format);
  if (saved) return saved;
  const boards = compile(format);
  if (!boards) return Object.freeze([]);
  cache.set(format, boards);
  return boards;
}

export function polygonForGrid(format: PolygonFormat, h: number, w: number) {
  return h === w ? polygonBoards(format).find(board => board.side === h) : undefined;
}

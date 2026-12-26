import { fitsReading, fitsRuns } from '../../algorithms/clues.js';
import { outlinedCells } from './outlinedCells.js';
import { irregularTiling } from './irregularTiling.js';
import { rhombuses } from './rhombuses.js';
import { areaRuns, subdividedSquares } from './subdividedSquares.js';
import { archedStrips, type Bridge } from './archedStrips.js';
import { cubeFaces, mergedSquares, perspective, stackedCubes } from './projectedFaces.js';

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
  faces: Polygon[];
  bridges?: Bridge[];
  contacts?: [number, number][];
  markers?: Vertex[];
}

const layouts = {
  'outlined-cells': { sizes: [6, 8, 10], build: outlinedCells, maxRuns: 13 },
  'cube-faces': { sizes: [3, 4], build: cubeFaces, maxRuns: 8 },
  'perspective-projection': { sizes: [3, 4], build: perspective, maxRuns: 8 },
  'merged-squares': { sizes: [5, 7], build: mergedSquares, maxRuns: 12 },
  'arched-strips': { sizes: [3, 4], build: archedStrips, maxRuns: 8 },
  'subdivided-squares': { sizes: [4, 5, 7], build: subdividedSquares },
  'stacked-cubes': { sizes: [3, 4], build: stackedCubes, maxRuns: 26 },
  'irregular-tiling': { sizes: [5, 7], build: irregularTiling, maxRuns: 10 },
  'rhombuses': { sizes: [2, 3], build: rhombuses, maxRuns: 11 },
};
export type PolygonFormat = keyof typeof layouts;
export const isPolygon = (value: unknown): value is PolygonFormat =>
  typeof value === 'string' && Object.hasOwn(layouts, value);

export function polygonRuns(format: PolygonFormat, raw: string) {
  if (format === 'subdivided-squares') return areaRuns(raw);
  if (/[^0-9０-９,，、·\s]/u.test(raw)) return null;
  const parts = raw.normalize('NFKC').trim().split(/\s*[,、·]\s*|\s+/u);
  if (parts.length > 8 || !parts.every(part => /^(0|[1-9]\d?)$/.test(part))) return null;
  const values = parts.map(Number);
  const groups = format === 'stacked-cubes' || format === 'irregular-tiling' || format === 'rhombuses';
  const capacity = layouts[format].maxRuns;
  const valid = groups ? fitsReading({ groups: { values, capacity } }) : fitsRuns(values, capacity);
  return valid ? values : null;
}

function samePoint(a: Vertex, b: Vertex) {
  return a[0] === b[0] && a[1] === b[1];
}

// A vertex contact counts for reading clues but does not join black cells.
// Only shared edges belong in the adjacency array sent to the provider.
function neighbors(faces: Polygon[], contacts: readonly (readonly [number, number])[]) {
  const points: Vertex[] = [];
  const incidence = new Map<number, Map<number, number[]>>();
  const vertex = (p: Vertex) => {
    const i = points.findIndex(q => samePoint(q, p));
    if (i >= 0) return i;
    return points.push(p) - 1;
  };
  const adj = faces.map(() => new Set<number>());
  const loops = faces.map(face => face.points.map(vertex));
  // The file stores four corners even if several cells abut a single
  // side. Split the side at their exact endpoints only for incidence.
  function split(a: number, b: number) {
    const u = points[a], v = points[b];
    const axis = u[0] === v[0] ? 1 : u[1] === v[1] ? 0 : undefined;
    if (axis === undefined) return [a];
    const low = Math.min(u[axis], v[axis]), high = Math.max(u[axis], v[axis]);
    const interior = points.flatMap((p, i) => p[1 - axis] === u[1 - axis] && low < p[axis] && p[axis] < high ? [i] : []);
    const sign = Math.sign(v[axis] - u[axis]);
    return [a, ...interior.sort((i, j) => sign * (points[i][axis] - points[j][axis]))];
  }
  for (const [i, corners] of loops.entries()) {
    const loop = corners.flatMap((a, k) => split(a, corners[(k + 1) % corners.length]));
    if (loop.length < 3 || new Set(loop).size !== loop.length) throw Error('Invalid polygon');
    for (const [k, a] of loop.entries()) {
      const b = loop[(k + 1) % loop.length];
      const from = Math.min(a, b), to = Math.max(a, b);
      const edges = incidence.get(from) ?? new Map<number, number[]>();
      incidence.set(from, edges);
      const owners = edges.get(to) ?? [];
      if (owners.length > 1) throw Error('Ambiguous polygon edge');
      if (owners.length) {
        adj[i].add(owners[0]);
        adj[owners[0]].add(i);
      }
      owners.push(i);
      edges.set(to, owners);
    }
  }
  for (const [a, b] of contacts) {
    if (a === b || !adj[a] || !adj[b] || adj[a].has(b)) throw Error('Invalid face contact');
    adj[a].add(b);
    adj[b].add(a);
  }
  return adj.map(row => Object.freeze([...row].sort((a, b) => a - b)));
}

// Grow the storage square by one row and one column without moving
// earlier sites. Only an unchanged unit outline keeps its position on a
// different board size. A split or a new union receives a different site.
function site(n: number) {
  const side = Math.floor(Math.sqrt(n)), offset = n - side * side;
  return offset <= side ? { row: side, col: offset } : { row: 2 * side - offset, col: side };
}

function compile(format: PolygonFormat) {
  const { sizes, build } = layouts[format];
  const sites: Polygon[] = [];
  return Object.freeze(sizes.map(size => {
    const diagram: Diagram = build(size);
    const { faces, h, w } = diagram;
    const bridges = Object.freeze((diagram.bridges ?? []).map(({ ends, path }) => {
      path.forEach(p => Object.freeze(p));
      return Object.freeze({ ends: Object.freeze(ends), path: Object.freeze(path) });
    }));
    const markers = Object.freeze((diagram.markers ?? []).map(p => Object.freeze(p)));
    const adj = Object.freeze(neighbors(faces, [...bridges.map(b => b.ends), ...diagram.contacts ?? []]));
    const mapped = faces.map(face => {
      const same = sites.findIndex(other => other.cube?.z === face.cube?.z && other.cube?.x === face.cube?.x &&
        other.cube?.y === face.cube?.y && other.points.length === face.points.length &&
        other.points.every((v, i) => samePoint(v, face.points[i])));
      const position = site(same >= 0 ? same : sites.push(face) - 1);
      const points = Object.freeze(face.points.map(p => Object.freeze(p)));
      const cube = face.cube && Object.freeze(face.cube);
      return Object.freeze({ ...position, points, center: Object.freeze(face.center), span: face.span, cube });
    });
    const side = Math.ceil(Math.sqrt(sites.length));
    return Object.freeze({ size, h, w, side, faces: Object.freeze(mapped), adj, bridges, markers });
  }));
}

const cache = new Map<PolygonFormat, ReturnType<typeof compile>>();
export function polygonBoards(format: PolygonFormat) {
  let boards = cache.get(format);
  if (!boards) {
    boards = compile(format);
    cache.set(format, boards);
  }
  return boards;
}

export function polygonForGrid(format: PolygonFormat, h: number, w: number) {
  return h === w ? polygonBoards(format).find(board => board.side === h) : undefined;
}

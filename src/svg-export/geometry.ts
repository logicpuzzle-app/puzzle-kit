import { algorithm } from '../algorithms/runtime';
import { ExportError } from './errors';
import type { Board, Point, Segment } from './import';

type Sheet = Pick<Board, 'cols' | 'rows' | 'missing'>;
type Scale = { cell: number; margin: number; origin: Point };
type Frame = [x: number, y: number, dx: number, dy: number][];
type Stroke = { points: Point[]; moves: number[]; broken: boolean };

function compute<T>(print: object) {
  const result = algorithm<T>({ print });
  if (result === null) throw new ExportError('print.error.geometry');
  return result;
}

function grid({ cols, rows, missing }: Sheet) {
  return { cols, rows, missing: Array.from(missing ?? []) };
}

export function cutouts(sheet: Sheet, erased: Point[], borders: Segment[]) {
  return compute<number[]>({ cutouts: { grid: grid(sheet), erased, borders } });
}

export function gridGeometry(sheet: Sheet, outset?: number) {
  return compute<{ lines: [number, number, number, number][]; frames: Frame[] }>({
    rim: { grid: grid(sheet), outset },
  });
}

// Import interns endpoints. Use the original point objects when mapping
// back so equal coordinates cannot accidentally close a path. Every new
// tip from clipping a stroke belongs only to that occurrence.
export function paths(segments: Segment[], join = true, trim?: Sheet) {
  if (!segments.length) return [];
  const points: Point[] = [];
  const slots = new Map<Point, number>();
  const edges = new Map<Segment, number>();
  function endpoint(p: Point) {
    const slot = slots.get(p);
    if (slot !== undefined) return slot;
    slots.set(p, points.length);
    return points.push(p) - 1;
  }
  const records = segments.map((s) => {
    if (!edges.has(s)) edges.set(s, edges.size);
    return [edges.get(s)!, endpoint(s[0]), endpoint(s[1])];
  });
  const result = compute<{ added: Point[]; paths: number[][] }>({
    lines: { points, records, join, trim: trim && grid(trim) },
  });
  const all = points.concat(result.added);
  return result.paths.map((path) => path.map((i) => {
    if (!all[i]) throw new ExportError('print.error.geometry');
    return all[i];
  }));
}

export function centerStrokes(
  paths: Point[][], scale: Scale, circles: Iterable<Point>,
  compass: [Point, number, number][], offset: number,
) {
  const { overlap, strokes } = compute<{ overlap: boolean; strokes: Stroke[] }>({
    gaps: {
      paths: paths.map((p) => [p, p[0] === p.at(-1)]),
      circles: [...circles], compass, offset, ...scale,
    },
  });
  if (strokes.length !== paths.length) throw new ExportError('print.error.geometry');
  return { overlap, strokes: strokes.map((s) => ({ ...s, moves: new Set(s.moves) })) };
}

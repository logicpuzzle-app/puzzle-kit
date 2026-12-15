import type { Point, SpecialElement, SymbolElement } from '../types';
import { normalizeBoardRotation } from './boardLayout';
import { resolveBoardPoint, resolveCellPath } from './lineReferences';
import type { ResolveContext } from './pointResolver';

function comparePaths(a: Point[], b: Point[]) {
  // A missing/ambiguous placement has no position. Keep these entries accessible
  // at the end, and preserve source order for coincident or unresolved objects.
  if (!a.length || !b.length) return Number(!a.length) - Number(!b.length);
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const delta = a[i].y - b[i].y || a[i].x - b[i].x;
    if (delta) return delta;
  }
  return a.length - b.length;
}

/** Top to bottom, then left to right as drawn. Pan and zoom preserve ordering. */
export function orderAnnotations<T extends SymbolElement | SpecialElement>(
  records: readonly T[], board: ResolveContext,
): T[] {
  const degrees = normalizeBoardRotation(board.grid.boardRotation);
  const radians = degrees * Math.PI / 180;
  const cos = degrees === 90 || degrees === 270 ? 0 : Math.cos(radians);
  const sin = degrees === 0 || degrees === 180 ? 0 : Math.sin(radians);
  function project({ x, y }: Point): Point {
    return { x: x * cos - y * sin, y: x * sin + y * cos };
  }
  const entries = records.map(record => {
    if ('points' in record) {
      return { record, path: resolveCellPath(record.points, board).map(project) };
    }
    const point = resolveBoardPoint(record.cellId, record.pointType, board);
    return { record, path: point ? [project(point.position)] : [] };
  });
  entries.sort((a, b) => comparePaths(a.path, b.path));
  return entries.map(entry => entry.record);
}

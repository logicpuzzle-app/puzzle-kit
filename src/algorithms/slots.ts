import type { RectangularBoard } from '../constraints/helpers/rectangularBoard';
import { algorithm } from './runtime.js';

/** Local to one entity kind on one board for one synchronous calculation.
 * Index order is immaterial to geometry. It is never serialized as identity. */
export function slots(keys: Iterable<string>) {
  const ids = Array.from(keys);
  const byId = new Map(ids.map((id, index) => [id, index]));
  if (byId.size !== ids.length) return null;
  return {
    ids, byId,
    resolve(indices: number[]) {
      const result: string[] = [];
      for (const i of indices) {
        if (!Number.isInteger(i) || i < 0 || i >= ids.length) return null;
        result.push(ids[i]);
      }
      return result;
    },
  };
}

/** An explicit, complete mask is required. Only the counts leave this call. */
export function neighborCounts(board: RectangularBoard, occupied: ReadonlyMap<string, boolean>) {
  const scope = slots(board.cells.keys());
  if (!scope || scope.ids.length !== occupied.size) return null;
  const adj = [], mask = [];
  for (const id of scope.ids) {
    const cell = board.cells.get(id);
    const present = occupied.get(id);
    if (!cell || present === undefined) return null;
    adj.push(Array.from(cell.neighbors, key => scope.byId.get(key)));
    mask.push(present);
  }
  const counts = algorithm<number[]>({ neighborCounts: { adj, occupied: mask } });
  if (!counts || counts.length !== mask.length) return null;
  return new Map(scope.ids.map((id, i) => [id, counts[i]]));
}

export function connectedCells(board: RectangularBoard, keys: Iterable<string>,
  connected: (a: string, b: string) => boolean): string[][] | null {
  const scope = slots(keys);
  if (!scope) return null;
  const components: number[][] = [];
  for (const id of scope.ids) {
    const cell = board.cells.get(id);
    if (!cell) return null;
    const links: number[] = [];
    for (const neighbor of cell.neighbors) {
      if (!board.cells.has(neighbor)) return null;
      const slot = scope.byId.get(neighbor);
      if (slot !== undefined && connected(id, neighbor)) links.push(slot);
    }
    components.push(links);
  }
  const groups = algorithm<number[][]>({ components });
  if (!groups) return null;
  const resolved: string[][] = [];
  for (const group of groups) {
    const cells = scope.resolve(group);
    if (!cells) return null;
    resolved.push(cells);
  }
  return resolved;
}

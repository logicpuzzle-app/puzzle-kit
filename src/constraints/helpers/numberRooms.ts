import type { GridConfig } from '../../types';
import { getLitsMappedRooms } from './lits';
import { getLitsBorders, type LitsContext } from './litsBorders';
import { connectedCells } from '../../algorithms/slots.js';
import { pair, type Lattice } from './lattice';

export function blockSize(grid: GridConfig) {
  const { rows, cols, blockRows, blockCols } = grid;
  if (blockRows && blockCols && rows % blockRows === 0 && cols % blockCols === 0 &&
      (rows !== cols || blockRows * blockCols === rows)) return [blockRows, blockCols];
  if (rows !== cols) return [rows, cols];
  let height = Math.floor(Math.sqrt(rows));
  while (rows % height) height--;
  return [height, rows / height];
}

/** Logical unit boundaries shared by validation and the integer variable model.
 * Explicit partitions take precedence over the regular block decoration. */
export function numberRooms(ctx: LitsContext, b: Lattice, unused: Set<string>) {
  const edges = getLitsBorders(ctx, b);
  if (!edges) return null;
  const map = ctx.puzzle.problem.roomMap;
  const mapped = map && Object.keys(map).length ? getLitsMappedRooms(ctx, b) : undefined;
  if (mapped === null) return null;
  const blocked = new Set(edges.blocked);
  const custom = blocked.size || mapped && mapped.size > 1;
  const [height, width] = blockSize(ctx.grid);
  const sameBlock = (a: string, c: string) => {
    const x = b.cells.get(a)!, y = b.cells.get(c)!;
    return Math.floor((x.row-b.top)/height) === Math.floor((y.row-b.top)/height) &&
      Math.floor((x.col-b.left)/width) === Math.floor((y.col-b.left)/width);
  };
  for (const [key, edge] of edges.between) {
    const [a, c] = edge.cells;
    if (custom ? mapped && map![a] !== map![c] : !sameBlock(a, c)) blocked.add(key);
  }
  const active = Array.from(b.cells.keys()).filter(id => !unused.has(id));
  const rooms = connectedCells(b, active, (a, c) => !blocked.has(pair(a, c)));
  if (!rooms) return null;
  const owner = new Map<string, string[]>();
  for (const group of rooms) for (const id of group) owner.set(id, group);
  for (const key of blocked) {
    const [a, c] = edges.between.get(key)!.cells;
    if (owner.has(a) && owner.get(a) === owner.get(c)) return null;
  }
  return { rooms, owner, blocked };
}

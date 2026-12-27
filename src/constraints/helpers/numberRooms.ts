import { PairSet } from '../../utils/endpointPairs.js';
import { algorithm } from '../../algorithms/runtime.js';
import type { GridConfig } from '../../types';
import { getLitsMappedRooms } from './lits';
import { getLitsBorders, type LitsContext } from './litsBorders';
import { connectedCells } from '../../algorithms/slots.js';
import { pair, type Lattice } from './lattice';

export function blockSize(grid: GridConfig) {
  const { rows, cols, blockRows, blockCols } = grid;
  return algorithm<[number, number]>({ block: [rows, cols, blockRows ?? 0, blockCols ?? 0] });
}

/** Logical unit boundaries shared by validation and the integer variable model.
 * Explicit partitions take precedence over the regular block decoration. */
export function numberRooms(ctx: LitsContext, b: Lattice, unused: Set<string>) {
  const edges = getLitsBorders(ctx, b);
  if (!edges) return null;
  const map = ctx.puzzle.problem.roomMap;
  const mapped = map && Object.keys(map).length ? getLitsMappedRooms(ctx, b) : undefined;
  if (mapped === null) return null;
  const blocked = new PairSet(edges.blocked);
  const custom = blocked.size || mapped && mapped.size > 1;
  const { rows, cols, blockRows, blockCols } = ctx.grid;
  const regions = new Map<string, number>();
  if (!custom) {
    const labels = algorithm<number[]>({ blockMap: [rows, cols, blockRows ?? 0, blockCols ?? 0] });
    if (!labels || labels.length !== rows * cols || b.h !== rows || b.w !== cols) return null;
    // Keep holes in the rectangular sample. Never compact rows to address a block.
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const cell = b.cell(r, c);
      if (cell) regions.set(cell.id, labels[r * cols + c]);
    }
    if (regions.size !== b.cells.size) return null;
  }
  for (const [key, edge] of edges.between) {
    const [a, c] = edge.cells;
    if (custom ? mapped && map![a] !== map![c] : regions.get(a) !== regions.get(c)) blocked.add(key);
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

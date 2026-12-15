import { blackCells, cellLabels, lattice } from './lattice';
import type { LitsContext } from './litsBorders';

/** Split rows and columns at walls and gaps, then light each segment once.
 * Both the visual guide and all three checks consume this same calculation. */
export function illumination(ctx: LitsContext) {
  const b = lattice(ctx);
  if (!b) return null;
  const { problem, answer } = ctx.puzzle;
  const walls = blackCells(b, problem), labels = cellLabels(b, problem);
  if (!walls || !labels) return null;
  for (const [id, value] of labels) {
    if (!/^[0-4?]$/.test(value)) return null;
    walls.add(id);
  }
  const lamps = new Set<string>();
  const lit = new Set<string>();
  let conflict: string[] | undefined;
  for (const symbol of Object.values(answer.symbols)) {
    if (symbol.symbolType !== 'circle' || (symbol.pointType && symbol.pointType !== 'cell')) continue;
    const id = symbol.cellId;
    if (!b.cells.has(id) || lamps.has(id)) return null;
    if (walls.has(id)) conflict ??= [id];
    lamps.add(id);
  }
  for (const line of [...b.rows, ...b.columns]) {
    let start = 0;
    let lamp: string | undefined;
    function finish(end: number) {
      if (lamp !== undefined) for (let i = start; i < end; i++) lit.add(line[i]);
      lamp = undefined;
    }
    for (const [i, id] of line.entries()) {
      if (walls.has(id) || i && !b.cells.get(id)!.neighbors.includes(line[i-1])) {
        finish(i);
        start = walls.has(id) ? i + 1 : i;
      }
      if (walls.has(id) || !lamps.has(id)) continue;
      if (lamp !== undefined) conflict ??= [lamp, id];
      lamp = id;
    }
    finish(line.length);
  }
  return { b, lamps, lit, walls, labels, conflict };
}

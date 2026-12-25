import { cardinalArrows } from '../../constraints/helpers/relationMarks';
import { sampleRooms, slotPairs } from '../rooms';
import type { Evidence, Input } from './profiles';

const shift = { up: [-1, 0], right: [0, 1], down: [1, 0], left: [0, -1] } as const;

export function nextCell(i: number, direction: unknown, h: number, w: number) {
  const arrow = cardinalArrows.find(a => a.value === direction || a.token === direction);
  if (!arrow) return;
  const [dy, dx] = shift[arrow.token];
  const r = Math.floor(i / w) + dy, c = i % w + dx;
  if (r >= 0 && c >= 0 && r < h && c < w) return r * w + c;
}

export function digitEvidence({ puzzle: { h, w, cells, borders }, values, judge }: Input): Evidence | undefined {
  const excluded = new Set(cells.flatMap((c, i) => typeof c === 'string' ? [i] : []));
  const rooms = sampleRooms(h, w, borders, false, excluded);
  for (const room of rooms) {
    const seen = new Map<number, number>();
    for (const i of room) {
      const digit = values[i];
      if (!digit) continue;
      const previous = seen.get(digit);
      if (previous !== undefined) return { reason: 'room-repeat', cells: [previous, i] };
      seen.set(digit, i);
    }
  }
  for (const [a, b] of slotPairs(h, w)) {
    if (values[a] && values[a] === values[b]) return { reason: 'adjacent-repeat', cells: [a, b] };
  }
  for (const i of excluded) {
    if (cells[i] === 'wall') continue;
    const target = nextCell(i, cells[i], h, w);
    if (target === undefined || excluded.has(target)) continue;
    const n = values[target];
    if (!n) continue;
    for (const arrow of cardinalArrows) {
      const j = nextCell(i, arrow.token, h, w);
      if (j !== undefined && j !== target && (values[j] ?? 0) >= n)
        return { reason: 'arrow-maximum', cells: [i, target, j] };
    }
  }
  const empty = cells.flatMap((_, i) => !excluded.has(i) && !values[i] ? [i] : []);
  if (judge && empty.length) return { reason: 'missing-digit', cells: empty };
}

export function arrowEvidence({ puzzle: { h, w, cells, borders }, values }: Input): Evidence | undefined {
  const pending = cells.indexOf('question');
  if (pending >= 0) return { reason: 'undirected-arrow', cells: [pending] };
  const rooms = sampleRooms(h, w, borders);
  const owner: number[] = [];
  for (const [n, room] of rooms.entries()) {
    const arrows = room.filter(i => !!values[i]);
    if (arrows.length > 1) return { reason: 'multiple-arrows', cells: arrows };
    room.forEach(i => { owner[i] = n; });
  }
  const neighbors = rooms.map(() => new Set<number>());
  for (const [i, j] of slotPairs(h, w)) {
    neighbors[owner[i]].add(owner[j]);
    neighbors[owner[j]].add(owner[i]);
  }
  for (const [i, direction] of values.entries()) {
    if (!direction) continue;
    let j = nextCell(i, direction, h, w);
    // A blank could still supply the matching arrow during a partial check.
    while (j !== undefined && values[j] === 0) j = nextCell(j, direction, h, w);
    if (j === undefined) return { reason: 'arrow-pair', cells: [i] };
    const other = values[j];
    if (other === null) continue;
    if (Math.abs(direction - other) !== 2) return { reason: 'arrow-pair', cells: [i, j] };
    if (neighbors[owner[i]].has(owner[j])) return { reason: 'facing-rooms', cells: [i, j] };
  }
  const blocked = rooms.find(room => room.every(i => values[i] === 0));
  if (blocked) return { reason: 'missing-arrow', cells: blocked };
}

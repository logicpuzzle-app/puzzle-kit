import { closedCircuits } from './circuits';
import { sampleRooms, slotPairs } from '../rooms';
import type { Evidence, Input, Pair } from './profiles';

export function pathEvidence({ kind, puzzle, values }: Input): Evidence | undefined {
  const { h, w, cells, borders } = puzzle;
  const pairs = slotPairs(h, w);
  if (pairs.length !== values.length) return;
  const through = cells.map(() => [] as number[]);
  const possible = cells.map(() => [] as number[]);
  for (const [i, [a, b]] of pairs.entries()) {
    if (values[i] !== 0) { possible[a].push(b); possible[b].push(a); }
    if (values[i] === 1) { through[a].push(b); through[b].push(a); }
  }
  const incident = (i: number) => through[i].map((j): Pair => [i, j]);
  for (const [i, ends] of through.entries()) {
    if (kind !== 'lasso' && ends.length > 2)
      return { reason: 'line-branch', cells: [i], cellSegments: incident(i) };
    if (kind === 'lasso' && ends.length === 3 && possible[i].length < 4)
      return { reason: 'line-cross', cells: [i], cellSegments: incident(i) };
  }
  if (kind !== 'detour' && values.every(v => v === 0)) return { reason: 'no-loop', cells: [] };
  for (const [i, ends] of through.entries()) {
    if (possible[i].length < 2 && (ends.length === 1 || kind === 'detour'))
      return { reason: kind === 'detour' ? 'line-required' : 'line-end', cells: [i], cellSegments: incident(i) };
  }
  // A crossing visits one cell. For Detour a turn needs one horizontal
  // and one vertical edge. A confirmed straight pair rules out a turn.
  const bend = (i: number, adjacent: number[]) => adjacent.some(j => j % w === i % w) &&
    adjacent.some(j => j % w !== i % w);
  if (kind !== 'lasso' || !values.includes(null)) {
    for (const { members, lines } of closedCircuits(through)) {
      const loop = [...members];
      if (kind === 'lasso') {
        if (loop.filter(i => bend(i, through[i])).length !== 4)
          return { reason: 'loop-shape', cells: [], cellSegments: lines };
      } else if (kind === 'detour' && loop.length < cells.length) {
        return { reason: 'early-loop', cells: [], cellSegments: lines };
      } else if (kind === 'country') {
        const other = through.findIndex((ends, i) => ends.length > 0 && !members.has(i));
        if (other >= 0) return { reason: 'separate-lines', cells: [other], cellSegments: lines };
      }
    }
  }
  for (const room of sampleRooms(h, w, borders)) {
    const clues = room.filter(i => cells[i] !== null);
    if (clues.length !== 1) continue;
    const n = cells[clues[0]];
    if (typeof n !== 'number' || kind === 'country' && n === 0) continue;
    const definite = room.filter(i => kind === 'detour' ? bend(i, through[i]) : through[i].length > 0);
    const available = room.filter(i => kind === 'detour'
      ? bend(i, through[i].length === 2 ? through[i] : possible[i]) : possible[i].length >= 2);
    if (definite.length > n || available.length < n) return {
      reason: kind === 'detour' ? 'room-bends' : 'room-visits', cells: room,
      cellSegments: definite.flatMap(incident),
    };
  }
  if (kind === 'country') for (const [i, [a, b]] of pairs.entries()) {
    if (borders?.[i] && possible[a].length < 2 && possible[b].length < 2)
      return { reason: 'border-unvisited', cells: [a, b] };
  }
}

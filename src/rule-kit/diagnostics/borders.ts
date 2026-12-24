import { shortestPath } from './circuits';
import { splitClue } from '../boardPlan';
import { sampleRoomGraph, slotPairs } from '../rooms';
import { nextCell } from './arrows';
import { checkBend, chocolateShape, compareLetters, rectangle } from './outlines';
import type { Evidence, Input, Pair } from './profiles';

/** Convert the two adjacent cell slots to the ends of their shared side in
 * the external vertex array. Board references are resolved after diagnosis. */
function side([a, b]: Pair, w: number): Pair {
  const topLeft = Math.floor(a / w) * (w + 1) + a % w;
  return a % w === b % w ? [topLeft + w + 1, topLeft + w + 2] : [topLeft + 1, topLeft + w + 2];
}

export function borderEvidence({ kind, puzzle: { h, w, cells }, values, numeric }: Input): Evidence | undefined {
  const pairs = slotPairs(h, w);
  if (pairs.length !== values.length) return;
  const clues = cells.map(value => splitClue(numeric, cells.length, value));
  const mark = (i: number) => clues[i]?.mark ?? cells[i];
  const digit = (i: number) => {
    const value = clues[i]?.digit ?? cells[i];
    return value === '?' ? 'question' : clues[i] ? Number(value) : value;
  };
  if (kind === 'photo' || kind === 'bends') for (const [k, pair] of pairs.entries()) {
    if (values[k] !== 1) continue;
    const [a, b] = pair;
    const location = { cells: [a, b], vertexSegments: [side(pair, w)] };
    if (kind === 'photo' && mark(a) === 'circle' && mark(b) === 'circle')
      return { ...location, reason: 'separated-circles' };
    if (kind === 'bends' && (typeof cells[a] === 'string' && nextCell(a, cells[a], h, w) === b ||
        typeof cells[b] === 'string' && nextCell(b, cells[b], h, w) === a))
      return { ...location, reason: 'arm-end' };
  }

  if (kind === 'tatami') {
    const meetings = new Map<number, Pair[]>();
    for (const [i, pair] of pairs.entries()) {
      if (values[i] !== 1) continue;
      const line = side(pair, w);
      for (const v of line) {
        const lines = meetings.get(v) ?? [];
        lines.push(line);
        if (lines.length === 4) return { reason: 'four-mats', vertices: [v], vertexSegments: lines, cells: [] };
        meetings.set(v, lines);
      }
    }
  }

  // Only explicit non-borders join cells during a progress check. A
  // component can still grow across any undecided side to a different one.
  const excluded = new Set(cells.flatMap((c, i) => c === 'unused' ? [i] : []));
  const { rooms, labels: owner, links } = sampleRoomGraph(h, w, values.map(v => v === 0 ? 0 : 1), false, excluded);
  const open = new Set<number>();
  for (const [k, [a, b]] of pairs.entries()) {
    if (owner[a] < 0 || owner[b] < 0) continue;
    if (values[k] === 1 && owner[a] === owner[b]) {
      // Exclude branches off the route that connects the two sides.
      const route = shortestPath(links, a, b);
      if (route) return { reason: 'internal-border', cells: route, vertexSegments: [side([a, b], w)] };
    }
    if (values[k] === null && owner[a] !== owner[b]) {
      open.add(owner[a]);
      open.add(owner[b]);
    }
  }
  const compare = kind === 'letters' ? compareLetters(w) : undefined;
  for (const [n, room] of rooms.entries()) {
    const closed = !open.has(n);
    if (kind === 'letters') {
      const labels = room.filter(i => cells[i] !== null);
      if (labels.length > 1) return { reason: 'multiple-letters', cells: labels };
      if (closed && !labels.length) return { reason: 'missing-letter', cells: room };
      const label = cells[labels[0]];
      if (closed && typeof label === 'string') {
        const conflict = compare?.(room, labels[0], label);
        if (conflict) return conflict;
      }
      continue;
    }
    if (kind === 'bends') {
      const corners = room.filter(i => typeof cells[i] === 'number' || cells[i] === 'circle');
      if (corners.length > 1) return { reason: 'two-corners', cells: corners };
      const size = cells[corners[0]];
      if (typeof size === 'number' && (size < room.length || closed && size !== room.length))
        return { reason: 'bend-size', cells: room };
      if (closed) {
        const conflict = checkBend(room, { h, w, cells }, corners[0]);
        if (conflict) return conflict;
      }
      continue;
    }
    if (kind === 'chocolate') {
      const gray = room.filter(i => mark(i) === 'gray');
      for (const i of room) {
        const size = digit(i);
        const count = mark(i) === 'gray' ? gray.length : room.length - gray.length;
        if (typeof size === 'number' && (count > size || closed && count !== size))
          return { reason: 'color-count', cells: room };
      }
      if (closed) {
        const conflict = chocolateShape(room, w, gray);
        if (conflict) return conflict;
      }
      continue;
    }
    const numbers = room.filter(i => typeof digit(i) === 'number' || digit(i) === 'question');
    if (numbers.length > 1) return { reason: 'multiple-clues', cells: numbers };
    if (closed && !numbers.length) return { reason: 'missing-clue', cells: room };
    const size = numbers.length ? digit(numbers[0]) : undefined;
    if (kind === 'tatami') {
      if (room.some(i => i % w !== room[0] % w) && room.some(i => Math.floor(i / w) !== Math.floor(room[0] / w)))
        return { reason: 'mat-width', cells: room };
      if (closed && size === room.length) return { reason: 'mat-length', cells: room };
    } else if (kind === 'photo' && closed && !rectangle(room, w)) {
      return { reason: 'photo-shape', cells: room };
    } else if (kind === 'photo' && typeof size === 'number') {
      const circles = room.filter(i => mark(i) === 'circle').length;
      if (circles > size || closed && circles !== size) return { reason: 'photo-count', cells: room };
    }
  }
}

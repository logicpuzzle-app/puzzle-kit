import { closedCircuits } from './circuits';
import { whiteCorner } from './whiteCorners';
import { orderedPairs } from '../markedPairs';
import { slotPairs } from '../rooms';
import type { Evidence, Input, Pair } from './profiles';

export function triangleEvidence(input: Input): Evidence | undefined {
  const { values, puzzle: { h, w, cells } } = input;
  const adjacent = cells.map(() => [] as number[]);
  for (const [a, b] of slotPairs(h, w)) {
    if (cells[b] === null) adjacent[a].push(b);
    if (cells[a] === null) adjacent[b].push(a);
  }
  for (const [i, clue] of cells.entries()) {
    if (typeof clue !== 'number') continue;
    const neighbors = adjacent[i];
    const placed = neighbors.filter(j => !!values[j]);
    if (placed.length > clue || neighbors.filter(j => values[j] !== 0).length < clue)
      return { reason: 'triangle-count', cells: [i, ...neighbors] };
  }
  if (values.every(v => v === 0)) return { reason: 'missing-triangle', cells: [] };
  return whiteCorner(input);
}

// Find one cycle and return only its edges, excluding branches growing from it.
function cycle(count: number, lines: Pair[]): Pair[] | undefined {
  const parent = Array.from({ length: count }, (_, i) => i);
  const links = parent.map(() => [] as number[]);
  function root(i: number) {
    while (i !== parent[i]) i = parent[i];
    return i;
  }
  for (const [a, b] of lines) {
    const x = root(a), y = root(b);
    if (x === y) {
      const queue = [a];
      const before = new Map([[a, a]]);
      for (const i of queue) {
        if (i === b) {
          const loop: Pair[] = [[a, b]];
          for (let v = b; v !== a; v = before.get(v)!) loop.push([v, before.get(v)!]);
          return loop;
        }
        for (const v of links[i]) if (!before.has(v)) { before.set(v, i); queue.push(v); }
      }
      return;
    }
    parent[x] = y;
    links[a].push(b);
    links[b].push(a);
  }
}

export function diagonalEvidence({ puzzle: { w, vertexClues }, values, judge }: Input): Evidence | undefined {
  if (!vertexClues) return;
  const touching = vertexClues.map(() => [] as number[]);
  const possible = vertexClues.map(() => [] as number[]);
  const placed: Pair[] = [];
  const empty: number[] = [];
  for (const [i, n] of values.entries()) {
    // Zero is an omitted diagonal on submission, never an explicit exclusion.
    const a = i + Math.floor(i / w);
    const diagonal: Pair = [a, a + w + 2], opposite: Pair = [a + 1, a + w + 1];
    if (!n) {
      empty.push(i);
      for (const v of [...diagonal, ...opposite]) possible[v].push(i);
    } else {
      const line = n === 1 ? diagonal : opposite;
      placed.push(line);
      for (const v of line) { touching[v].push(i); possible[v].push(i); }
    }
  }
  for (const [v, n] of vertexClues.entries()) {
    if (typeof n !== 'number') continue;
    if (touching[v].length > n || possible[v].length < n) {
      const cells = touching[v].length > n ? touching[v] : values.flatMap((_, i) => {
        const a = i + Math.floor(i / w);
        return [a, a + 1, a + w + 1, a + w + 2].includes(v) ? [i] : [];
      });
      return { reason: 'diagonal-count', cells, vertices: [v] };
    }
  }
  const loop = cycle(vertexClues.length, placed);
  if (loop) return { reason: 'diagonal-cycle', cells: [], vertexSegments: loop };
  if (judge && empty.length) return { reason: 'missing-diagonal', cells: empty };
}

export function angleEvidence({ puzzle: { w, vertexClues }, values }: Input): Evidence | undefined {
  if (!vertexClues) return;
  const marks = vertexClues.flatMap((v, i) => v === null ? [] : [i]);
  const x = (i: number) => i % (w + 1), y = (i: number) => Math.floor(i / (w + 1));
  const side = (a: number, b: number, v: number) =>
    (x(b) - x(a)) * (y(v) - y(a)) - (y(b) - y(a)) * (x(v) - x(a));
  const dot = (a: number, b: number, v: number) =>
    (x(a) - x(v)) * (x(b) - x(v)) + (y(a) - y(v)) * (y(b) - y(v));
  const neighbors = vertexClues.map(() => [] as number[]);
  const possible = vertexClues.map(() => 0);
  const lines: Pair[] = [];
  let slot = 0;
  for (const [a, b] of orderedPairs(marks)) {
    const v = values[slot++];
    if (v !== 0) { ++possible[a]; ++possible[b]; }
    if (v !== 1) continue;
    const skipped = marks.find(i => side(a, b, i) === 0 && dot(a, b, i) < 0);
    if (skipped !== undefined) return {
      reason: 'skipped-mark', vertices: [skipped], cells: [], vertexSegments: [[a, b]],
    };
    neighbors[a].push(b);
    neighbors[b].push(a);
    for (const i of [a, b]) if (neighbors[i].length > 2) return {
      reason: 'vertex-branch', vertices: [i], cells: [], vertexSegments: neighbors[i].map(j => [i, j]),
    };
    for (const [c, d] of lines) {
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0)
        return { reason: 'crossing-segments', cells: [], vertexSegments: [[a, b], [c, d]] };
    }
    lines.push([a, b]);
  }
  for (const v of marks) {
    if (neighbors[v].length !== 2 || vertexClues[v] === 'question') continue;
    const [a, b] = neighbors[v];
    const p = dot(a, b, v);
    const angle = p > 0 ? 'acute' : p < 0 ? 'obtuse' : 'right-angle';
    if (vertexClues[v] !== angle || !side(a, b, v)) return {
      reason: 'wrong-angle', cells: [], vertices: [v], vertexSegments: [[a, v], [v, b]],
    };
  }
  for (const { members, lines } of closedCircuits(neighbors)) {
    const lost = marks.find(i => !members.has(i));
    if (lost !== undefined)
      return { reason: 'isolated-mark', cells: [], vertices: [lost], vertexSegments: lines };
  }
  const end = marks.find(i => possible[i] < 2);
  if (end !== undefined) return { reason: 'vertex-end', cells: [], vertices: [end] };
}

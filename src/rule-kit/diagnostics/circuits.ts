import type { Pair } from './profiles';

/** Each node of an isolated cycle has already used both sides. Do not
 * assume a turn at a four-way crossing, or close an undecided path. */
export function* closedCircuits(through: number[][]) {
  const seen = new Set<number>();
  for (const [start, ends] of through.entries()) {
    if (ends.length !== 2 || seen.has(start)) continue;
    const members = new Set([start]);
    const lines: Pair[] = [];
    let closed = true;
    for (const i of members) {
      seen.add(i);
      if (through[i].length !== 2) closed = false;
      for (const j of through[i]) {
        members.add(j);
        if (i < j) lines.push([i, j]);
      }
    }
    if (closed) yield { members, lines };
  }
}

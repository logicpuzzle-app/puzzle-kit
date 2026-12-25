import type { GridConfig, PuzzleElements } from '../types';
import { markedSegment } from '../constraints/helpers/markedVertices';
import { litsBorderKey } from '../constraints/helpers/litsBorders';
import { vertexRows } from './vertexClues';

export function* orderedPairs<T>(marked: readonly T[]) {
  for (const [i, from] of marked.entries()) {
    for (let j = i + 1; j < marked.length; ++j) yield [from, marked[j]] as const;
  }
}

/** The provider enumerates every unordered pair of printed points, even
 * when another point lies between them. A segment never names a grid edge.
 * Keep only the marked vertices until a request or a result needs the pairs. */
function markedPairs(grid: GridConfig, clues: readonly unknown[] | undefined, session?: Parameters<typeof vertexRows>[1]) {
  const keys = vertexRows(grid, session).flat();
  if (!clues || keys.length !== clues.length) throw Error('Invalid vertex layout');
  const marked = keys.filter((_, i) => clues[i] !== null);
  return { marked, pairs: () => orderedPairs(marked) };
}

export function markedRoutes(grid: GridConfig, clues: readonly unknown[] | undefined) {
  const { pairs } = markedPairs(grid, clues);
  return Array.from(pairs(), ([from, to]) => [{
    key: litsBorderKey(from, to),
    placement: { from, to, fromType: 'vertex', toType: 'vertex', lineTarget: 'edge' } as const,
  }]);
}

export function readMarkedAnswer(grid: GridConfig, clues: readonly unknown[] | undefined,
  session: NonNullable<Parameters<typeof vertexRows>[1]>, answer: PuzzleElements, blank: null | 0) {
  const { marked, pairs } = markedPairs(grid, clues, session);
  const allowed = new Set(marked);
  const selected = new Set<string>();
  for (const [id, line] of Object.entries(answer.lines)) {
    const key = markedSegment(line, allowed);
    if (id !== line.id || key === undefined || selected.has(key)) throw Error('Missing or repeated marked segment');
    selected.add(key);
  }
  return { vertexLine: Array.from(pairs(), ([from, to]) => selected.has(litsBorderKey(from, to)) ? 1 : blank) };
}

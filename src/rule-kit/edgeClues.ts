import type { BoundaryClue, LineElement, PuzzleElements } from '../types';
import type { LitsBorders } from '../constraints/helpers/litsBorders';
import { pair } from '../constraints/helpers/lattice';

export const boundaryClues = ['room-wall', 'tile-seam'] as const;
export const isBoundaryTool = (key: string) => boundaryClues.some(kind => key === 'edge-' + kind);
export function isBoundaryClue(value: unknown): value is BoundaryClue {
  return boundaryClues.some(kind => value === kind);
}

export function boundaryAppearance(boundaryClue?: BoundaryClue):
    Pick<LineElement, 'boundaryClue' | 'style' | 'thickness' | 'color'> {
  if (boundaryClue === 'room-wall') return { boundaryClue, style: 'solid', thickness: 'thick', color: '#000000' };
  if (boundaryClue === 'tile-seam') return { boundaryClue, style: 'dashed', thickness: 'normal', color: '#007f9c' };
  return { style: 'solid', thickness: 'normal', color: '#000000' };
}

/** One clue belongs to exactly one internal edge. Only the wire format
 * indexes the resulting values by its ordered cell pairs. */
export function projectBoundaryClues(problem: PuzzleElements, edges: LitsBorders, pairs: [string, string][]) {
  const clues = new Map<string, BoundaryClue>();
  for (const line of Object.values(problem.lines)) {
    const resolved = edges.resolveLine(line);
    if (!isBoundaryClue(line.boundaryClue) || resolved?.length !== 1 ||
        resolved[0].cells.length !== 2 || clues.has(resolved[0].id))
      throw Error('Invalid or overlapping boundary clue');
    clues.set(resolved[0].id, line.boundaryClue);
  }
  return pairs.map(([a, b]) => {
    const edge = edges.between.get(pair(a, b));
    if (!edge) throw Error('Missing shared edge');
    return clues.get(edge.id) ?? null;
  });
}

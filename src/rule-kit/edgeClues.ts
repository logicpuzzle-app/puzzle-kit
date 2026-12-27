import type { PairMode } from '../types/boundaryClue.js';
import type { BoundaryClue, LineElement, PuzzleElements } from '../types';
import type { LitsBorders } from '../constraints/helpers/litsBorders';
import { sharedEdge, type PointPair } from './lineSlots';
import { isBoundaryClue } from './cluePlan.js';

export function boundaryAppearance(boundaryClue?: BoundaryClue):
    Pick<LineElement, 'boundaryClue' | 'style' | 'thickness' | 'color'> {
  if (boundaryClue === 'equal-dot' || boundaryClue === 'equal-gap')
    return { boundaryClue, style: 'solid', thickness: 'normal', color: '#000000' };
  if (boundaryClue === 'room-wall' || boundaryClue === 'different-wall') return { boundaryClue, style: 'solid', thickness: 'thick', color: '#000000' };
  if (boundaryClue === 'tile-seam') return { boundaryClue, style: 'dashed', thickness: 'normal', color: '#007f9c' };
  return { style: 'solid', thickness: 'normal', color: '#000000' };
}

/** One clue belongs to exactly one internal edge. Only the wire format
 * indexes the resulting values by its ordered cell pairs. */
export function projectBoundaryClues(problem: PuzzleElements, edges: LitsBorders, pairs: PointPair[], mode?: PairMode) {
  const clues = new Map<string, BoundaryClue>();
  const lines = Object.values(problem.lines);
  const paths = edges.resolveLines(lines);
  if (!paths) throw Error('Invalid or overlapping boundary clue');
  for (const [i, line] of lines.entries()) {
    const resolved = paths[i];
    if (!isBoundaryClue(line.boundaryClue, mode) || resolved.length !== 1 ||
        resolved[0].cells.length !== 2 || clues.has(resolved[0].id))
      throw Error('Invalid or overlapping boundary clue');
    clues.set(resolved[0].id, line.boundaryClue);
  }
  return pairs.map(cells => clues.get(sharedEdge(edges, cells).id) ?? null);
}

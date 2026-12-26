import type { LineElement } from '../../types';
import type { DivisionClue } from '../types';
import { divisionClues } from './divisionClues';
import { borders, lattice, type Lattice } from './lattice';
import { litsReferenceMode, type LitsContext } from './litsBorders';

/** Resolve untyped legacy strokes through the active board once. Frame
 * edges and edges alongside a hole are already boundaries, never answers. */
export function divisionLayout(ctx: LitsContext, kind: DivisionClue,
  board: Lattice | null = lattice({ ...ctx, referenceMode: litsReferenceMode(ctx) })) {
  if (!board) return null;
  const hints = divisionClues(kind, board, ctx.puzzle.problem);
  const layout = borders(ctx, board, ctx.puzzle.problem);
  if (!hints || !layout) return null;
  const allowed = new Set<string>();
  for (const { cells, id } of layout.between.values()) {
    if (cells.every(cell => !hints.unused.has(cell))) allowed.add(id);
  }
  const paths = (lines: LineElement[]) => {
    if (lines.some(l => l.layer !== 'answer' || l.isFree || l.directed ||
      l.boundaryClue || l.lineTarget !== 'wall' && l.lineTarget !== 'edge')) return null;
    const result = layout.resolveLines(lines);
    if (!result || result.some(path => !path.length || path.some(edge => !allowed.has(edge.id)))) return null;
    return result;
  };
  return { hints, allowed, paths };
}

export function divisionStrokes(ctx: LitsContext, kind: DivisionClue, candidate?: LineElement, replace?: string) {
  const layout = divisionLayout(ctx, kind);
  const records = Object.entries(ctx.puzzle.answer.lines);
  if (!layout || records.some(([key, line]) => key !== line.id)) return null;
  const lines = records.filter(([key]) => key !== replace).map(([, line]) => line);
  if (candidate) lines.push(candidate);
  const paths = layout.paths(lines);
  if (!paths) return null;
  return paths.map((edges, i) => ({ line: lines[i], edges }));
}

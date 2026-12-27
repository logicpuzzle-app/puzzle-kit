import type { DataLayerType, LineElement } from '../../types';
import type { DivisionClue } from '../types';
import { givenDividers } from '../schemas/divisions';
import { divisionClues } from './divisionClues';
import { borders, lattice, type Lattice } from './lattice';
import { litsReferenceMode, type LitsContext } from './litsBorders';

/** Resolve all references against the active board. The outer frame and
 * edges alongside an unused cell cannot carry a given or a player mark. */
export function divisionLayout(ctx: LitsContext, kind: DivisionClue,
  board: Lattice | null = lattice({ ...ctx, referenceMode: litsReferenceMode(ctx) })) {
  if (!board) return null;
  const { problem } = ctx.puzzle;
  const hints = divisionClues(kind, board, problem);
  const layout = borders(ctx, board, problem);
  if (!hints || !layout) return null;
  const interior = new Set<string>();
  // A true value means the SDK must report a boundary between a usable
  // cell and a hole. A false value is the seam between two holes.
  const mask = new Map<string, boolean>();
  for (const { cells, id } of layout.between.values()) {
    if (cells.every(cell => !hints.unused.has(cell))) interior.add(id);
    else if (kind === 'sign') mask.set(id, cells.some(cell => !hints.unused.has(cell)));
  }
  const paths = (lines: LineElement[], layer: DataLayerType = 'answer') => {
    if (layer === 'problem' && lines.length && !givenDividers(kind)) return null;
    if (lines.some(l => l.layer !== layer || l.isFree || l.directed ||
      l.boundaryClue || l.lineTarget !== 'wall' && l.lineTarget !== 'edge')) return null;
    const result = layout.resolveLines(lines);
    const seen = new Set<string>();
    if (!result || result.some(path => !path.length)) return null;
    for (const path of result) for (const edge of path) {
      if (!interior.has(edge.id) || seen.has(edge.id)) return null;
      seen.add(edge.id);
    }
    return result;
  };
  if (Object.entries(problem.lines).some(([key, line]) => key !== line.id)) return null;
  const givens = paths(Object.values(problem.lines), 'problem');
  if (!givens) return null;
  const fixed = new Set(givens.flat().map(e => e.id));
  const allowed = new Set([...interior].filter(id => !fixed.has(id)));
  const answers = (lines: LineElement[]) => {
    const result = paths(lines);
    if (!result || result.some(path => path.some(edge => fixed.has(edge.id)))) return null;
    return result;
  };
  return { board, hints, givens, fixed, allowed, answers, paths, mask };
}

/** The caller decides whether a new mark replaces an existing one.
 * Resolve it separately so idempotent clicks can reuse the original ID. */
export function divisionStrokes(ctx: LitsContext, kind: DivisionClue, candidate?: LineElement, replace?: string) {
  const layout = divisionLayout(ctx, kind);
  const { problem, answer } = ctx.puzzle;
  if (!layout || Object.entries(answer.lines).some(([id, line]) => id !== line.id)) return null;
  const lines = Object.values(answer.lines);
  const answers = layout.answers(lines);
  if (!answers) return null;
  const clues = Object.values(problem.lines);
  const records = [...clues, ...lines];
  const all = [...layout.givens, ...answers].map((edges, i) => ({ line: records[i], edges }))
    .filter(({ line }) => line.layer !== candidate?.layer || line.id !== replace);
  if (candidate) {
    const edges = layout.paths([candidate], candidate.layer)?.[0];
    if (!edges) return null;
    all.push({ line: candidate, edges });
  }
  return all;
}

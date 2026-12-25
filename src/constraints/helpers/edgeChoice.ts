import type { LineElement, SymbolElement } from '../../types';
import { borders, lattice, pair } from './lattice';
import { litsReferenceMode, type LitsContext } from './litsBorders';

type Stroke = Omit<LineElement, 'id'>;
type Cross = Omit<SymbolElement, 'id'>;

/** Each drag step and its alternative cross occupy one interior edge.
 * Resolve both records on the current board before replacing either.
 * The problem divider on that edge belongs to a different layer. */
export function edgeChoice(ctx: LitsContext, target: 'cell' | 'edge', entry: Stroke | Cross) {
  const view = { ...ctx, referenceMode: litsReferenceMode(ctx) };
  const board = lattice(view);
  const edges = board && borders(view, board, view.puzzle.problem);
  if (!edges || entry.layer !== 'answer') return;
  const kind = target === 'cell' ? 'cell' : 'vertex';
  const index = target === 'cell' ? edges.between : edges.byEndpoints;
  function resolve(line: Stroke) {
    if (line.layer !== 'answer' || line.lineTarget !== target || line.isFree || line.directed ||
        line.boundaryClue !== undefined || line.style === 'double' || line.fromType !== kind ||
        line.toType !== kind || line.from === undefined || line.to === undefined) return;
    const edge = index.get(pair(line.from, line.to));
    if (edge?.cells.length !== 2 || line.edgeId !== undefined && line.edgeId !== edge.id) return;
    return edge;
  }
  const cross = 'symbolType' in entry;
  if (cross && (entry.pointType !== 'edge' || entry.symbolType !== 'cross' || entry.rotation !== 0)) return;
  const edge = cross ? edges.edges.get(entry.cellId) : resolve(entry);
  if (edge?.cells.length !== 2) return;
  const { lines, symbols } = ctx.puzzle.answer;
  const marks = Object.values(symbols).filter(s => s.cellId === edge.id && s.pointType === 'edge');
  if (marks.length > 1 || marks.some(s => s.layer !== 'answer' || s.symbolType !== 'cross' || s.rotation !== 0 || symbols[s.id] !== s)) return;
  let stroke: LineElement | undefined;
  if (cross) {
    for (const line of Object.values(lines)) {
      const owner = resolve(line);
      if (!owner || lines[line.id] !== line) return;
      if (owner !== edge) continue;
      if (stroke || marks.length) return;
      stroke = line;
    }
  }
  return { edge, mark: marks[0] as SymbolElement | undefined, stroke };
}

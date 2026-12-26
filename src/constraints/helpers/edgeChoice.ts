import type { LineElement, SymbolElement } from '../../types';
import { borders, lattice, pair } from './lattice';
import { litsReferenceMode, type LitsContext } from './litsBorders';

type Stroke = Omit<LineElement, 'id'>;
type Cross = Omit<SymbolElement, 'id'>;

/** Each drag step and its alternative cross occupy one edge. A vertex
 * loop can traverse the outer frame. A room boundary stays inside it.
 * Resolve both records on the current board before replacing either.
 * The problem divider on that edge belongs to a different layer. */
export function edgeChoice(ctx: LitsContext & { workspaceBorders?: { answer?: 'interior' | 'all' } },
  target: 'cell' | 'edge', entry: Stroke | Cross) {
  const view = { ...ctx, referenceMode: litsReferenceMode(ctx) };
  const board = lattice(view);
  const edges = board && borders(view, board, view.puzzle.problem);
  const given = target === 'edge' && entry.layer === 'problem' && !('symbolType' in entry);
  if (!edges || (!given && entry.layer !== 'answer')) return;
  const frame = target === 'edge' && ctx.workspaceBorders?.answer === 'all';
  const eligible = (count: number) => count === 2 || frame && count === 1;
  const kind = target === 'cell' ? 'cell' : 'vertex';
  const index = target === 'cell' ? edges.between : edges.byEndpoints;
  function resolve(line: Stroke, layer: Stroke['layer'] = 'answer') {
    if (line.layer !== layer || line.lineTarget !== target || line.isFree || line.directed ||
        line.boundaryClue !== undefined || line.style === 'double' || line.fromType !== kind ||
        line.toType !== kind || line.from === undefined || line.to === undefined) return;
    const edge = index.get(pair(line.from, line.to));
    if (!edge || !eligible(edge.cells.length) || line.edgeId !== undefined && line.edgeId !== edge.id) return;
    return edge;
  }
  const cross = 'symbolType' in entry;
  if (cross && (entry.pointType !== 'edge' || entry.symbolType !== 'cross' || entry.rotation !== 0)) return;
  const edge = cross ? edges.edges.get(entry.cellId) : resolve(entry, entry.layer);
  if (!edge || !eligible(edge.cells.length)) return;
  if (target === 'edge' && !given && edge.cells.length === 2 &&
      edges.blocked.has(pair(edge.cells[0], edge.cells[1]))) return;
  const { lines, symbols } = ctx.puzzle.answer;
  const marks = Object.values(symbols).filter(s => s.cellId === edge.id && s.pointType === 'edge');
  if (marks.length > 1 || marks.some(s => s.layer !== 'answer' || s.symbolType !== 'cross' || s.rotation !== 0 || symbols[s.id] !== s)) return;
  let stroke: LineElement | undefined;
  if (cross || given) {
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

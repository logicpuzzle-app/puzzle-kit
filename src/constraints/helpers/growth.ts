import { borders, pair, type Lattice } from './lattice';
import type { LitsContext } from './litsBorders';
import type { View } from '../validators/projection';
import { cellReport } from '../validators/projection';

export const growthMark = { unused: 'cross', black: 'square-filled' } as const;
export const growthArrow = (from: string, to: string) => ({
  layer: 'problem' as const, from, to, fromType: 'cell' as const, toType: 'cell' as const,
  lineTarget: 'cell' as const, directed: 'midpoint' as const, arrowDirection: 'forward' as const,
  style: 'solid' as const, thickness: 'normal' as const, color: '#3975cb',
});

export interface Growth {
  blocked: Set<string>;
  given: Set<string>;
  arrows: [string,string][];
}

export function growthClues(ctx: LitsContext, b: Lattice): Growth | null {
  const { problem } = ctx.puzzle;
  if (Object.entries(problem).some(([key, value]) =>
    key !== 'symbols' && key !== 'lines' && value && Object.keys(value).length)) return null;
  const blocked = new Set<string>(), given = new Set<string>();
  for (const [id,s] of Object.entries(problem.symbols)) {
    if (s.id !== id || s.layer !== 'problem' || s.pointType !== 'cell' || s.rotation !== 0 ||
        s.directions || s.directionAngles || !b.cells.has(s.cellId) || blocked.has(s.cellId) || given.has(s.cellId)) return null;
    if (s.symbolType === growthMark.unused) blocked.add(s.cellId);
    else if (s.symbolType === growthMark.black) given.add(s.cellId);
    else return null;
  }
  const edges = borders(ctx,b,problem);
  if (!edges) return null;
  const arrows: Growth['arrows'] = [];
  for (const [id,l] of Object.entries(problem.lines)) {
    const { from, to } = l;
    if (id !== l.id || l.layer !== 'problem' || l.lineTarget !== 'cell' || l.style !== 'solid' ||
      l.isFree || l.directed !== 'midpoint' || l.arrowDirection !== 'forward' || l.boundaryClue ||
      l.strokeId !== undefined || l.fromX !== undefined || l.fromY !== undefined ||
      l.toX !== undefined || l.toY !== undefined || l.fromType !== 'cell' || l.toType !== 'cell' ||
      from === undefined || to === undefined || from === to) return null;
    const side = edges.between.get(pair(from,to));
    if (!side || l.edgeId !== undefined && l.edgeId !== side.id) return null;
    arrows.push([from,to]);
  }
  return { blocked, given, arrows };
}

export function growthRequest({ indices, groups }: View, shape: Growth, black: Iterable<string>) {
  return { evolmino: { black: indices(black), blocked: indices(shape.blocked), arrows: groups(shape.arrows) } };
}

/** Reject malformed directed graphs before the solver boundary or a new
 * stroke. A well-formed puzzle can still have an incomplete answer. */
export function validGrowth(ctx: LitsContext, shape?: Growth) {
  return !!cellReport(ctx, view => {
    const hints = shape ?? growthClues(ctx, view.b);
    return hints && growthRequest(view, hints, hints.given);
  });
}

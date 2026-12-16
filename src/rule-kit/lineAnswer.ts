import { cellPaths } from '../constraints/helpers/cellPaths';
import { borders, type Lattice } from '../constraints/helpers/lattice';
import type { LitsContext } from '../constraints/helpers/litsBorders';
import { lineLayout, type PathLayer } from './lineSlots';
import type { CheckMode } from './programCheck';

export function readLineAnswer(layer: PathLayer, ctx: LitsContext, board: Lattice, op: CheckMode) {
  const target = layer === 'line' ? 'cell' : 'edge';
  const kind = layer === 'line' ? 'cell' : 'vertex';
  const strokes = Object.values(ctx.puzzle.answer.lines);
  for (const line of strokes) {
    if (line.layer !== 'answer' || line.isFree || line.directed || line.boundaryClue !== undefined ||
        line.lineTarget !== target || line.fromType !== kind || line.toType !== kind ||
        line.from === undefined || line.to === undefined) throw Error('Unexpected answer line');
  }
  const paths = layer === 'line' ? cellPaths(ctx, board) : undefined;
  if (paths === null) throw Error('Invalid cell path');
  const edges = paths?.edges ?? borders(ctx, board, ctx.puzzle.problem);
  if (!edges) throw Error('Incomplete edge geometry');
  const slots = lineLayout(ctx, board.rows, edges).slots(layer);
  const selected = paths?.segments ?? new Map<string, number>();
  if (!paths) {
    for (const line of strokes) {
      const path = edges.resolveLine(line);
      if (!path?.length) throw Error('Unresolved answer line');
      for (const { id } of path) {
        if (selected.has(id)) throw Error('Overlapping answer line');
        selected.set(id, 1);
      }
    }
  }
  const allowed = new Set(slots.map(slot => slot.key));
  if (allowed.size !== slots.length || [...selected.keys()].some(key => !allowed.has(key)))
    throw Error('Outside or ambiguous answer line');
  const blank = op === 'check' ? null : 0;
  return { [layer]: slots.map(({ key }) => selected.get(key) ?? blank) };
}

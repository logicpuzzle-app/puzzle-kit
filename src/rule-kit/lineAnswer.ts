import type { AdjacencyOrder } from './rooms';
import { cellPaths } from '../constraints/helpers/cellPaths';
import { borders, type Lattice } from '../constraints/helpers/lattice';
import type { LitsContext } from '../constraints/helpers/litsBorders';
import { lineLayout } from './lineSlots';
import { pathActions, type PathLayer } from './answerLayers.js';

export function readLineAnswer(layer: PathLayer, ctx: LitsContext, board: Lattice, blank: null | 0,
  cellOrder?: AdjacencyOrder, edgeCrosses = false) {
  const { point, target } = pathActions[layer];
  const strokes = Object.values(ctx.puzzle.answer.lines);
  for (const line of strokes) {
    if (line.layer !== 'answer' || line.isFree || line.directed || line.boundaryClue !== undefined ||
        line.lineTarget !== target || line.fromType !== point || line.toType !== point ||
        line.from === undefined || line.to === undefined) throw Error('Unexpected answer line');
  }
  const paths = point === 'cell' ? cellPaths(ctx, board) : undefined;
  if (paths === null) throw Error('Invalid cell path');
  const edges = paths?.edges ?? borders(ctx, board, ctx.puzzle.problem);
  if (!edges) throw Error('Incomplete edge geometry');
  const slots = lineLayout(ctx, board.rows, edges, cellOrder).slots(layer);
  const selected = paths?.segments ?? new Map<string, number>();
  if (!paths) {
    const resolved = edges.resolveLines(strokes);
    if (!resolved) throw Error('Unresolved answer line');
    for (const path of resolved) {
      if (!path.length) throw Error('Unresolved answer line');
      for (const { id } of path) {
        if (selected.has(id)) throw Error('Overlapping answer line');
        selected.set(id, 1);
      }
    }
  }
  const allowed = new Set(slots.map(slot => slot.key));
  if (allowed.size !== slots.length || [...selected.keys()].some(key => !allowed.has(key)))
    throw Error('Outside or ambiguous answer line');
  if (edgeCrosses) {
    // A cell path uses cell pairs as keys. Its negative marks, like those
    // of a divider, are attached to the shared edge in this board's mode.
    for (const slot of slots) {
      if (!slot.fixed) continue;
      if (selected.has(slot.key)) throw Error('Answer overlaps a given border');
      selected.set(slot.key, 1);
    }
    const byEdge = new Map(slots.map(slot => [slot.placement.edgeId, slot.key]));
    if (byEdge.size !== slots.length) throw Error('Ambiguous answer edge');
    for (const mark of Object.values(ctx.puzzle.answer.symbols)) {
      const key = byEdge.get(mark.cellId);
      if (mark.layer !== 'answer' || mark.pointType !== 'edge' || mark.symbolType !== 'cross' || mark.rotation !== 0 ||
          key === undefined || selected.has(key)) throw Error('Invalid or conflicting line exclusion');
      selected.set(key, 0);
    }
  }
  return { [layer]: slots.map(({ key }) => selected.get(key) ?? blank) };
}

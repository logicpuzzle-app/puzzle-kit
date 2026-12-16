import { borders, pair, type Lattice } from '../constraints/helpers/lattice';
import { litsReferenceMode, type LitsContext } from '../constraints/helpers/litsBorders';
import { orderedAdjacencies, vertexLines } from './nativeProgram';
import type { CheckMode } from './programCheck';
import type { AnswerPlan } from './answerPlan';

type PathLayer = Extract<AnswerPlan, { answer: 'path' }>['path'];

/** Values are indexed by solver slots, never by a board key. Only accept
 * strokes whose endpoints and optional edge agree on this board. */
export function readLineAnswer(layer: PathLayer, ctx: LitsContext, board: Lattice, op: CheckMode) {
  const edges = borders(ctx, board, ctx.puzzle.problem);
  if (!edges) throw Error('Incomplete edge geometry');
  const slots = layer === 'vertexLine'
    ? vertexLines(ctx.grid, edges.edges.values(), {
      topology: ctx.topology, useTopology: litsReferenceMode(ctx) === 'topology',
    }).map(edge => edge.id)
    : orderedAdjacencies(board.rows).map(([a, b]) => {
      const edge = edges.between.get(pair(a, b));
      if (!edge) throw Error('Missing shared edge');
      return edge.id;
    });
  const allowed = new Set(slots);
  if (allowed.size !== slots.length) throw Error('Ambiguous answer edge');
  const selected = new Set<string>();
  for (const line of Object.values(ctx.puzzle.answer.lines)) {
    if (line.layer !== 'answer' || line.isFree || line.directed || line.boundaryClue !== undefined ||
        line.lineTarget !== 'edge' || line.fromType !== 'vertex' || line.toType !== 'vertex' ||
        line.from === undefined || line.to === undefined) throw Error('Unexpected answer line');
    const path = edges.resolveLine(line);
    if (!path?.length) throw Error('Unresolved answer line');
    for (const { id } of path) {
      if (!allowed.has(id) || selected.has(id)) throw Error('Outside or overlapping answer line');
      selected.add(id);
    }
  }
  const values = slots.map(id => selected.has(id) ? 1 : op === 'check' ? null : 0);
  return { [layer]: values };
}

import { pair } from '../constraints/helpers/lattice';
import { litsReferenceMode, type LitsBorders, type LitsContext, type LitsEdge } from '../constraints/helpers/litsBorders';
import type { AnswerPlan } from './answerPlan';
import { vertexRows } from './vertexClues';

export type PathLayer = Extract<AnswerPlan, { answer: 'path' }>['path'];
export type PointPair = [string, string];
export type LineSlot = { key: string; edge: LitsEdge; cells?: PointPair; fixed?: boolean };

// The external order is horizontal pairs first, then vertical pairs. The
// caller supplies rows from one board, reference mode and kind of point.
function orderedAdjacencies(rows: string[][]): PointPair[] {
  const pairs: PointPair[] = [];
  for (const row of rows) for (let c = 1; c < row.length; c++) pairs.push([row[c-1], row[c]]);
  for (let r = 1; r < rows.length; r++) rows[r].forEach((id, c) => pairs.push([rows[r-1][c], id]));
  return pairs;
}

export function sharedEdge(edges: LitsBorders, cells: PointPair) {
  const edge = edges.between.get(pair(...cells));
  if (!edge) throw Error('Missing shared edge');
  return edge;
}

function cellSegment(edges: LitsBorders, cells: PointPair): LineSlot {
  return { key: pair(...cells), edge: sharedEdge(edges, cells), cells };
}

function bridgeSegments(rows: string[][], labels: Map<string, string>) {
  const result: PointPair[][] = [];
  rows.forEach((row, r) => row.forEach((id, c) => {
    if (!labels.has(id)) return;
    for (const [dr, dc] of [[0, 1], [1, 0]]) {
      const path: PointPair[] = [];
      for (let y = r+dr, x = c+dc; y < rows.length && x < row.length; y += dr, x += dc) {
        const next = rows[y][x];
        path.push([rows[y-dr][x-dc], next]);
        if (labels.has(next)) { result.push(path); break; }
      }
    }
  }));
  return result;
}

export function lineLayout(ctx: LitsContext, rows: string[][], edges: LitsBorders) {
  const pairs = orderedAdjacencies(rows);

  /** Use the same order and incidence for reading player strokes and drawing
   * solver facts. Only a vertex loop includes the outside frame. */
  function slots(layer: PathLayer): LineSlot[] {
    if (layer === 'line') return pairs.map(cells => cellSegment(edges, cells));
    if (layer === 'border') return pairs.map(cells => {
      const edge = sharedEdge(edges, cells);
      return { key: edge.id, edge, fixed: edges.blocked.has(pair(...cells)) };
    });

    const vertices = vertexRows(ctx.grid, {
      topology: ctx.topology, useTopology: litsReferenceMode(ctx) === 'topology',
    });
    return orderedAdjacencies(vertices).map(points => {
      const edge = edges.byEndpoints.get(pair(...points));
      if (!edge) throw Error('Missing vertex edge');
      return { key: edge.id, edge };
    });
  }

  /** Each solver fact restores zero, one or several strokes. Given borders
   * remain in the problem layer; one bridge may span several cell pairs. */
  function routes(layer: PathLayer, bridgeLabels?: Map<string, string>): LineSlot[][] {
    if (layer === 'line' && bridgeLabels) {
      return bridgeSegments(rows, bridgeLabels).map(route => route.map(cells => cellSegment(edges, cells)));
    }
    return slots(layer).map(slot => slot.fixed ? [] : [slot]);
  }

  return { pairs, slots, routes };
}

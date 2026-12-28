import { algorithm } from '../../algorithms/runtime';
import { PairMap } from '../../utils/endpointPairs.js';
import { isMovePattern, moves } from './moves.js';
import { lattice, borders, pair } from '../../constraints/helpers/lattice';
import { litsReferenceMode, type LitsContext } from '../../constraints/helpers/litsBorders';
import { vertexRows } from '../../constraints/helpers/vertexRows';
import { createEmptyElements } from '../../store/slices/elements/state';
import { lineLayout, type LineSlot } from '../lineSlots';
import type { InputProfile, Location } from './profile';

interface Frame {
  sides: [number, number, number][];
  corners: number[];
}
export type Target = {
  kind: 'cell' | 'vertex' | 'edge';
  id: string;
  /** A two-point move uses two actual IDs of the same kind. */
  peer?: string;
  /** Logical coordinates in this board's active cell or vertex matrix. */
  position?: { row: number; col: number };
  placement?: LineSlot['placement'];
  /** Index in this projection's cells, for entering/leaving via a frame edge. */
  end?: number;
};

function targets(items: Target[], connections = false) {
  const pairs = connections ? new PairMap<number>() : undefined;
  const index = { cell: new Map<string, number>(), edge: new Map<string, number>(), vertex: new Map<string, number>() };
  items.forEach(({ kind, id, peer }, i) => {
    if (pairs) {
      if (typeof id !== 'string' || typeof peer !== 'string' || id === peer || pairs.has(pair(id, peer)))
        throw Error('Ambiguous move endpoints');
      pairs.set(pair(id, peer), i);
      return;
    }
    if (typeof id !== 'string' || index[kind].has(id)) throw Error('Ambiguous input target');
    index[kind].set(id, i);
  });
  return { items, index, pairs };
}

function gridTargets(kind: 'cell' | 'vertex', rows: string[][]) {
  return targets(rows.flatMap((line, row) => line.map((id, col) => ({ kind, id, position: { row, col } }))));
}

/** Construct one table for one physical board and mode. Interior edge clues,
 * room walls and paths may share edges but never share annotation records. */
export function inputTargets(ctx: LitsContext, spec: InputProfile) {
  ctx = { ...ctx, referenceMode: litsReferenceMode(ctx) };
  const board = lattice(ctx);
  if (!board || ctx.grid.gridType !== 'square' || board.rows.some(row => row.length !== board.w) ||
      board.cells.size !== board.h * board.w) throw Error('Incomplete input board');
  const { rows, h, w } = board;
  const cells = gridTargets('cell', rows);
  const points = vertexRows(ctx.grid, { topology: ctx.topology, useTopology: ctx.referenceMode === 'topology' });
  if (points.length !== h + 1 || points.some(row => row.length !== w + 1)) throw Error('Incomplete input vertices');
  const vertices = points.flat();
  const vertexClues = gridTargets('vertex', points);
  const edges = borders(ctx, board, createEmptyElements());
  if (!edges) throw Error('Unresolved input edge');
  const layout = lineLayout(ctx, rows, edges);
  const segments = (layer: 'line' | 'border' | 'vertexLine') => layout.slots(layer).map(({ placement }): Target =>
    ({ kind: 'edge', id: placement.edgeId, placement }));
  const edgeClues = targets(segments('border'));
  const frame = algorithm<Frame>({ inputFrame: [h, w] });
  if (!frame) throw Error('Invalid input frame');
  const sides = frame.sides.map(([a, b, end]): Target => {
    const edge = edges.byEndpoints.get(pair(vertices[a], vertices[b]));
    if (!edge || edge.cells.length !== 1 || edge.cells[0] !== cells.items[end]?.id)
      throw Error('Missing frame edge');
    return { kind: 'edge', id: edge.id, end };
  });
  const corners = spec.corners ? frame.corners.map(i => vertexClues.items[i]) : [];
  const outside = targets([...sides, ...corners]);
  const line = isMovePattern(spec.topology)
    ? targets(moves(spec.topology, h, w).map(([a, b]) => ({
      kind: 'cell', id: cells.items[a].id, peer: cells.items[b].id,
    })), true)
    : spec.layers.includes('line') ? targets([...segments('line'), ...(spec.rim ? sides : [])]) : undefined;
  // Two answers can share a physical cell and ID. Their gesture targets
  // must still be distinct within (and between) live projections.
  const pairedCells = spec.layers.includes('shade') && spec.layers.includes('value');
  const shades = pairedCells ? gridTargets('cell', rows) : cells;
  const mixed = spec.layers.length > 1 && !spec.layers.includes('shade');
  const values = pairedCells || mixed && spec.layers.includes('value') ? gridTargets('cell', rows) : cells;
  // A clue, a path and a wall can use a single edge ID. Actions must be
  // scoped to their original target, even if every other field matches.
  const walls = mixed && spec.layers.includes('border') ? targets(segments('border')) : edgeClues;
  // Keep writable pins and strokes distinct from the clue and room
  // targets, even where the point or physical edge is the same.
  const pins = spec.layers.includes('vertexMark') ? gridTargets('vertex', points) : undefined;
  const paths = spec.layers.includes('vertexLine') ? targets(segments('vertexLine')) : undefined;
  const answer = (layer: InputProfile['layers'][number]) =>
    layer === 'vertexMark' ? pins! : layer === 'vertexLine' ? paths! :
    layer === 'line' ? line! : layer === 'border' ? walls : layer === 'value' ? values : shades;
  const problem: Record<Location, ReturnType<typeof targets>> =
    { cells, borders: edgeClues, edgeClues, vertexClues, outside };
  return { h, w, rows, points, problem, answer };
}

export type TargetTable = ReturnType<typeof targets>;

export function targetSlot(table: TargetTable, target: Target) {
  return table.pairs
    ? target.peer === undefined ? undefined : table.pairs.get(pair(target.id, target.peer))
    : target.peer === undefined ? table.index[target.kind].get(target.id) : undefined;
}
export type InputTargets = ReturnType<typeof inputTargets>;

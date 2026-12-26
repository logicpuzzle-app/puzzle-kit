import { traceStrokes, type Endpoints } from '../../algorithms/strokes.js';
import type { LineElement } from '../../types';
import type { Index } from '../../utils/topology';
import type { LitsEdge } from './litsBorders';
import type { RectangularBoard } from './rectangularBoard';

interface VertexGeometry {
  vertices: ReadonlyMap<string, Index | undefined>;
  edges: ReadonlyMap<string, LitsEdge>;
  edgeAt: (from: string, to: string) => LitsEdge | undefined;
  mode: 'incidence' | 'square' | RectangularBoard;
}

/** Resolve explicit edge references and endpoint kinds first. Only strokes
 * spanning multiple edges require a position index or a WASM call. */
export function vertexPaths({ vertices, edges, edgeAt, mode }: VertexGeometry, lines: LineElement[]) {
  const paths: LitsEdge[][] = [];
  const pending: Endpoints[] = [];
  const target: number[] = [];
  for (const { edgeId, from, to, fromType, toType } of lines) {
    if ((fromType !== undefined && fromType !== 'vertex') ||
        (toType !== undefined && toType !== 'vertex')) return null;
    if (edgeId !== undefined) {
      const edge = edges.get(edgeId);
      if (!edge) return null;
      // Legacy walls can be edge-only. If both forms are present, the
      // endpoints must identify the same edge, in either drawing order.
      if ((from !== undefined || to !== undefined) &&
          (from === undefined || to === undefined || edgeAt(from, to) !== edge)) return null;
      paths.push([edge]);
      continue;
    }
    if (from === undefined || to === undefined || !vertices.has(from) || !vertices.has(to)) return null;
    if (from === to) {
      paths.push([]);
      continue;
    }
    const direct = edgeAt(from, to);
    if (direct) {
      paths.push([direct]);
      continue;
    }
    if (mode === 'incidence') return null;
    pending.push([from, to]);
    target.push(paths.length);
    paths.push([]);
  }
  if (!pending.length) return paths;
  const links = [...edges.values()];
  const trace = traceStrokes(
    typeof mode === 'string' ? 'vertices' : mode, vertices,
    links.map(edge => [edge.from, edge.to]), pending,
    typeof mode === 'string' ? undefined : links.map(edge => edge.cells),
  );
  if (!trace) return null;
  for (const [i, segments] of trace.paths.entries()) {
    for (const slot of segments) {
      const edge = links[slot];
      if (!edge) return null;
      paths[target[i]].push(edge);
    }
  }
  return paths;
}

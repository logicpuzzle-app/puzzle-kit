import { algorithm } from '../../algorithms/runtime.js';
import type { BoardWithGenre, InputModule, InputProfile, Vocabulary } from './profile.js';

type Center = [number, number];
export interface HexMesh {
  points: Center[];
  segments: { owner: number; corners: [number, number]; vertices: [number, number]; tool: string }[];
}
export interface HexLayout {
  mesh?: HexMesh;
  vertexLine?: (1 | null)[];
  centers: (Center | null)[];
  outline: Center[] | null;
  pairs: [number, number][];
  shade?: (0 | null)[];
  line?: (0 | null)[];
  value?: (number | null)[];
}

export function hexInput(pattern: unknown) {
  return pattern === 'hexo' || pattern === 'hex-staggered';
}

export type HexSide = { cells: [number, number]; ends: [Center, Center] };

// Only geometry is reusable. Resolve both cell references on the current board.
let lastGeometry: { h: number; w: number; sides: HexSide[] } | undefined;
export function hexSides(spec: InputProfile, h: number, w: number) {
  if (spec.topology !== 'hexo' || (!spec.tools.includes('region') && !spec.tools.includes('edge-hex-count'))) return;
  if (lastGeometry?.h === h && lastGeometry.w === w) return lastGeometry.sides;
  const sides = algorithm<HexSide[]>({ inputHexSides: [h, w] });
  if (!sides) throw Error('Invalid hexagonal sides');
  lastGeometry = { h, w, sides };
  return sides;
}

export function hexBoard({ h, w, cells, genre, brickLayout }: BoardWithGenre) {
  return { h, w, cells, genre, brickLayout };
}

export function hexLayout(board: BoardWithGenre, api: InputModule, options: Vocabulary) {
  const { genre } = board;
  const brick = genre === 'tawamurenga';
  if (brick !== (typeof options.rowShift === 'function') || brick !== (typeof options.activeCell === 'function') ||
      (['arrow-loop', 'pointing-at-the-crowd', 'turtle-shell-loop'].includes(genre) !== (typeof options.combineClue === 'function')) ||
      (['tawamurenga', 'pointing-at-the-crowd', 'rgb-loop'].includes(genre) !== (typeof options.fixed?.shade === 'function')) ||
      (genre === 'honey-dozen' ? options.givenLink !== 'dozen' : options.givenLink !== undefined) ||
      options.linePairs !== undefined || options.answerMarks !== undefined)
    throw Error('Incompatible hexagonal inputs');
  const turtle = genre === 'turtle-shell-loop';
  if (turtle !== (typeof options.vertexMesh === 'function') ||
      turtle !== (typeof options.fixed?.vertexLine === 'function')) throw Error('Incompatible hexagon mesh');
  const layout = algorithm<HexLayout>({ inputHexLayout: hexBoard(board) });
  if (!layout || !layout.centers.some(Boolean)) throw Error('Invalid hexagonal board');
  if (turtle !== !!layout.mesh) throw Error('Unexpected hexagon mesh');
  if (layout.mesh) {
    // Compare every point and segment against the installed vocabulary. Never
    // interpret a pack's local vertex offset as a native board entity ID.
    const { points, segments } = layout.mesh;
    if (typeof options.vertexMesh !== 'function') throw Error('Missing hexagon mesh');
    const mesh = options.vertexMesh(board);
    if (mesh?.endpointsOnly || mesh?.points?.length !== points.length || mesh.pairs?.length !== segments.length ||
        mesh.owners?.length !== segments.length || !points.every(([x, y], i) => {
          const p = mesh.points[i];
          return Array.isArray(p) && p.every(Number.isFinite) && Math.hypot(x - p[0], y - p[1]) < 1e-7;
        }) || !segments.every(({ vertices: [a, b], owner }, i) =>
          mesh.owners[i] === owner && mesh.pairs[i]?.[0] === a && mesh.pairs[i][1] === b))
      throw Error('Misaligned hexagon mesh');
  }
  for (const [slot, point] of layout.centers.entries()) {
    if (brick && options.activeCell!(board, slot) !== !!point) throw Error('Mismatched brick layout');
    if (!point) continue;
    const [x, y] = api.center(board, slot);
    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.hypot(point[0] - x, point[1] - y) > 1e-7)
      throw Error('Misplaced cell in installed inputs');
  }
  return layout;
}

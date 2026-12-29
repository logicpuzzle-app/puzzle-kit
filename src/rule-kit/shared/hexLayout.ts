import { algorithm } from '../../algorithms/runtime.js';
import type { BoardWithGenre, InputModule, InputProfile, Vocabulary } from './profile.js';

type Center = [number, number];
export interface HexLayout {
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
  if (spec.topology !== 'hexo' || !spec.tools.includes('region')) return;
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
      (['arrow-loop', 'pointing-at-the-crowd'].includes(genre) !== (typeof options.combineClue === 'function')) ||
      (['tawamurenga', 'pointing-at-the-crowd', 'rgb-loop'].includes(genre) !== (typeof options.fixed?.shade === 'function')) ||
      (genre === 'honey-dozen' ? options.givenLink !== 'dozen' : options.givenLink !== undefined) ||
      options.linePairs !== undefined || options.answerMarks !== undefined)
    throw Error('Incompatible hexagonal inputs');
  const layout = algorithm<HexLayout>({ inputHexLayout: hexBoard(board) });
  if (!layout || !layout.centers.some(Boolean)) throw Error('Invalid hexagonal board');
  for (const [slot, point] of layout.centers.entries()) {
    if (brick && options.activeCell!(board, slot) !== !!point) throw Error('Mismatched brick layout');
    if (!point) continue;
    const [x, y] = api.center(board, slot);
    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.hypot(point[0] - x, point[1] - y) > 1e-7)
      throw Error('Misplaced cell in installed inputs');
  }
  return layout;
}

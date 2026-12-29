import { algorithm } from '../../algorithms/runtime.js';
import type { BoardWithGenre, InputModule, Vocabulary } from './profile.js';

type Center = [number, number];
export interface HexLayout {
  centers: (Center | null)[];
  outline: Center[] | null;
  pairs: [number, number][];
  shade?: (0 | null)[];
  line?: (0 | null)[];
}

export function hexInput(pattern: unknown) {
  return pattern === 'hexo' || pattern === 'hex-staggered';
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

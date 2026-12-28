import { algorithm } from '../../algorithms/runtime.js';
import type { BoardWithGenre, Vocabulary } from './profile.js';

export interface PointDomain {
  ends: number[];
  pairs: [number, number][];
  line: (0 | null)[];
  shade?: (0 | null)[];
}

export function pointBoard({ genre, h, w, cells }: BoardWithGenre) {
  return { genre, h, w, cells };
}

/** Resolve the projection only after reading the actual clues. The installed
 * module must agree on the complete endpoint list, including its order. */
export function pointDomain(board: BoardWithGenre, options: Vocabulary) {
  const { genre, cells } = board;
  const all = genre === 'tectonic-squares';
  const polygons = genre === 'dot-square' || genre === 'dot-triangle';
  if (options.linePairs !== undefined || options.lineClass !== undefined ||
      (all ? options.pairEndpoint !== undefined : typeof options.pairEndpoint !== 'function') ||
      polygons !== (typeof options.answerMarks === 'function') ||
      (genre === 'house') !== (typeof options.drawLink === 'function') ||
      (genre === 'dream-sequence') !== (typeof options.fixed?.shade === 'function'))
    throw Error('Incompatible point inputs');
  const domain = algorithm<PointDomain>({ inputPointPairs: pointBoard(board) });
  if (!domain) throw Error('Invalid point layout');
  const ends = new Set(domain.ends);
  if (cells.some((clue, i) => ends.has(i) !== (all || options.pairEndpoint!(clue))))
    throw Error('Mismatched point endpoints');
  return domain;
}

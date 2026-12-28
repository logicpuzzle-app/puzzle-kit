import { algorithm } from '../../algorithms/runtime.js';
import type { BoardWithGenre, InputModule, Vocabulary } from './profile.js';

export interface SegmentDomain {
  pairs: [number, number][];
  fixed: (0 | 1 | null)[];
}

export function segmentBoard({ genre, h, w, cells, vertexClues }: BoardWithGenre) {
  return { genre, h, w, cells, vertexClues };
}

export function denseSegments(genre: string) {
  return genre === 'untangram' || genre === 'unrectangles' || genre === 'taj-mahal';
}

function samePairs(actual: unknown, expected: [number, number][]) {
  return Array.isArray(actual) && actual.length === expected.length && expected.every(([a, b], i) => {
    const at: unknown = actual[i];
    return Array.isArray(at) && at.length === 2 && at[0] === a && at[1] === b;
  });
}

// The packed editor draws the strokes, so its *ordered* endpoints must
// agree with the projection even when all initial values are null.
export function vertexSegments(board: BoardWithGenre, api: InputModule, options: Vocabulary) {
  const { genre, h, w } = board;
  const { vertexMesh, vertexPairs, vertexRun } = options;
  const mesh = genre === 'untangram';
  if (options.lineClass !== undefined || options.answerMarks !== undefined ||
      !!options.lineJunctions !== denseSegments(genre) ||
      (mesh || genre === 'unrectangles') !== (typeof options.fixed?.vertexLine === 'function'))
    throw Error('Incompatible segment inputs');
  const domain = algorithm<SegmentDomain>({ inputVertexSegments: segmentBoard(board) });
  if (!domain) throw Error('Invalid vertex segment layout');
  if (mesh) {
    if (typeof vertexMesh !== 'function' || vertexPairs !== undefined || vertexRun !== undefined)
      throw Error('Missing vertex mesh');
    const data = vertexMesh(board);
    const centers = Array.from({ length: (h + 1) * (w + 1) }, (_, i) => api.center(board, i, true));
    if (data?.endpointsOnly !== true || !samePairs(data.points, centers) || !samePairs(data.pairs, domain.pairs))
      throw Error('Mismatched vertex mesh');
  } else {
    if (typeof vertexPairs !== 'function' || typeof vertexRun !== 'function' || vertexMesh !== undefined)
      throw Error('Missing vertex segments');
    // Oddstitch requests a knight grid one larger than the cell matrix.
    // Supply its edges from Rust, never by inferring neighbors from IDs.
    let knight = false;
    const actual = vertexPairs(board, {
      knightEdges(size: { h: number; w: number }) {
        if (genre !== 'oddstitch' || size.h !== h + 1 || size.w !== w + 1)
          throw Error('Unexpected knight grid');
        knight = true;
        return domain.pairs.map(([a, b]) => [a, b]);
      },
    });
    if (knight !== (genre === 'oddstitch') || !samePairs(actual, domain.pairs))
      throw Error('Mismatched vertex segments');
  }
  return domain;
}

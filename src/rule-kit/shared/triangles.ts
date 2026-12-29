import { algorithm } from '../../algorithms/runtime.js';
import type { BoardWithGenre, InputModule, Vocabulary } from './profile.js';

export type Triangle = 'top' | 'right' | 'bottom' | 'left';
export function isTriangle(part: unknown): part is Triangle {
  return part === 'top' || part === 'right' || part === 'bottom' || part === 'left';
}

type Face = [Triangle, [number, number]];
type Triangles = { faces: Face[]; fixed: (0 | null)[] };

export function triangleBoard({ h, w, cells, triangleClues }: BoardWithGenre) {
  return { h, w, cells, triangleClues };
}

function domain(board: ReturnType<typeof triangleBoard>) {
  const result = algorithm<Triangles>({ inputTriangleLayout: board });
  if (!result) throw Error('Invalid triangular cells');
  return result;
}

export function triangleFaces(h: number, w: number) {
  return domain({ h, w, cells: Array(h * w).fill(null), triangleClues: undefined }).faces;
}

export function triangleLayer(board: BoardWithGenre, api: InputModule, options: Vocabulary) {
  if (options.triangles !== true || typeof options.fixed?.triangleShade !== 'function' ||
      typeof options.answerMarks !== 'function') throw Error('Incompatible triangle inputs');
  const { w, cells } = board;
  const { fixed } = domain(triangleBoard(board));
  for (let i = 0; i < cells.length; i++) {
    const [x, y] = api.center(board, i);
    if (x !== (i % w + 0.5) * 48 || y !== (Math.floor(i / w) + 0.5) * 48)
      throw Error('Misplaced triangular cell');
  }
  return fixed;
}

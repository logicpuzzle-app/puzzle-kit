import { algorithm } from '../../algorithms/runtime.js';
import type { BoardWithGenre, InputModule, Vocabulary } from './profile.js';

export function arcBoard({ h, w, cells }: BoardWithGenre) {
  return { h, w, cells };
}

export function arcLayer(board: BoardWithGenre, api: InputModule, options: Vocabulary) {
  if (typeof options.fixed?.cellArc !== 'function' || typeof options.answerMarks !== 'function')
    throw Error('Incompatible arc inputs');
  const domain = algorithm<{ centers: [number, number][]; fixed: (null | 0)[] }>({
    inputArcLayout: arcBoard(board),
  });
  if (!domain || domain.centers.some(([x, y], i) => {
    const p = api.center(board, i);
    return p[0] !== x || p[1] !== y;
  })) throw Error('Misaligned arc cells');
  return domain.fixed;
}

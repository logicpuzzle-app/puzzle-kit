import { algorithm } from '../../algorithms/runtime.js';
import type { BoardWithGenre, InputModule, Vocabulary } from './profile.js';

export type Panel = 'left' | 'right';
type Point = [number, number];
export interface PanelLayout {
  cells: { panel: Panel; local: number; center: Point }[];
  borders: { panel: Panel; cells: [number, number]; vertices: [number, number]; ends: [Point, Point] }[];
}

export function panelBoard({ h, w, cells, secondCells }: BoardWithGenre) {
  return { h, w, cells, secondCells };
}

export function panelLayout(board: BoardWithGenre, api: InputModule, options: Vocabulary) {
  if (options.paired !== true || typeof options.answerMarks !== 'function')
    throw Error('Incompatible paired board');
  const layout = algorithm<PanelLayout>({ inputPanelLayout: panelBoard(board) });
  if (!layout || layout.cells.some(({ center: [x, y] }, i) => {
    const [u, v] = api.center(board, i);
    return !Number.isFinite(u) || !Number.isFinite(v) || Math.abs(x - u) > 1e-8 || Math.abs(y - v) > 1e-8;
  })) throw Error('Misaligned paired cells');
  return layout;
}

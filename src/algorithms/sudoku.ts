import { algorithm } from './runtime.js';

export function decodeSudokuData(rows: number, cols: number, data: string) {
  return algorithm<number[]>({ sudokuUrl: { decode: { rows, cols, data } } });
}

export function encodeSudokuData(rows: number, cols: number, values: number[]) {
  return algorithm<string>({ sudokuUrl: { encode: { rows, cols, values } } });
}

/** Only matrix offsets and external numeric labels cross the WASM boundary. */
export interface SudokuLayout {
  size: number;
  blocks: { height: number; width: number } | null;
  regions: number[];
  walls: [number, number][];
  implicit: boolean;
  sdk: boolean;
}

export function regularSudokuLayout(size: number, dimensions?: [height: number, width: number]) {
  return algorithm<SudokuLayout>({ sudokuLayout: { regular: { size, dimensions } } });
}

export function inspectSudokuLayout(cells: number, labels: number[]) {
  return algorithm<SudokuLayout>({ sudokuLayout: { inspect: { cells, labels } } });
}

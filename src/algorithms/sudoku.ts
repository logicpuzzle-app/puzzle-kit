import { algorithm } from './runtime.js';

export function decodeSudokuData(rows: number, cols: number, data: string) {
  return algorithm<number[]>({ sudokuUrl: { decode: { rows, cols, data } } });
}

export function encodeSudokuData(rows: number, cols: number, values: number[]) {
  return algorithm<string>({ sudokuUrl: { encode: { rows, cols, values } } });
}

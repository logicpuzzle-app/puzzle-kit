import { algorithm } from '../../algorithms/runtime.js';

export interface Figure { h: number; w: number; edges: number[] }
export type Point = [row: number, col: number];
export type Segment = [Point, Point];
export interface Drawing { h: number; w: number; segments: Segment[] }

export function decodeFigures(decode: unknown) {
  return algorithm<Drawing[]>({ inputShapes: { decode } });
}

export function encodeFigures(encode: unknown) {
  return algorithm<Figure[]>({ inputShapes: { encode } });
}

export function pieceRows(piece: unknown) {
  return typeof piece === 'string' ? algorithm<string[]>({ inputShapes: { piece } }) : null;
}

export function validField(genre: string, key: string, value: unknown, h: number, w: number) {
  if (genre === 'magic-shape' && key === 'shape') return pieceRows(value) !== null;
  if (genre === 'balloon-box' && key === 'shape') return value === 'separate-string';
  if (key === 'outsideShading' || key === 'grayClues' || key === 'visitAllCells') return typeof value === 'boolean';
  if (key === 'figures') return decodeFigures(value) !== null;
  if (key === 'growthArrows') return algorithm({ inputShapes: { paths: { h, w, paths: value } } }) !== null;
}

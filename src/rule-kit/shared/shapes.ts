import { algorithm } from '../../algorithms/runtime.js';

// Stable provider values. The list also covers shapes absent from the
// installed examples, so an editor can round-trip every offered option.
export const zukeiShapes: Readonly<Record<string, readonly [string, string]>> = {
  triangle: ['三角形', 'Triangle'],
  'right-triangle': ['直角三角形', 'Right triangle'],
  'isosceles-triangle': ['二等辺三角形', 'Isosceles triangle'],
  'isosceles-right-triangle': ['直角二等辺三角形', 'Isosceles right triangle'],
  'equilateral-triangle': ['正三角形', 'Equilateral triangle'],
  quadrilateral: ['四角形', 'Quadrilateral'],
  square: ['正方形', 'Square'],
  rectangle: ['長方形', 'Rectangle'],
  rhombus: ['ひし形', 'Rhombus'],
  parallelogram: ['平行四辺形', 'Parallelogram'],
  trapezoid: ['台形', 'Trapezoid'],
  kite: ['凧形', 'Kite'],
  'convex-kite': ['凸の凧形', 'Convex kite'],
  'concave-kite': ['凹の凧形', 'Concave kite'],
  'right-kite': ['直角が2つある凧形', 'Right kite'],
  pentagon: ['五角形', 'Pentagon'],
  'convex-pentagon': ['凸五角形', 'Convex pentagon'],
  'equilateral-pentagon': ['等辺の凸五角形', 'Equilateral convex pentagon'],
  'regular-pentagon': ['正五角形', 'Regular pentagon'],
  hexagon: ['六角形', 'Hexagon'],
  'convex-hexagon': ['凸六角形', 'Convex hexagon'],
  'regular-hexagon': ['正六角形', 'Regular hexagon'],
};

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

/** Optional rule switches exposed by the installed lattice loop programs. */
export function vertexOption(genre: string) {
  if (genre === 'taj-mahal') return 'allow-no-centers';
  if (genre === 'mejilink') return 'allow-empty-loop';
  if (genre === 'line-of-sight' || genre === 'sheep-wolf-slitherlink') return 'all-vertices';
}

export function validField(genre: string, key: string, value: unknown, h: number, w: number) {
  const option = vertexOption(genre);
  if (key === 'shape' && option) return value === option;
  if (key === 'brickLayout') return genre === 'tawamurenga' && typeof value === 'number' &&
    Number.isInteger(value) && value >= 0 && value <= 3;
  if (key === 'sharedPinsOnly') return typeof value === 'boolean';
  if (genre === 'zukei' && key === 'shape') return typeof value === 'string' && Object.hasOwn(zukeiShapes, value);
  if (genre === 'magic-shape' && key === 'shape') return pieceRows(value) !== null;
  if (genre === 'balloon-box' && key === 'shape') return value === 'separate-string';
  if (key === 'outsideShading' || key === 'grayClues' || key === 'visitAllCells') return typeof value === 'boolean';
  if (key === 'figures') return decodeFigures(value) !== null;
  if (key === 'growthArrows') return algorithm({ inputShapes: { paths: { h, w, paths: value } } }) !== null;
}

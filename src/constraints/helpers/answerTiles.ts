import type { TilePuzzle } from '../types.js';

/** Provider values describe the ends of a diagonal or the corner of the
 * filled triangle. White is an explicit answer. A blank has no symbol. */
export const tiles = {
  diagonal: [
    { symbol: 'diagonal-backslash', value: 1, label: 'ruleDb.diagonalDown' },
    { symbol: 'diagonal-slash', value: 2, label: 'ruleDb.diagonalUp' },
  ],
  triangle: [
    { symbol: 'triangle-nw', value: 1, label: 'ruleDb.triangleNW' },
    { symbol: 'triangle-ne', value: 2, label: 'ruleDb.triangleNE' },
    { symbol: 'triangle-se', value: 3, label: 'ruleDb.triangleSE' },
    { symbol: 'triangle-sw', value: 4, label: 'ruleDb.triangleSW' },
    { symbol: 'triangle-white', value: 0, label: 'ruleDb.tileWhite' },
  ],
} as const;

export type TileKind = keyof typeof tiles;
export type Tile = typeof tiles[TileKind][number];

export const tileLabels: ReadonlyMap<string, string> =
  new Map([...tiles.diagonal, ...tiles.triangle].map(t => [t.symbol, t.label]));
const optional = [...tiles.diagonal, ...tiles.triangle.filter(t => t.value === 0)];
export function tileOptions(kind: TilePuzzle | TileKind): readonly Tile[] {
  if (kind === 'slashPack') return optional;
  return kind === 'slant' ? tiles.diagonal : kind === 'shakashaka' ? tiles.triangle : tiles[kind];
}

export function tileValue(kind: TileKind | TilePuzzle, mark: {
  symbolType: string; rotation: number; pointType?: string; directions?: readonly boolean[]; directionAngles?: readonly number[];
}) {
  if (mark.pointType !== 'cell' || mark.rotation !== 0 || mark.directions !== undefined || mark.directionAngles !== undefined)
    return;
  return tileOptions(kind).find(t => t.symbol === mark.symbolType)?.value;
}

export function answerTile(kind: TileKind | TilePuzzle, value: number) {
  return tileOptions(kind).find(t => t.value === value);
}

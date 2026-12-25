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

export function tileValue(kind: TileKind, mark: {
  symbolType: string; rotation: number; pointType?: string; directions?: readonly boolean[]; directionAngles?: readonly number[];
}) {
  if (mark.pointType !== 'cell' || mark.rotation !== 0 || mark.directions !== undefined || mark.directionAngles !== undefined)
    return;
  return tiles[kind].find(t => t.symbol === mark.symbolType)?.value;
}

export function answerTile(kind: TileKind, value: number) {
  return tiles[kind].find(t => t.value === value);
}

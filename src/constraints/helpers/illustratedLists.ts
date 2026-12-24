import { dotNames, dotPattern } from './dotPatterns.js';
import { isPentomino, isWhitePiece, pentominoes, referenceShape, whitePieces } from './pentominoes.js';

const lengths = ['1', '2', '3', '4'] as const;
export const isShipLength = (s: unknown): s is typeof lengths[number] =>
  typeof s === 'string' && lengths.some(v => v === s);

export const illustratedLists = {
  dotPatterns: { labels: dotNames, shape: dotPattern },
  pentominoes: {
    labels: Object.keys(pentominoes),
    shape: (name: string) => isPentomino(name) ? referenceShape(name) : undefined,
  },
  pairedPieces: {
    labels: Object.keys(whitePieces),
    shape: (name: string) => isWhitePiece(name) ? referenceShape(name) : undefined,
  },
  fleet: {
    labels: lengths,
    shape: (name: string) => isShipLength(name)
      ? { h: 1, w: Number(name), black: Array.from({ length: Number(name) }, (_, c) => [0, c]) }
      : undefined,
  },
};

export type IllustratedList = keyof typeof illustratedLists;
export const isIllustrated = (field: string): field is IllustratedList => Object.hasOwn(illustratedLists, field);

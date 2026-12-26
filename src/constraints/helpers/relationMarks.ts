import type { CellHint, SymbolSet } from './cellHints.js';
import { alphabet } from './cellLetters.js';

// These are values in the provider's declared alphabet. Clockwise turns in
// the editor are degrees, independent of the provider and the cell ID.
export const cardinalArrows = [
  { token: 'up', value: 1, rotation: 0 },
  { token: 'right', value: 2, rotation: 90 },
  { token: 'down', value: 3, rotation: 180 },
  { token: 'left', value: 4, rotation: 270 },
] as const;
export const arrowSymbol = 'arrow_B';

const arrows: CellHint[] = cardinalArrows.map(({ token, rotation }) => ({
  token, symbolType: arrowSymbol, rotation, item: { k: 'arrow', v: rotation / 45 },
}));

const question: CellHint = {
  token: 'question', symbolType: 'text-clue:?', rotation: 0, item: { k: 'sym', v: 0, t: '?' },
};
const letters: CellHint[] = [...(alphabet + alphabet.toLowerCase())].map(t => ({
  token: t, symbolType: 'text-clue:' + t, rotation: 0, item: { k: 'sym', v: 0, t },
}));

const pearls: CellHint[] = [
  { token: 'white', symbolType: 'circle', rotation: 0, item: { k: 'circle', v: 0 } },
  { token: 'black', symbolType: 'circle-filled', rotation: 0, item: { k: 'circle', v: 1 } },
];
const gray: CellHint = { token: 'gray', symbolType: 'circle-gray', rotation: 0, item: { k: 'circle', v: 2 } };

export const relationMarks = {
  'pearls': { tool: 'circle', white: false, marks: [...pearls, gray] },
  'two-pearls': { tool: 'circle', white: false, marks: [...pearls, question] },
  'turn-pearls': { tool: 'circle', white: false, marks: [...pearls, gray, question] },
  'wall-arrows': {
    tool: 'arrow', white: true,
    marks: [...arrows, { token: 'wall', symbolType: 'square-filled', rotation: 0, item: { k: 'wall', v: 0 } }],
  },
  'room-arrows': {
    tool: 'arrow', white: true,
    marks: [...arrows, question],
  },
  'bend-arrows': {
    tool: 'arrow', white: false,
    marks: [...arrows, { token: 'circle', symbolType: 'circle', rotation: 0, item: { k: 'bend', v: 0 } }, question],
  },
  'region-letters': {
    tool: 'letter', white: false,
    marks: [...letters, { token: 'unused', symbolType: 'line-d2', rotation: 0, item: { k: 'excluded', v: 0 } }],
  },
} satisfies Record<string, SymbolSet>;

export type RelationReading = keyof typeof relationMarks;
export function isRelationReading(reading: unknown): reading is RelationReading {
  return typeof reading === 'string' && Object.hasOwn(relationMarks, reading);
}

export function arrowValue(symbol: {
  symbolType: string; rotation: number; directions?: readonly boolean[]; directionAngles?: readonly number[];
}) {
  if (symbol.directions !== undefined || symbol.directionAngles !== undefined) return;
  if (symbol.symbolType === 'cross' && symbol.rotation === 0) return 0;
  if (symbol.symbolType === arrowSymbol) return cardinalArrows.find(a => a.rotation === symbol.rotation)?.value;
}

export function givenArrow(clue: unknown) {
  if (clue === null || clue === 'question') return;
  const arrow = cardinalArrows.find(a => a.token === clue);
  if (!arrow) throw Error('Invalid direction clue');
  return arrow.value;
}

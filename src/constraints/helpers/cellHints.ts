import { isRelationReading, relationMarks } from './relationMarks.js';
import { stationToken } from './stationDistances.js';
import { alphabet } from './cellLetters.js';
import { addStep, goalMark, stepMark, stepMarks } from './stepHints.js';
import { circleColors, type CircleReading } from './circleHints.js';

export const glyphTool = 'tapa:sym';
export const arrowTool = 'tapa:arrow';
export const arrowDirections = ['up', 'upRight', 'right', 'downRight', 'down', 'downLeft', 'left', 'upLeft'] as const;

export interface CellHint {
  token: string;
  symbolType: string;
  rotation: number;
  directions?: readonly boolean[];
  item: { k: string; v: number; t?: string };
}

export interface SymbolSet {
  tool: 'station' | 'fish' | 'arrow' | 'circle' | 'piece' | 'letter' | 'maze';
  white: boolean;
  given?: boolean;
  marks: readonly CellHint[];
  sizes?: readonly number[];
}

function circles(mode: CircleReading): SymbolSet {
  return {
    tool: 'circle', white: false,
    marks: circleColors(mode).map((color, v) => ({
      token: 'circle:' + color, symbolType: color === 'white' ? 'circle' : 'circle-filled',
      rotation: 0, item: { k: 'circle', v },
    })),
  };
}

function arrows(): SymbolSet {
  return {
    tool: 'arrow', white: true, sizes: Object.freeze([6, 8, 10]),
    marks: (['black', 'white'] as const).flatMap(color => arrowDirections.map((direction, v) => ({
      token: 'arrow:' + color + ':' + direction, symbolType: color === 'white' ? 'arrow_B-outline' : 'arrow_B',
      rotation: v * 45, item: { k: 'arrow', v, ...(color === 'white' && { t: 'w' }) },
    }))),
  };
}

export const pieces = [
  ['♔', 'king'], ['♕', 'queen'], ['♖', 'rook'], ['♗', 'bishop'], ['♘', 'knight'],
  ['♚', 'king'], ['♛', 'queen'], ['♜', 'rook'], ['♝', 'bishop'], ['♞', 'knight'],
] as const;

function glyphs(tool: 'piece' | 'letter', endpoint = false): SymbolSet {
  const chars = tool === 'piece' ? pieces.map(([char]) => char) : [...alphabet];
  return {
    tool, white: tool === 'piece',
    marks: chars.map(t => ({
      token: 'glyph:' + t, symbolType: 'text-clue:' + t, rotation: 0, item: { k: 'sym', t, v: endpoint ? 1 : 0 },
    })),
  };
}

const placements = {
  'equal-attacks': glyphs('piece'),
  'one-per-symbol': glyphs('letter'),
  'unshaded-symbols': glyphs('letter'),
};
export function isGlyphPlacement(value: unknown): value is keyof typeof placements {
  return typeof value === 'string' && Object.hasOwn(placements, value);
}

// The same vocabulary describes the file, the editor and the solver.
// The ink used to draw a mark need not be the shading of its cell.
const sets = {
  'station-network': {
    tool: 'station', white: true,
    marks: [{ token: stationToken, symbolType: 'text-clue:駅', rotation: 0, item: { k: 'ctext', v: 0, t: '駅' } }],
  } satisfies SymbolSet,
  'fishing-paths': {
    tool: 'fish', white: false,
    marks: [{ token: 'glyph:🐟', symbolType: 'text-clue:🐟', rotation: 0, item: { k: 'sym', v: 0, t: '🐟' } }],
  } satisfies SymbolSet,
  'toward-star': { tool: 'arrow', white: false, marks: stepMarks, sizes: Object.freeze([5, 6, 8]) } satisfies SymbolSet,
  ...placements,
  ...relationMarks,
  'spell-paths': { ...glyphs('letter'), given: true },
  'match-letters': glyphs('letter', true),
  'circle-turns': circles('circle-turns'),
  'snake-cover': circles('snake-cover'),
  'directional-shading': arrows(),
};
export type SymbolReading = keyof typeof sets;
export function symbolSet(mode: SymbolReading): SymbolSet {
  return sets[mode];
}

export function locksCell(mode?: SymbolReading) {
  return !mode || symbolSet(mode).white || !!symbolSet(mode).given;
}

export function readCellHint(value: unknown, mode?: SymbolReading) {
  return mode && symbolSet(mode).marks.find(hint => hint.token === value);
}

export function placedCellHint(symbol: {
  symbolType: string; rotation: number; directions?: readonly boolean[]; directionAngles?: readonly number[];
}, mode: SymbolReading) {
  if (isRelationReading(mode) && (symbol.directions !== undefined || symbol.directionAngles !== undefined)) return;
  if (mode === 'toward-star') {
    if (symbol.rotation !== 0 || symbol.directionAngles !== undefined) return;
    if (symbol.symbolType === 'arrow_cross') return stepMark(symbol.directions);
    if (symbol.symbolType === goalMark.symbolType && symbol.directions === undefined) return goalMark;
    return;
  }
  return symbolSet(mode).marks.find(hint => hint.symbolType === symbol.symbolType &&
    (hint.item.k === 'circle' && !isRelationReading(mode) || hint.rotation === symbol.rotation));
}

/** Only the import adapter reads external numeric slots. Never infer a
 * position from a Kit cell, vertex or symbol identifier. */
export function placeCellHints(cells: (string | null)[], items: unknown[], mode: SymbolReading) {
  const { marks } = symbolSet(mode);
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') throw Error('Invalid cell symbol');
    const { k, v, c, t } = raw as Record<string, unknown>;
    if (mode === 'toward-star' && k === 'arrow') {
      if (Object.keys(raw).length !== 3 || !Array.isArray(c) || c.length !== 1 || !Number.isInteger(c[0]))
        throw Error('Invalid arrow');
      const step = addStep(cells[c[0]], v);
      if (!step) throw Error('Invalid or overlapping step');
      cells[c[0]] = step.token;
      continue;
    }
    const hint = marks.find(({ item }) => k === item.k && v === item.v && t === item.t);
    if (!hint || Object.keys(raw).length !== (hint.item.t === undefined ? 3 : 4) ||
        !Array.isArray(c) || c.length !== 1 || !Number.isInteger(c[0]) || cells[c[0]] !== null)
      throw Error('Invalid or overlapping cell symbol');
    cells[c[0]] = hint.token;
  }
}

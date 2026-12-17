import { circleColors, type CircleReading } from './circleHints.js';

export const arrowTool = 'tapa:arrow';
export const arrowDirections = ['up', 'upRight', 'right', 'downRight', 'down', 'downLeft', 'left', 'upLeft'] as const;

export interface CellHint {
  token: string;
  symbolType: string;
  rotation: number;
  item: { k: string; v: number; t?: string };
}

interface SymbolSet {
  tool: string;
  white: boolean;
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

// The same vocabulary describes the file, the editor and the solver.
// The ink used to draw a mark need not be the shading of its cell.
const sets = {
  'circle-turns': circles('circle-turns'),
  'snake-cover': circles('snake-cover'),
  'directional-shading': arrows(),
};
export type SymbolReading = keyof typeof sets;
export function symbolSet(mode: SymbolReading): SymbolSet {
  return sets[mode];
}

export function readCellHint(value: unknown, mode?: SymbolReading) {
  return mode && symbolSet(mode).marks.find(hint => hint.token === value);
}

export function placedCellHint(symbol: { symbolType: string; rotation: number }, mode: SymbolReading) {
  return symbolSet(mode).marks.find(hint => hint.symbolType === symbol.symbolType &&
    (hint.item.k === 'circle' || hint.rotation === symbol.rotation));
}

/** Only the import adapter reads external numeric slots. Never infer a
 * position from a Kit cell, vertex or symbol identifier. */
export function placeCellHints(cells: (string | null)[], items: unknown[], mode: SymbolReading) {
  const { marks } = symbolSet(mode);
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') throw Error('Invalid cell symbol');
    const { k, v, c, t } = raw as Record<string, unknown>;
    const hint = marks.find(({ item }) => k === item.k && v === item.v && t === item.t);
    if (!hint || Object.keys(raw).length !== (hint.item.t === undefined ? 3 : 4) ||
        !Array.isArray(c) || c.length !== 1 || !Number.isInteger(c[0]) || cells[c[0]] !== null)
      throw Error('Invalid or overlapping cell symbol');
    cells[c[0]] = hint.token;
  }
}

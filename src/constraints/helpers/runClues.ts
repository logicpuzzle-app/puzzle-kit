import { readOutsideSymbol } from './outsideSymbol.js';
import { allowedSides, isOutsideCount, isOutsideSymbol, leadingSide, outsideLimit, outsidePositions, sideAxis, type OutsideSymbol } from './perimeter.js';
import type { PuzzleElements, TapaClue } from '../../types';
import type { Lattice } from './lattice';
import { parseRuns, readRuns, type OutsideKind, type Run } from './runValues.js';
export { readRuns, type OutsideKind, type Run } from './runValues.js';

/** Only scalar labels use the compact digit notation. Each array entry is one whole run. */
export function readRingClue(clue: TapaClue): Run[] | null {
  if (clue.values === undefined) {
    return typeof clue.value === 'string' || typeof clue.value === 'number'
      ? readRuns(String(clue.value), 'ring-runs', 8) : null;
  }
  if (!Array.isArray(clue.values)) return null;
  const parts = Array.from(clue.values, value =>
    typeof value === 'string' || typeof value === 'number' ? String(value).normalize('NFKC').trim() : '');
  return parseRuns(parts, 'ring-runs', 8);
}

/** A null entry means this cell has more than one clue. Do not pick a winner. */
export function storedRings(layer: PuzzleElements) {
  const entries = new Map<string, { key: string; clue: TapaClue; values: Run[] | null } | null>();
  for (const [key, clue] of Object.entries(layer.tapaClues ?? {})) {
    if (!clue || typeof clue.cellId !== 'string') continue;
    entries.set(clue.cellId, entries.has(clue.cellId) ? null : { key, clue, values: readRingClue(clue) });
  }
  if (entries.size) for (const n of Object.values(layer.numbers)) {
    if (n.position === 'center' && entries.has(n.cellId)) entries.set(n.cellId, null);
  }
  return entries;
}

export function ringClues(b: Lattice, labels: Map<string, string>, layer: PuzzleElements) {
  const result = new Map<string, Run[]>();
  const add = (id: string, values: Run[] | null) => {
    if (!values || !b.cells.has(id) || result.has(id)) return false;
    result.set(id, values);
    return true;
  };
  for (const [id, value] of labels) if (!add(id, readRuns(value, 'ring-runs', 8))) return null;
  for (const clue of Object.values(layer.tapaClues ?? {})) {
    if (!clue || typeof clue.cellId !== 'string') return null;
    if (b.excluded.has(clue.cellId)) continue;
    if (!add(clue.cellId, readRingClue(clue))) return null;
  }
  return result;
}

// Outside entries belong to logical rows/columns, not a particular cell.
// Each side is explicitly indexed from the top or left of the playable area.
export function outsideClues(layer: PuzzleElements, kind: OutsideKind | OutsideSymbol, h: number, w: number) {
  const row = new Map<number, Run[] | [string]>(), column = new Map<number, Run[] | [string]>();
  const sides = { top: column, left: row, right: new Map<number, Run[] | [string]>(), bottom: new Map<number, Run[] | [string]>() };
  for (const [axis, clues, count, length] of [
    ['row', layer.rowClues, h, w], ['col', layer.colClues, w, h],
  ] as const) {
    for (const clue of Object.values(clues ?? {})) {
      const side = clue?.side === undefined ? leadingSide(axis) : clue.side;
      if (!allowedSides(kind).includes(side) || sideAxis(side) !== axis || clue?.[axis === 'row' ? 'col' : 'row'] !== undefined) return null;
      const target = sides[side];
      const index = clue?.[axis];
      if (index === undefined || !Number.isInteger(index) || index < 0 || index >= outsidePositions(kind, count) || target.has(index) || !Array.isArray(clue.values)) return null;
      if (isOutsideSymbol(kind)) {
        if (clue.values.length || (kind === 'balanced-counts' && target.size)) return null;
        const text = readOutsideSymbol(kind, clue.text, length, side);
        if (!text || text !== clue.text) return null;
        target.set(index, [text]);
        continue;
      }
      if (clue.text !== undefined) return null;
      if (isOutsideCount(kind) && (clue.values.length !== 1 ||
          !(Number.isInteger(clue.values[0]) || kind === 'question-count' && clue.values[0] === '?'))) return null;
      const list = readRuns(clue.values.join(',') || '0', kind, outsideLimit(kind, length, count));
      if (!list) return null;
      target.set(index, list);
    }
  }
  return { row, column, sides };
}

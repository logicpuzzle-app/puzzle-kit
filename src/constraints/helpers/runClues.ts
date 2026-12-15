import type { PuzzleElements } from '../../types';
import type { Lattice } from './lattice';

export type Run = number | '?';
export type OutsideKind = 'outside-runs' | 'outside-sum' | 'outside-number-zero';

export function readRuns(raw: string, kind: OutsideKind | 'ring-runs', length: number): Run[] | null {
  const s = raw.normalize('NFKC').trim();
  if (!s) return null;
  const ring = kind === 'ring-runs';
  const parts = ring ? s.replace(/[,、\s]+/gu, '').split('') : s.split(/[,、\s]+/u);
  if (!parts.every(v => v === '?' || /^(0|[1-9]\d*)$/.test(v))) return null;
  const values = parts.map((v): Run => v === '?' ? v : Number(v));
  if (kind === 'outside-number-zero') return values.length === 1 && values[0] !== '?' && values[0] <= length ? values : null;
  if (kind === 'outside-sum') return values.length === 1 && values[0] !== '?' && values[0] > 0 && values[0] <= 45 ? values : null;
  if (!ring && values.includes('?')) return null;
  if (values.includes(0)) return values.length === 1 ? values : null;
  const spaces = values.length > 1 ? values.length - (ring ? 0 : 1) : 0;
  return values.reduce<number>((sum, n) => sum + (n === '?' ? 1 : n), spaces) <= length ? values : null;
}

export function ringClues(b: Lattice, labels: Map<string, string>, layer: PuzzleElements) {
  const result = new Map<string, Run[]>();
  const add = (id: string, text: string) => {
    const values = readRuns(text, 'ring-runs', 8);
    if (!values || !b.cells.has(id) || result.has(id)) return false;
    result.set(id, values);
    return true;
  };
  for (const [id, value] of labels) if (!add(id, value)) return null;
  for (const clue of Object.values(layer.tapaClues ?? {})) {
    if (b.excluded.has(clue.cellId)) continue;
    if (!add(clue.cellId, Array.isArray(clue.values) ? clue.values.join(',') : String(clue.value))) return null;
  }
  return result;
}

// Outside entries belong to logical rows/columns, not a particular cell.
// Each side is explicitly indexed from the top or left of the playable area.
export function outsideClues(layer: PuzzleElements, kind: OutsideKind, h: number, w: number) {
  const row = new Map<number, Run[]>(), column = new Map<number, Run[]>();
  for (const [axis, clues, target, count, length] of [
    ['row', layer.rowClues, row, h, w], ['col', layer.colClues, column, w, h],
  ] as const) {
    for (const clue of Object.values(clues ?? {})) {
      const index = clue?.[axis];
      if (index === undefined || !Number.isInteger(index) || index < 0 || index >= count || target.has(index) || !Array.isArray(clue.values)) return null;
      if (kind === 'outside-number-zero' && (clue.values.length !== 1 || !Number.isInteger(clue.values[0]))) return null;
      const list = readRuns(clue.values.join(',') || '0', kind, length);
      if (!list) return null;
      target.set(index, list);
    }
  }
  return { row, column };
}

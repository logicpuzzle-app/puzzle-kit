import { upperBound } from '../../algorithms/bounds.js';
import type { PuzzleElements, SymbolElement } from '../../types';
import type { EntryClue } from '../types';
import { orderedAdjacencies } from '../../rule-kit/rooms';
import { entryRooms, sparseEntry } from '../schemas/numberEntries';
import { borders, cellLabels, pair, type Lattice } from './lattice';
import type { LitsContext } from './litsBorders';
import { outsideClues } from './runClues';
import { perimeterSides, sideAxis } from './perimeter';

/** Shared by examples, the validator, and the SDK boundary. Edges are
 * enumerated by the two neighbouring cells, using this board's incidence. */
export function dotTargets(ctx: LitsContext, b: Lattice) {
  const layout = borders(ctx, b, ctx.puzzle.problem);
  if (!layout || b.rows.some(row => row.length !== b.w)) return null;
  const slots = new Map<string, number>();
  for (const [a, c] of orderedAdjacencies(b.rows)) {
    const edge = layout.between.get(pair(a, c));
    if (!edge || slots.has(edge.id)) return null;
    slots.set(edge.id, slots.size);
  }
  return slots;
}

export function entrySymbol(kind: EntryClue, s: Omit<SymbolElement, 'id'>) {
  if (s.layer !== 'problem' || s.rotation !== 0 || s.directionAngles || s.directions) return;
  if (kind === 'dots' && s.pointType === 'edge') {
    if (s.symbolType === 'circle') return 'white';
    if (s.symbolType === 'circle-filled') return 'black';
  }
  if (s.pointType !== 'cell') return;
  if (kind === 'circles' && s.symbolType === 'circle') return 'circle';
  if (kind === 'spot' && s.symbolType === 'cross') return 'cross';
  if (kind === 'degree' && s.symbolType === 'text-clue:?') return 'required';
}

export function entryMax(kind: EntryClue, h: number, w: number) {
  if (kind === 'degree') return 4;
  if (kind === 'circles') return 999;
  return upperBound(kind === 'dots' || kind === 'skyline' ? 'longSide' : 'area', h, w);
}

export function entryValues(kind: EntryClue, layer: 'problem' | 'answer', data: PuzzleElements, b: Lattice) {
  if (layer === 'answer' && Object.entries(data).some(([key, value]) =>
      key !== 'numbers' && !(key === 'surfaces' && sparseEntry(kind)) && value && Object.keys(value).length)) return null;
  const labels = cellLabels(b, data);
  if (!labels || labels.size !== Object.keys(data.numbers).length) return null;
  const max = entryMax(kind, b.h, b.w);
  const values = new Map<string, number>();
  for (const [id, n] of Object.entries(data.numbers)) {
    const value = Number(n.value);
    if (n.id !== id || n.layer !== layer || n.direction || n.angle || n.position !== 'center' ||
        !Number.isSafeInteger(value) || value <= 0 || value > max || String(value) !== n.value) return null;
    values.set(n.cellId, value);
  }
  return values;
}

// A confirmed empty cell in a sparse answer can be the only visible
// player input. It must not hide a number, a required cell or a cross.
export function entryBlanks(data: PuzzleElements, b: Lattice, hints: NonNullable<ReturnType<typeof entryClues>>,
  values: Map<string, number>) {
  const seen = new Set<string>();
  for (const [id, s] of Object.entries(data.surfaces)) {
    if (id !== s.id || s.layer !== 'answer' || s.displayMode !== 'dot' || !b.cells.has(s.cellId) ||
        hints.given.has(s.cellId) || hints.blocked.has(s.cellId) || values.has(s.cellId) || seen.has(s.cellId)) return false;
    seen.add(s.cellId);
  }
  return true;
}

export function entryClues(kind: EntryClue, ctx: LitsContext, b: Lattice) {
  if (b.cells.size !== b.h * b.w || (kind === 'skyline' && b.h !== b.w)) return null;
  const { problem } = ctx.puzzle;
  const fields = new Set(['numbers', 'symbols']);
  if (entryRooms(kind)) {
    for (const k of ['roomMap', 'lines', 'walls', 'edges']) fields.add(k);
    for (const line of Object.values(problem.lines)) {
      if (line.layer !== 'problem' || line.boundaryClue || line.isFree || line.directed ||
          (line.lineTarget !== 'wall' && line.lineTarget !== 'edge')) return null;
    }
  }
  if (kind === 'skyline') {
    fields.add('rowClues');
    fields.add('colClues');
  }
  if (Object.entries(problem).some(([key, value]) => !fields.has(key) && value && Object.keys(value).length)) return null;
  const given = entryValues(kind, 'problem', problem, b);
  if (!given || kind === 'dots' && given.size > 0) return null;
  const targets = kind === 'dots' ? dotTargets(ctx, b) : null;
  if (kind === 'dots' && !targets) return null;
  const dots = targets ? Array<number>(targets.size).fill(0) : undefined;
  const blocked = new Set<string>();
  const active = new Set(given.keys());
  for (const [id,s] of Object.entries(problem.symbols)) {
    const mark = entrySymbol(kind, s);
    if (id !== s.id || !mark) return null;
    if (mark === 'white' || mark === 'black') {
      const slot = targets?.get(s.cellId);
      if (slot === undefined || !dots || dots[slot] !== 0) return null;
      dots[slot] = mark === 'white' ? 1 : 2;
    } else {
      if (!b.cells.has(s.cellId) || active.has(s.cellId) || blocked.has(s.cellId)) return null;
      if (mark === 'cross') blocked.add(s.cellId);
      else {
        active.add(s.cellId);
        if (mark === 'required') given.set(s.cellId, -1);
      }
    }
  }
  if (kind === 'circles') {
    for (const id of b.cells.keys()) if (!active.has(id)) blocked.add(id);
  }
  const outside = kind === 'skyline' ? outsideClues(problem, 'heights', b.h, b.w) : undefined;
  if (outside === null) return null;
  const sides = outside && perimeterSides.map(side =>
    Array.from({ length: sideAxis(side) === 'row' ? b.h : b.w }, (_, index) => {
      const value = outside.sides[side].get(index)?.[0];
      return value === undefined ? null : Number(value);
    }));
  return { given, blocked, dots, sides };
}

import { roomArrows, roomDirection } from './roomDirections.js';
import { upperBound } from '../../algorithms/bounds.js';
import type { PuzzleElements, PuzzleState, SymbolElement } from '../../types';
import type { EntryClue } from '../types';
import { orderedAdjacencies } from '../../rule-kit/rooms';
import { pairedSigns, roomSign } from './roomSigns.js';
import { alphabet } from './cellLetters.js';
import { boardCounts, validParameters } from './boardCounts.js';
import { streamTokens } from './outsideSymbol.js';
import { blockEntry, entryRim, entryRooms, sparseEntry } from '../schemas/numberEntries';
import { borders, cellLabels, isBlackSurface, pair, type Lattice } from './lattice';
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

/** Only a new board with no parameters defaults to ABC. An explicit
 * count is a clue and must fit both the alphabet and the current grid. */
export function abcLetters(problem: PuzzleElements, h: number, w: number) {
  const limit = upperBound('alphabetLimit', h, w);
  if (h !== w || limit < 1) return '';
  const params = problem.ruleParameters;
  if (params === undefined) return alphabet.slice(0, Math.min(boardCounts.abcSize.initial, limit));
  if (!validParameters('abcSize', params, h * w) || !params.abcSize || params.abcSize > limit) return '';
  return alphabet.slice(0, params.abcSize);
}

/** Reducing the alphabet must not silently drop clues or progress. */
export function abcFits({ problem, answer }: PuzzleState, letters: string) {
  const fits = (value?: string) => value?.length === 1 && letters.includes(value);
  return letters.length > 0 && [problem, answer].every(layer => Object.values(layer.numbers).every(n => fits(n.value))) &&
    [problem.rowClues, problem.colClues].every(side => Object.values(side ?? {}).every(c => fits(c.text)));
}

export function sumLimit(problem: PuzzleElements, h: number, w: number) {
  const params = problem.ruleParameters;
  if (params === undefined) return boardCounts.sumDigits.initial;
  return validParameters('sumDigits', params, h * w) ? params.sumDigits! : 0;
}

export function sumDigitsFit({ problem, answer }: PuzzleState, max: number) {
  return [problem, answer].every(layer => Object.values(layer.numbers)
    .every(n => /^[1-9]$/.test(n.value) && Number(n.value) <= max));
}

export function entryMax(kind: EntryClue, h: number, w: number, problem?: PuzzleElements) {
  if (kind === 'sums') return problem ? sumLimit(problem, h, w) : boardCounts.sumDigits.max();
  if (kind === 'abc') return problem ? abcLetters(problem, h, w).length : upperBound('alphabetLimit', h, w);
  if (kind === 'blocks') return h === w ? upperBound('blockDigits', h, w) : 0;
  if (kind === 'directions') return roomArrows.length;
  if (kind === 'signs') return pairedSigns.length;
  if (kind === 'degree') return 4;
  if (kind === 'circles') return 999;
  return upperBound(kind === 'dots' || kind === 'skyline' ? 'longSide' : 'area', h, w);
}

export function entryValues(kind: EntryClue, layer: 'problem' | 'answer', data: PuzzleElements, b: Lattice, problem = data) {
  if (layer === 'answer' && Object.entries(data).some(([key, value]) =>
      key !== 'numbers' && !(key === 'surfaces' && (sparseEntry(kind) || blockEntry(kind))) && value && Object.keys(value).length)) return null;
  const labels = cellLabels(b, data);
  if (!labels || labels.size !== Object.keys(data.numbers).length) return null;
  const max = entryMax(kind, b.h, b.w, problem);
  if (max < 1) return null;
  const values = new Map<string, number>();
  for (const [id, n] of Object.entries(data.numbers)) {
    if (typeof n.value !== 'string' || kind === 'abc' && n.value.length !== 1) return null;
    if (n.id !== id || n.layer !== layer || n.direction || n.angle || n.position !== 'center') return null;
    if (kind === 'sums' && (n.direction !== undefined || n.angle !== undefined || n.clueShade !== undefined ||
        n.sightOrder !== undefined || n.candidates)) return null;
    if (kind === 'signs' || kind === 'directions') {
      if (n.direction !== undefined || n.angle !== undefined || n.clueShade !== undefined ||
          n.sightOrder !== undefined || n.candidates) return null;
      if (layer === 'problem' && n.value === '?') values.set(n.cellId, -1);
      else {
        const mark = kind === 'directions' ? roomDirection(n.value) : roomSign(n.value);
        if (!mark || mark > max && !(kind === 'directions' && layer === 'problem' && mark === 5)) return null;
        values.set(n.cellId, mark);
      }
      continue;
    }
    const value = kind === 'abc' ? alphabet.indexOf(n.value) + 1 : Number(n.value);
    if (!Number.isSafeInteger(value) || value <= 0 || value > max || kind !== 'abc' && String(value) !== n.value) return null;
    values.set(n.cellId, value);
  }
  return values;
}

// Dots confirm an empty cell on a sparse board. Only a filled black
// answer in Doppelblock or Japanese Sums contributes an actual block to the checklist.
export function entryMarks(kind: EntryClue, data: PuzzleElements, b: Lattice, hints: NonNullable<ReturnType<typeof entryClues>>,
  values: Map<string, number>) {
  const seen = new Set<string>();
  for (const [id, s] of Object.entries(data.surfaces)) {
    const valid = blockEntry(kind)
      ? typeof s.color === 'string' && (s.displayMode === undefined || s.displayMode === 'fill') && isBlackSurface(s)
      : sparseEntry(kind) && s.displayMode === 'dot';
    if (id !== s.id || s.layer !== 'answer' || !valid || !b.cells.has(s.cellId) ||
        hints.given.has(s.cellId) || hints.blocked.has(s.cellId) || values.has(s.cellId) || seen.has(s.cellId)) return null;
    seen.add(s.cellId);
  }
  return blockEntry(kind) ? seen : hints.blocked;
}

export function entryClues(kind: EntryClue, ctx: LitsContext, b: Lattice) {
  const rim = entryRim(kind);
  if (b.cells.size !== b.h * b.w || (rim && kind !== 'sums' && b.h !== b.w)) return null;
  const { problem } = ctx.puzzle;
  const fields = new Set(['numbers', 'symbols']);
  if (entryRooms(kind)) {
    for (const k of ['roomMap', 'lines', 'walls', 'edges']) fields.add(k);
    for (const line of Object.values(problem.lines)) {
      if (line.layer !== 'problem' || line.boundaryClue || line.isFree || line.directed ||
          (line.lineTarget !== 'wall' && line.lineTarget !== 'edge')) return null;
    }
  }
  const letters = kind === 'abc' ? abcLetters(problem, b.h, b.w) : undefined;
  if (letters !== undefined) {
    if (!letters) return null;
    fields.add('ruleParameters');
  }
  if (kind === 'sums') fields.add('ruleParameters');
  if (rim) {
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
  const outside = rim ? outsideClues(problem, rim, b.h, b.w) : undefined;
  if (outside === null) return null;
  const readSums = (side: 'top' | 'left', count: number) => Array.from({ length: count }, (_, index) => {
    const value = outside?.sides[side].get(index)?.[0];
    return value === undefined ? null : streamTokens(String(value));
  });
  const sums = kind === 'sums' ? {
    max: sumLimit(problem, b.h, b.w), top: readSums('top', b.w), left: readSums('left', b.h),
  } : undefined;
  const sides = !sums && outside ? perimeterSides.map(side =>
    Array.from({ length: sideAxis(side) === 'row' ? b.h : b.w }, (_, index) => {
      const value = outside.sides[side].get(index)?.[0];
      if (value === undefined) return null;
      return letters ? letters.indexOf(String(value)) + 1 : Number(value);
    })) : undefined;
  if (letters && sides?.some(row => row.includes(0))) return null;
  return { given, blocked, dots, sides, letters, sums };
}

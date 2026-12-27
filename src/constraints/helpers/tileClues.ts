import type { PuzzleElements } from '../../types';
import { readVertexSymbol } from '../../utils/vertexClueSymbols.js';
import type { TilePuzzle } from '../types';
import { tileValue } from './answerTiles.js';
import type { Lattice } from './lattice.js';
import { litsReferenceMode, type LitsContext } from './litsBorders.js';
import { vertexMark } from './markedVertices.js';
import { vertexRows } from './vertexRows.js';

function only(data: PuzzleElements, field: 'numbers' | 'symbols') {
  return Object.entries(data).every(([key, value]) =>
    key === field || value === undefined || value !== null && typeof value === 'object' && Object.keys(value).length === 0);
}

export function tileClues(kind: TilePuzzle, ctx: LitsContext, b: Lattice) {
  const { problem } = ctx.puzzle;
  const given = new Map<string, number>();
  if (b.cells.size !== b.h * b.w) return null;
  if (kind === 'slant') {
    if (!only(problem, 'symbols')) return null;
    try {
      const ids = vertexRows(ctx.grid, { topology: ctx.topology, useTopology: litsReferenceMode(ctx) === 'topology' }).flat();
      const slots = new Map(ids.map((id, i) => [id, i]));
      const vertices = Array<number | null>(ids.length).fill(null);
      for (const [id, s] of Object.entries(problem.symbols)) {
        const slot = slots.get(s.cellId);
        const n = readVertexSymbol(s.symbolType);
        if (s.id !== id || !vertexMark('diagonal', s) || typeof n !== 'number' ||
            slot === undefined || vertices[slot] !== null) return null;
        vertices[slot] = n;
      }
      return { vertices, given };
    } catch {
      return null;
    }
  }
  if (!only(problem, 'numbers')) return null;
  for (const [id, n] of Object.entries(problem.numbers)) {
    if (n.id !== id || n.layer !== 'problem' || n.position !== 'center' || n.direction || n.angle ||
        n.candidates || typeof n.value !== 'string' || !b.cells.has(n.cellId) || given.has(n.cellId)) return null;
    const v = n.value === '?' ? -1 : Number(n.value);
    if (n.value !== '?' && (!Number.isSafeInteger(v) || String(v) !== n.value ||
        (kind === 'slashPack' ? v < 1 || v > 4095 : v < 0 || v > 4))) return null;
    given.set(n.cellId, v);
  }
  return { given, vertices: undefined };
}

export function tileMarks(kind: TilePuzzle, answer: PuzzleElements, b: Lattice, given: ReadonlyMap<string, number>) {
  if (!only(answer, 'symbols')) return null;
  const marks = new Map<string, number>();
  for (const [id, s] of Object.entries(answer.symbols)) {
    const value = tileValue(kind, s);
    if (s.id !== id || s.layer !== 'answer' || value === undefined ||
        !b.cells.has(s.cellId) || marks.has(s.cellId) || given.has(s.cellId)) return null;
    marks.set(s.cellId, value);
  }
  return marks;
}

import { circleClue } from '../../utils/circleClues';
import { readVertexSymbol } from '../../utils/vertexClueSymbols';
import { alphabet } from './cellLetters';
import { hasFillRooms, type Coloring } from '../schemas/coloring';
import { cellLabels, type Lattice } from './lattice';
import { litsReferenceMode, type LitsContext } from './litsBorders';
import { vertexRows } from './vertexRows';

type Profile = Pick<Coloring, 'clue' | 'min' | 'max'>;

/** Lossless input shared by the checking and SDK boundaries. A vertex
 * slot is never interpreted as a cell, even if their keys are equal. */
export function coloringClues(profile: Profile, ctx: LitsContext, b: Lattice) {
  const { problem } = ctx.puzzle;
  const { clue, min, max } = profile;
  const fields = new Set([clue === 'vertex' || clue === 'dots' ? 'symbols' : 'numbers']);
  if (hasFillRooms(clue)) {
    for (const field of ['roomMap', 'lines', 'walls', 'edges']) fields.add(field);
  }
  if (Object.entries(problem).some(([key, value]) => !fields.has(key) && value && Object.keys(value).length)) return null;
  const labels = new Map<string, number>();
  const printedBlack = new Set<string>();
  if (clue === 'bareRooms' && Object.keys(problem.numbers).length) return null;
  if (clue === 'vertex') {
    let rows: string[][];
    try {
      rows = vertexRows(ctx.grid, { topology: ctx.topology, useTopology: litsReferenceMode(ctx) === 'topology' });
    } catch {
      return null;
    }
    const keys = rows.flat();
    const index = new Map(keys.map((id, slot) => [id, slot]));
    const vertices = Array<number | null>(keys.length).fill(null);
    for (const [id, symbol] of Object.entries(problem.symbols)) {
      const slot = index.get(symbol.cellId);
      const value = readVertexSymbol(symbol.symbolType);
      if (symbol.pointType !== 'vertex' || symbol.id !== id || symbol.layer !== 'problem' ||
        slot === undefined || vertices[slot] !== null || typeof value !== 'number') return null;
      vertices[slot] = value;
    }
    return { vertices, labels, printedBlack };
  }
  if (clue === 'dots') {
    for (const [id, symbol] of Object.entries(problem.symbols)) {
      const { cellId, symbolType } = symbol;
      if (symbol.id !== id || symbol.layer !== 'problem' || (symbol.pointType ?? 'cell') !== 'cell' ||
        !b.cells.has(cellId) || labels.has(cellId) ||
        !circleClue(symbolType)) return null;
      labels.set(cellId, Number(circleClue(symbolType) === 'black'));
    }
  } else {
    const values = cellLabels(b, problem);
    if (!values || values.size !== Object.keys(problem.numbers).length) return null;
    for (const [id, n] of Object.entries(problem.numbers)) {
      if (n.id !== id || n.direction || n.angle || n.layer !== 'problem' || n.position !== 'center') return null;
      if (clue === 'dual') {
        if (n.clueShade === 'black') printedBlack.add(n.cellId);
        else if (n.clueShade !== 'white') return null;
      } else if (n.clueShade !== undefined) return null;
    }
    for (const [id, text] of values) {
      if (clue === 'letters') {
        const letter = alphabet.indexOf(text);
        if (text.length !== 1 || letter < 0) return null;
        labels.set(id, letter + 1);
      } else if (text === '?') labels.set(id, -1);
      else {
        const n = Number(text);
        if (!Number.isSafeInteger(n) || n < min || n > (max ?? b.cells.size) || String(n) !== text) return null;
        labels.set(id, n);
      }
    }
  }
  return { labels, printedBlack, vertices: undefined };
}

import { fitsRuns } from '../../algorithms/clues.js';
import type { Lattice } from './lattice.js';
import { readWritten } from './writtenClues.js';

// In display order. Each region shares the outer board, including the
// neighboring cells on the other side of the two dividing lines.
export const quadrantReadings = [
  { name: 'Math', label: 'ruleDb.upperMath', keys: '+−×÷', example: '+3', numeric: false },
  { name: 'Knapp', label: 'ruleDb.upperOffset', keys: ',', example: '2,3', numeric: true },
  { name: 'Pata', label: 'ruleDb.lowerWhite', keys: ',', example: '1,2', numeric: true },
  { name: 'LOGIC', label: 'ruleDb.lowerCode', keys: 'OAPC', example: 'OA', numeric: false },
] as const;

export function quadrantAt(row: number, col: number, h: number, w: number) {
  return quadrantReadings[2 * Number(row >= h / 2) + Number(col >= w / 2)];
}

export function cellQuadrant(board: Lattice, id: string) {
  const cell = board.cells.get(id);
  if (!cell) return;
  const row = cell.row - board.top, col = cell.col - board.left;
  if (row >= 0 && col >= 0 && row < board.h && col < board.w)
    return quadrantAt(row, col, board.h, board.w);
}

function isOffset(text: string) {
  return /^[1-9](?:,[1-9]){0,3}$/.test(text);
}

function isWhite(text: string) {
  if (text === '0') return true;
  if (!/^[1-8](?:,[1-8]){0,3}$/.test(text)) return false;
  const values = text.split(',').map(Number);
  return fitsRuns(values, 8);
}

function isMath(text: string) {
  return /^(?:[+×÷][1-9]|−[0-9])$/.test(text);
}

const code = /^[OAPC]{1,4}$/;

export function readQuadrantText(raw: string): [string] | null {
  const text = raw.normalize('NFKC').trim().toUpperCase();
  if (code.test(text)) return [text];
  const expr = readWritten(text, 'clue-arithmetic');
  if (expr && isMath(expr)) return [expr];
  if (!/^\d(?:\s*[,、]?\s*\d){0,3}$/u.test(text)) return null;
  const digits = [...text.replace(/[,、\s]/gu, '')].join(',');
  return isOffset(digits) || isWhite(digits) ? [digits] : null;
}

export function allowedInQuadrant(q: typeof quadrantReadings[number] | undefined, value: string) {
  switch (q?.name) {
    case 'Math': return isMath(value);
    case 'Knapp': return isOffset(value);
    case 'Pata': return isWhite(value);
    case 'LOGIC': return code.test(value);
    default: return false;
  }
}

export function validQuadrantMark(h: number, w: number, slot: number, mark: unknown) {
  return typeof mark === 'string' && mark.startsWith('text:') &&
    allowedInQuadrant(quadrantAt(Math.floor(slot / w), slot % w, h, w), mark.slice(5));
}

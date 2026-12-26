import type { PuzzleElements } from '../../types';
import type { DivisionClue } from '../types';
import { hasHoles } from '../schemas/divisions';
import { alphabet } from './cellLetters';
import { compassCounts } from './compassClues';
import { inDomain, type NumberDomain } from './numberSpec';
import type { Lattice } from './lattice';

export const unusedSquare = '#';
export const divisionAlphabet = alphabet + alphabet.toLowerCase();
export const elbowArrows = ['↑', '↓', '←', '→'];

export function divisionDomain(kind: DivisionClue): NumberDomain {
  if (kind === 'compass') return { min: 1, max: 4095, marks: [], compass: true };
  if (kind === 'letter') return { min: 1, max: 52, marks: [...divisionAlphabet], letters: 'white' };
  if (kind === 'hetero') return { min: 1, max: 0, marks: [unusedSquare] };
  if (hasHoles(kind)) return { min: 0, max: 4, marks: ['?', unusedSquare] };
  if (kind === 'mat') return { min: 1, max: 4, marks: ['?'] };
  if (kind === 'elbow') return { min: 1, max: 4095, marks: ['?', ...elbowArrows], clueFrame: 'bend' };
  return { min: 1, max: 4095, marks: ['?'] };
}

/** Local marks are one center record per cell, including the four sides
 * of a compass. An unused square is a given, never a deleted board cell. */
export function divisionClues(kind: DivisionClue, board: Lattice, layer: PuzzleElements) {
  if (board.cells.size !== board.h * board.w || Object.entries(layer)
    .some(([k, v]) => k !== 'numbers' && v && Object.keys(v).length)) return null;
  const spec = divisionDomain(kind);
  const unused = new Set<string>();
  const labels = new Map<string, number>();
  const arrows = new Map<string, number>();
  const compass = new Map<string, number[]>();
  const seen = new Set<string>();
  for (const [id, n] of Object.entries(layer.numbers)) {
    const { cellId, value } = n;
    if (id !== n.id || !board.cells.has(cellId) || seen.has(cellId) || n.layer !== 'problem' ||
        n.position !== 'center' || n.direction !== undefined || n.angle !== undefined ||
        n.clueShade !== undefined || n.sightOrder !== undefined || n.candidates || !inDomain(spec, value)) return null;
    seen.add(cellId);
    if (value === unusedSquare) unused.add(cellId);
    else if (kind === 'compass') {
      const counts = compassCounts(value);
      if (!counts) return null;
      compass.set(cellId, counts);
    } else if (kind === 'letter') labels.set(cellId, divisionAlphabet.indexOf(value) + 1);
    else if (kind === 'elbow' && elbowArrows.includes(value)) arrows.set(cellId, elbowArrows.indexOf(value) + 1);
    else labels.set(cellId, value === '?' ? -1 : Number(value));
  }
  return { unused, labels, arrows, compass };
}

export function divisionMark(value: string | number) {
  if (value === 'unused') return unusedSquare;
  if (value === 'circle' || value === 'question') return '?';
  if (typeof value === 'string') {
    if (value.startsWith('seq:')) return value.slice(4);
    const d = ['up', 'down', 'left', 'right'].indexOf(value);
    if (d >= 0) return elbowArrows[d];
  }
  return String(value);
}

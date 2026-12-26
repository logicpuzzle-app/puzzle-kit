import type { PuzzleElements } from '../../types';
import type { DivisionClue } from '../types';
import { grayClueColor } from './cellBackground';
import { givenDividers, hasHoles, isPiece } from '../schemas/divisions';
import { roomSign, roomSigns, sampleSign } from './roomSigns';
import { alphabet } from './cellLetters';
import { compassCounts } from './compassClues';
import { inDomain, type NumberDomain } from './numberSpec';
import type { Lattice } from './lattice';

export const unusedSquare = '#';
export const divisionAlphabet = alphabet + alphabet.toLowerCase();
export const elbowArrows = ['↑', '↓', '←', '→'];

export function pieceLetters(kind?: DivisionClue) {
  return kind === 'tetra' ? 'ILOST' : kind === 'penta' ? 'FILNPTUVWXYZ' : '';
}

export function divisionDomain(kind: DivisionClue): NumberDomain {
  if (kind === 'domino') return { min: 0, max: 4095, marks: ['?'] };
  if (kind === 'sign') return { min: 1, max: 0, marks: [...roomSigns, '?', unusedSquare] };
  if (kind === 'lengths') return { min: 1, max: 9, marks: ['?'], lengths: true };
  if (isPiece(kind)) return { min: 1, max: 0, marks: [...pieceLetters(kind), unusedSquare], letters: 'white' };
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
    .some(([k, v]) => k !== 'numbers' && !(k === 'lines' && givenDividers(kind)) &&
      !(k === 'surfaces' && kind === 'chocolate') && v && Object.keys(v).length)) return null;
  const gray = new Set<string>();
  if (kind === 'chocolate') for (const [id, s] of Object.entries(layer.surfaces)) {
    if (s.id !== id || s.layer !== 'problem' || !board.cells.has(s.cellId) || gray.has(s.cellId) ||
        typeof s.color !== 'string' || s.color.toLowerCase() !== grayClueColor ||
        s.displayMode !== undefined && s.displayMode !== 'fill') return null;
    gray.add(s.cellId);
  }
  const spec = divisionDomain(kind);
  const unused = new Set<string>();
  const labels = new Map<string, number>();
  const arrows = new Map<string, number>();
  const compass = new Map<string, number[]>();
  const lengths = new Map<string, number[]>();
  const seen = new Set<string>();
  for (const [id, n] of Object.entries(layer.numbers)) {
    const { cellId, value } = n;
    if (id !== n.id || !board.cells.has(cellId) || seen.has(cellId) || n.layer !== 'problem' ||
        n.position !== 'center' || n.direction !== undefined || n.angle !== undefined ||
        n.clueShade !== undefined || n.sightOrder !== undefined || n.candidates || !inDomain(spec, value)) return null;
    seen.add(cellId);
    if (value === unusedSquare) unused.add(cellId);
    else if (isPiece(kind)) labels.set(cellId, pieceLetters(kind).indexOf(value));
    else if (kind === 'sign') labels.set(cellId, value === '?' ? -1 : roomSign(value));
    else if (kind === 'lengths') lengths.set(cellId, [...value].map(d => d === '?' ? -1 : Number(d)));
    else if (kind === 'compass') {
      const counts = compassCounts(value);
      if (!counts) return null;
      compass.set(cellId, counts);
    } else if (kind === 'letter') labels.set(cellId, divisionAlphabet.indexOf(value) + 1);
    else if (kind === 'elbow' && elbowArrows.includes(value)) arrows.set(cellId, elbowArrows.indexOf(value) + 1);
    else labels.set(cellId, value === '?' ? -1 : Number(value));
  }
  return { unused, gray, labels, arrows, compass, lengths };
}

/** A sample may encode a number and gray background in one field.
 * Keep the two independent when editing or saving the problem. */
export function chocolateClue(value: string | number) {
  if (value === 'gray') return { gray: true };
  const gray = typeof value === 'string' && value.startsWith('gray:');
  const number = gray ? String(value).slice(5) : String(value);
  if (!inDomain(divisionDomain('chocolate'), number)) throw Error('Invalid Double Choco clue');
  return { gray, number };
}

export function divisionMark(value: string | number, kind: DivisionClue) {
  if (value === 'unused') return unusedSquare;
  if (kind === 'sign' && typeof value === 'string') return value === 'question' || value === '?' ? '?' : sampleSign(value);
  if (value === 'circle' || value === 'question') return '?';
  if (typeof value === 'string') {
    if (value.startsWith('seq:')) {
      if (kind !== 'lengths') return value.slice(4);
      if (!/^seq:[1-9?](,[1-9?]){0,8}$/.test(value)) throw Error('Invalid list of lengths');
      return value.slice(4).replaceAll(',', '');
    }
    const d = ['up', 'down', 'left', 'right'].indexOf(value);
    if (d >= 0) return elbowArrows[d];
  }
  return String(value);
}

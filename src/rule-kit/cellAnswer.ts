import { encodeDigit } from './valueDigits';
import type { CellAlphabet } from './valueReadings.js';
import { tileValue } from '../constraints/helpers/answerTiles.js';
import { RoomDigitOverflow } from './rooms';
import { arrowValue, givenArrow } from '../constraints/helpers/relationMarks.js';
import { letterValue } from '../constraints/helpers/cellLetters';
import { readCellHint, type SymbolReading } from '../constraints/helpers/cellHints';
import { inDomain } from '../constraints/helpers/numberSpec';
import { circleValue, wallDigits, wallValue } from '../constraints/helpers/wallColors';
import { isBlackSurface, type Lattice } from '../constraints/helpers/lattice';
import type { PuzzleElements } from '../types';
import { starSymbols, type CellMarks } from './answerPlan';
import { fixedShade, type ProgramBoardPlan } from './boardPlan';
import type { ProgramProblem } from './nativeProgram';

function star({ pointType, symbolType }: PuzzleElements['symbols'][string]) {
  if (pointType !== 'cell') throw Error('Invalid answer symbol');
  if (symbolType === starSymbols.star) return 1;
  if (symbolType === starSymbols.cross) return 0;
  throw Error('Unexpected star mark');
}

function shade(surface: PuzzleElements['surfaces'][string]) {
  if (surface.displayMode === 'dot' || surface.color.toLowerCase() === '#cfcfcf') return 0;
  if (isBlackSurface(surface)) return 1;
  throw Error('Unknown shading');
}

function digit({ position, value }: PuzzleElements['numbers'][string], minimum: number) {
  const n = Number(value);
  if (position !== 'center' || !Number.isSafeInteger(n) || String(n) !== value || n < minimum)
    throw Error('Invalid answer digit');
  return n;
}

export function readCellAnswer(marks: CellMarks, answer: PuzzleElements, board: Lattice,
  clues: ProgramProblem['cells'], limits: number[] | undefined, blank: null | 0,
  { excludeUnused, whiteSites, relationPlan, walls, markers, maxDigit, alphabet, symbolReading }: {
    alphabet?: CellAlphabet; symbolReading?: SymbolReading; relationPlan?: ProgramBoardPlan;
    excludeUnused?: boolean; whiteSites?: readonly boolean[]; walls: boolean; markers?: readonly string[]; maxDigit?: number;
  }) {
  const values = new Map<string, number | null>();
  function set({ cellId, layer }: PuzzleElements[CellMarks][string], value: number | null) {
    if (layer !== 'answer' || !board.cells.has(cellId) || values.has(cellId)) throw Error('Invalid answer cell');
    values.set(cellId, value);
  }

  if (relationPlan?.answer === 'tiles') {
    for (const [id, entry] of Object.entries(answer.symbols)) {
      const n = tileValue(relationPlan.tile, entry);
      if (n === undefined || entry.id !== id) throw Error('Invalid tile answer');
      set(entry, n);
    }
    return { shade: board.rows.flat().map((id, slot) => {
      if (clues[slot] === null) return values.get(id) ?? blank;
      if (values.has(id)) throw Error('Tile overlaps a black cell');
      return 0;
    }) };
  }
  if (relationPlan?.answer === 'arrows') {
    for (const entry of Object.values(answer.symbols)) {
      const n = arrowValue(entry);
      if (entry.pointType !== 'cell' || n === undefined) throw Error('Invalid arrow answer');
      set(entry, n);
    }
    return { value: board.rows.flat().map((id, slot) => {
      const clue = clues[slot];
      if (clue !== null && values.has(id)) throw Error('Arrow overlaps a clue');
      return givenArrow(clue) ?? values.get(id) ?? blank;
    }) };
  }
  if (alphabet) {
    const { symbols, side, onClue } = alphabet;
    for (const entry of Object.values(answer.numbers)) {
      if (entry.position !== 'center') throw Error('Invalid character position');
      set(entry, entry.value === '?' ? null : entry.value === '0' ? 0 : letterValue(entry.value, symbols));
    }
    // A given is part of the problem. It supplies both fields without
    // requiring the player to enter the same letter over the clue.
    const pairs = board.rows.flat().map((id, slot) => {
      const mark = values.get(id);
      if (onClue && clues[slot] !== null) {
        if (mark === 0) throw Error('Shaded circle');
        return [0, mark === undefined ? blank : mark];
      }
      if (clues[slot] !== null || whiteSites?.[slot] || (alphabet.active && !alphabet.active.has(slot))) {
        if (mark !== undefined) throw Error('Answer overlaps a fixed cell');
        const given = readCellHint(clues[slot], symbolReading)?.item.t;
        return given ? [1, letterValue(given, symbols)] : [0, 0];
      }
      if (mark === undefined) return [blank, blank];
      return [Number((mark !== 0) === (side === 'black')), mark];
    });
    return { shade: pairs.map(pair => pair[0]), value: pairs.map(pair => pair[1]) };
  }

  if (walls) {
    if (marks === 'symbols' && markers) {
      for (const entry of Object.values(answer.symbols)) {
        const index = markers.indexOf(entry.symbolType);
        if (entry.pointType !== 'cell' || index < 0) throw Error('Invalid wall symbol');
        set(entry, index);
      }
    } else if (marks === 'symbols') {
      for (const entry of Object.values(answer.symbols)) set(entry, circleValue(entry));
    } else if (marks === 'surfaces') {
      for (const entry of Object.values(answer.surfaces)) set(entry, wallValue(entry));
    } else if (marks === 'numbers') {
      const range = { ...wallDigits, max: maxDigit ?? wallDigits.max };
      for (const entry of Object.values(answer.numbers)) {
        if (entry.position !== 'center' || !inDomain(range, entry.value)) throw Error('Invalid wall digit');
        set(entry, entry.value === '?' ? null : Number(entry.value));
      }
    } else throw Error('Expected wall marks');
    // A single mark has two fields in the solver protocol. Leave both
    // unresolved for unpainted cells during a progress check.
    const ordered = board.rows.flat().map((id, slot) => {
      const mark = values.get(id);
      if (mark !== undefined && (mark !== 0 || marks === 'numbers') && clues[slot] !== null)
        throw Error('Conflicting wall clue');
      return mark;
    });
    return {
      // Explicit white forbids a marker. A plain wall fixes shading
      // first and only commits to no marker when submitting the answer.
      value: ordered.map(n => n === undefined ? blank : !markers ? n : n === 1 ? blank : Number(n === 2)),
      shade: ordered.map(n => n === undefined ? blank : Number(n !== 0)),
    };
  }
  if (marks === 'numbers') {
    if (!limits) throw Error('Missing number bounds');
    const digits = relationPlan?.answer === 'number' ? relationPlan.digits : undefined;
    for (const entry of Object.values(answer.numbers)) set(entry, digit(entry, digits?.min ?? 1));
    const value = board.rows.flat().map((id, slot) => {
      const n = values.get(id);
      const clue = clues[slot];
      if (n !== undefined) {
        if (n === null || (clue !== null && clue !== 'question')) throw Error('Conflicting digit');
        if (n > limits[slot]) {
          if (symbolReading === 'wall-arrows') throw new RoomDigitOverflow(board, id, 'answer', n, limits[slot]);
          throw Error('Conflicting digit');
        }
      }
      if (clue === 'unused' && limits[slot] === 0) return 0;
      const placed = typeof clue === 'number' ? clue : n;
      if (placed != null) return encodeDigit(placed, digits);
      return blank === null ? null : digits?.blank ?? 0;
    });
    return { value };
  }
  if (marks === 'symbols') {
    for (const entry of Object.values(answer.symbols)) set(entry, star(entry));
  } else {
    for (const entry of Object.values(answer.surfaces)) set(entry, shade(entry));
  }
  return { shade: board.rows.flat().map((id, slot) => {
    const value = values.get(id);
    if (excludeUnused && clues[slot] === 'unused') {
      if (values.has(id)) throw Error('Answer outside the shape');
      return 0;
    }
    // Imported answers can bypass the editor's fixed-cell check.
    const given = fixedShade(clues[slot], relationPlan);
    if (relationPlan && given !== undefined && values.has(id)) throw Error('Answer overlaps a fixed clue');
    if (whiteSites?.[slot] && value === 1) throw Error('Black answer on a fixed white cell');
    return value ?? given ?? (whiteSites?.[slot] ? 0 : blank);
  }) };
}

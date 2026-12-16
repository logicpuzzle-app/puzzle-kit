import { isBlackSurface, type Lattice } from '../constraints/helpers/lattice';
import type { PuzzleElements } from '../types';
import { starSymbols, type CellMarks } from './answerPlan';
import { fixedShade } from './boardPlan';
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

function digit({ position, value }: PuzzleElements['numbers'][string]) {
  const n = Number(value);
  if (position !== 'center' || !Number.isSafeInteger(n) || String(n) !== value || n < 1)
    throw Error('Invalid answer digit');
  return n;
}

export function readCellAnswer(marks: CellMarks, answer: PuzzleElements, board: Lattice,
  clues: ProgramProblem['cells'], limits: number[] | undefined, blank: null | 0, whiteSites?: readonly boolean[]) {
  const values = new Map<string, number>();
  function set({ cellId, layer }: PuzzleElements[CellMarks][string], value: number) {
    if (layer !== 'answer' || !board.cells.has(cellId) || values.has(cellId)) throw Error('Invalid answer cell');
    values.set(cellId, value);
  }

  if (marks === 'numbers') {
    if (!limits) throw Error('Missing number bounds');
    for (const entry of Object.values(answer.numbers)) set(entry, digit(entry));
    const value = board.rows.flat().map((id, slot) => {
      const n = values.get(id);
      const clue = clues[slot];
      if (n !== undefined && (clue !== null || n > limits[slot])) throw Error('Conflicting digit');
      return typeof clue === 'number' ? clue : n ?? blank;
    });
    return { value };
  }
  if (marks === 'symbols') {
    for (const entry of Object.values(answer.symbols)) set(entry, star(entry));
  } else {
    for (const entry of Object.values(answer.surfaces)) set(entry, shade(entry));
  }
  return { shade: board.rows.flat().map((id, slot) =>
    values.get(id) ?? fixedShade(clues[slot]) ?? (whiteSites?.[slot] ? 0 : blank)) };
}

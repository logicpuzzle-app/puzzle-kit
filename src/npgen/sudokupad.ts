import { compressToBase64 } from 'lz-string';
import { inspectSudokuLayout } from '../algorithms/sudoku';
import type { NpgenEngineResult } from './types';

export const SUDOKUPAD_URL_PREFIX = 'https://sudokupad.app/fpuzzles';

export type SudokuPadExportDisabledReason =
  | 'size'
  | 'regions'
  | 'groups'
  | 'row-column-constraints';

export interface FpuzzlesCell {
  value?: number;
  given?: true;
  region?: number;
}

export interface FpuzzlesPuzzle {
  size: number;
  grid: FpuzzlesCell[][];
  'diagonal+'?: true;
  'diagonal-'?: true;
  title: string;
  author: string;
  solution?: number[];
}

function exportInfo(result: NpgenEngineResult) {
  const reasons: SudokuPadExportDisabledReason[] = [];
  const layout = inspectSudokuLayout(result.problem.length, result.blockLabels);
  if (result.problem.length > 16 * 16 || result.problem.length < 4) reasons.push('size');
  else if (!layout) reasons.push('regions');
  if (result.groupLabels.length > 0) reasons.push('groups');
  if (!result.vertical || !result.horizontal) {
    reasons.push('row-column-constraints');
  }
  return { layout, reasons };
}

export function getSudokuPadExportDisabledReasons(
  result: NpgenEngineResult,
): SudokuPadExportDisabledReason[] {
  return exportInfo(result).reasons;
}

export function getSudokuPadExportDisabledReason(
  result: NpgenEngineResult,
): SudokuPadExportDisabledReason | null {
  return getSudokuPadExportDisabledReasons(result)[0] ?? null;
}

export function canExportToSudokuPad(result: NpgenEngineResult): boolean {
  return getSudokuPadExportDisabledReasons(result).length === 0;
}

export function npgenResultToFpuzzles(
  result: NpgenEngineResult,
  includeSolution = false,
): FpuzzlesPuzzle {
  const { layout, reasons } = exportInfo(result);
  if (!layout || reasons.length > 0) {
    throw new Error(`NPGenerator result cannot be exported to SudokuPad: ${reasons.join(', ')}`);
  }

  const { size, regions, implicit } = layout;
  const grid = Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, col) => {
      const index = row * size + col;
      const value = result.problem[index];
      const cell: FpuzzlesCell =
        value > 0 ? { value, given: true } : {};
      if (!implicit) cell.region = regions[index];
      return cell;
    }),
  );

  return {
    size,
    grid,
    ...(result.diagonal
      ? { 'diagonal+': true as const, 'diagonal-': true as const }
      : {}),
    title: 'NPGenerator',
    author: 'NPGenerator 2007',
    ...(includeSolution ? { solution: [...result.solution] } : {}),
  };
}

export function createSudokuPadUrl(
  result: NpgenEngineResult,
  includeSolution = false,
): string {
  const json = JSON.stringify(npgenResultToFpuzzles(result, includeSolution));
  return `${SUDOKUPAD_URL_PREFIX}${encodeURIComponent(compressToBase64(json))}`;
}

import type { DataLayerType, GridConfig } from '../../types';

// A set declares the vocabulary. Re-evaluate a board-sized upper bound
// after resize instead of capturing the dimensions of its first example.
export interface NumberSpec {
  min: number;
  max?: number;
  marks: readonly string[];
}
export interface NumberDomain extends NumberSpec { max: number }

export function numberDomain(spec: NumberSpec, area: number): NumberDomain {
  return { ...spec, max: spec.max ?? area };
}

export function inDomain(domain: NumberDomain, value: string) {
  if (typeof value !== 'string') return false;
  if (domain.marks.includes(value)) return true;
  const n = Number(value);
  return Number.isSafeInteger(n) && String(n) === value && n >= domain.min && n <= domain.max;
}

export function nextDigit(domain: NumberDomain, previous: string | undefined | null, digit: string) {
  if (!/^[0-9]$/.test(digit)) return;
  if (previous && /^[1-9]\d*$/.test(previous) && inDomain(domain, previous + digit)) return previous + digit;
  return inDomain(domain, digit) ? digit : undefined;
}

type Board = {
  grid: GridConfig;
  currentSchemaId: string | null;
  workspaceNumbers?: Partial<Record<DataLayerType, NumberSpec>>;
};

export function inputDomain(board: Board, layer: DataLayerType | null) {
  if (!layer || board.currentSchemaId !== null) return;
  const spec = board.workspaceNumbers?.[layer];
  if (spec) return numberDomain(spec, board.grid.rows * board.grid.cols);
}

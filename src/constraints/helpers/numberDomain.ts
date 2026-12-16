import type { DataLayerType } from '../../types';
import type { LitsContext } from './litsBorders';
import { partitionRooms } from './rooms';

// A set declares the vocabulary. Re-evaluate a board-sized upper bound
// after resize instead of capturing the dimensions of its first example.
export interface NumberSpec {
  min: number;
  max?: number;
  limit?: 'roomSize' | 'longSide';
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

type Board = LitsContext & {
  currentSchemaId: string | null;
  workspaceNumbers?: Partial<Record<DataLayerType, NumberSpec>>;
};

export function inputDomain(board: Board, layer: DataLayerType | null, cellId?: string | null) {
  if (!layer || board.currentSchemaId !== null) return;
  const spec = board.workspaceNumbers?.[layer];
  if (!spec) return;
  const { rows, cols } = board.grid;
  if (layer === 'answer' && cellId != null && Object.values(board.puzzle.problem.numbers)
    .some(n => n.position === 'center' && n.cellId === cellId)) return { ...spec, marks: [], max: 0 };
  if (spec.limit === 'roomSize') {
    // A boundary edit, an import or undo may change membership without
    // changing the selected cell. Resolve it afresh for every input.
    const part = cellId == null ? null : partitionRooms(board);
    const room = cellId == null ? undefined : part?.roomOf.get(cellId);
    return { ...spec, max: room === undefined ? 0 : part!.rooms.get(room)?.length ?? 0 };
  }
  return numberDomain(spec, spec.limit === 'longSide' ? Math.max(rows, cols) : rows * cols);
}

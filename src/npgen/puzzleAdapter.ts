import type {
  LineElement,
  NumberElement,
  PuzzleState,
  RoomMap,
} from '../types';
import type { NpgenEngineResult } from './types';

import type { ResolveContext } from '../utils/pointResolver';
import { rectangularBoard } from '../constraints/helpers/rectangularBoard';
import { getLitsBorders, litsBorderKey } from '../constraints/helpers/litsBorders';
import { createEmptyState } from '../store/slices/elements/state';

// The public two-argument API creates a standalone legacy Grid. When working
// inside Kit, the caller always passes the board being read or populated.
function standalone(size: number): ResolveContext {
  return { useTopology: false, topology: null, grid: {
    rows: size, cols: size, cellSize: 40, outerPadding: 20, gridType: 'square',
    marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0,
    showGrid: true, gridStyle: 'normal', frameStyle: 'normal', frameColor: '#000',
    gridColor: '#000', backgroundColor: '#fff',
  } };
}
function boardSlots(size: number, scope: ResolveContext) {
  const { grid, topology, useTopology } = scope;
  const context = { grid, topology, referenceMode: useTopology ? 'topology' as const : 'grid' as const };
  const board = rectangularBoard(context);
  if (!board || grid.rows !== size || grid.cols !== size || board.cells.size !== size * size)
    throw Error('NPGenerator requires a complete square board');
  const keys: string[] = [];
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
    const cell = board.at(r + (useTopology ? grid.marginTop ?? 0 : 0), c + (useTopology ? grid.marginLeft ?? 0 : 0));
    if (!cell) throw Error('Unresolved cell');
    keys.push(cell.id);
  }
  return { keys, board, context };
}

function numberElement(id: string, cellId: string, value: number, layer: 'problem' | 'answer'): NumberElement {
  return { id, cellId, value: String(value), size: 'medium', position: 'center', color: '#000000', layer };
}

function blockBoundaries(size: number, labels: number[], includeLines: boolean,
  { keys, board, context }: ReturnType<typeof boardSlots>): { roomMap: RoomMap; lines: Record<string, LineElement> } {
  const roomMap = Object.fromEntries(keys.map((id, i) => [id, labels[i] ?? 0]));
  const lines: Record<string, LineElement> = {};
  if (!includeLines) return { roomMap, lines };
  const edges = getLitsBorders({ ...context, puzzle: createEmptyState() }, board);
  if (!edges) throw Error('Invalid boundaries');
  const addBoundary = (a: number, b: number) => {
    if (labels[a] === labels[b]) return;
    const edge = edges.between.get(litsBorderKey(keys[a], keys[b]));
    if (!edge) throw Error('Unresolved block boundary');
    const id = 'npgen-border-' + a + '-' + b;
    lines[id] = { id, edgeId: edge.id, from: edge.from, to: edge.to, fromType: 'vertex', toType: 'vertex',
      lineTarget: 'edge', style: 'solid', thickness: 'thick', color: '#000000', layer: 'problem' };
  };
  for (let i = 0; i < keys.length; i++) {
    if (i % size + 1 < size) addBoundary(i, i+1);
    if (i + size < keys.length) addBoundary(i, i+size);
  }
  return { roomMap, lines };
}

export function detectRectangularBlocks(
  result: NpgenEngineResult,
): { width: number; height: number } | null {
  const size = Math.sqrt(result.problem.length);
  if (
    !Number.isInteger(size) ||
    result.blockLabels.length !== result.problem.length
  ) {
    return null;
  }

  const bounds = new Map<
    number,
    {
      minRow: number;
      maxRow: number;
      minCol: number;
      maxCol: number;
      count: number;
    }
  >();
  result.blockLabels.forEach((label, index) => {
    const row = Math.floor(index / size);
    const col = index % size;
    const current = bounds.get(label);
    if (current) {
      current.minRow = Math.min(current.minRow, row);
      current.maxRow = Math.max(current.maxRow, row);
      current.minCol = Math.min(current.minCol, col);
      current.maxCol = Math.max(current.maxCol, col);
      current.count++;
    } else {
      bounds.set(label, {
        minRow: row,
        maxRow: row,
        minCol: col,
        maxCol: col,
        count: 1,
      });
    }
  });

  if (bounds.size !== size) return null;

  let blockWidth: number | null = null;
  let blockHeight: number | null = null;
  for (const [label, block] of bounds) {
    const width = block.maxCol - block.minCol + 1;
    const height = block.maxRow - block.minRow + 1;
    if (
      block.count !== size ||
      width * height !== block.count ||
      (blockWidth !== null && width !== blockWidth) ||
      (blockHeight !== null && height !== blockHeight)
    ) {
      return null;
    }
    blockWidth ??= width;
    blockHeight ??= height;

    for (let row = block.minRow; row <= block.maxRow; row++) {
      for (let col = block.minCol; col <= block.maxCol; col++) {
        if (result.blockLabels[row * size + col] !== label) return null;
      }
    }
  }

  if (
    blockWidth === null ||
    blockHeight === null ||
    size % blockWidth !== 0 ||
    size % blockHeight !== 0
  ) {
    return null;
  }

  for (const block of bounds.values()) {
    if (
      block.minCol % blockWidth !== 0 ||
      block.minRow % blockHeight !== 0
    ) {
      return null;
    }
  }

  return { width: blockWidth, height: blockHeight };
}

export function isStandardNineByNine(result: NpgenEngineResult): boolean {
  if (
    result.problem.length !== 81 ||
    !result.vertical ||
    !result.horizontal ||
    result.diagonal ||
    result.groupLabels.length > 0
  ) {
    return false;
  }
  return result.blockLabels.every((label, index) => {
    const row = Math.floor(index / 9);
    const col = index % 9;
    return label === Math.floor(row / 3) * 3 + Math.floor(col / 3) + 1;
  });
}

export function npgenResultToPuzzleState(
  result: NpgenEngineResult,
  includeSolution = false,
  scope?: ResolveContext,
): PuzzleState {
  const size = Math.sqrt(result.problem.length);
  if (!Number.isInteger(size)) {
    throw new Error('NPGenerator result is not a square grid');
  }
  const slots = boardSlots(size, scope ?? standalone(size));
  const problemNumbers: Record<string, NumberElement> = {};
  const answerNumbers: Record<string, NumberElement> = {};
  result.problem.forEach((value, cell) => {
    if (value > 0) {
      const id = `npgen-p-${cell}`;
      problemNumbers[id] = numberElement(id, slots.keys[cell], value, 'problem');
    } else if (includeSolution && result.solution[cell] > 0) {
      const id = `npgen-a-${cell}`;
      answerNumbers[id] = numberElement(
        id,
        slots.keys[cell],
        result.solution[cell],
        'answer',
      );
    }
  });
  const rectangularBlocks = detectRectangularBlocks(result);
  const { roomMap, lines } = blockBoundaries(
    size,
    result.blockLabels,
    rectangularBlocks === null,
    slots,
  );
  const emptyElements = {
    surfaces: {},
    lines: {},
    edges: {},
    walls: {},
    numbers: {},
    symbols: {},
    cages: {},
    specials: {},
    boxLines: {},
  };
  return {
    problem: {
      ...emptyElements,
      lines,
      numbers: problemNumbers,
      roomMap,
    },
    answer: {
      ...emptyElements,
      numbers: answerNumbers,
    },
  };
}

export function puzzleNumbersToGrid(puzzle: PuzzleState, size: number, scope: ResolveContext = standalone(size)): number[] {
  const { keys } = boardSlots(size, scope);
  const indexes = new Map(keys.map((key, index) => [key, index]));
  const values = Array<number>(size * size).fill(0);
  for (const number of Object.values(puzzle.problem.numbers)) {
    if (number.position !== 'center') continue;
    const index = indexes.get(number.cellId);
    if (index === undefined || values[index]) throw Error('Unresolved or duplicate number');
    const value = Number(number.value);
    if (!Number.isInteger(value) || value < 1 || value > size) throw Error('Invalid number');
    values[index] = value;
  }
  return values;
}

export function formatNpgenGrid(values: number[], size: number, pattern = false): string {
  const rows: string[] = [];
  for (let row = 0; row < size; row++) {
    rows.push(
      values
        .slice(row * size, (row + 1) * size)
        .map((value) => (pattern ? (value ? 'X' : '-') : value || '-'))
        .join(' '),
    );
  }
  return rows.join('\n');
}

export function parseNpgenGrid(
  text: string,
  size: number,
  pattern = false,
): number[] {
  const tokens = text
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean);
  if (tokens.length !== size * size) {
    throw new Error(`Expected ${size * size} cells, received ${tokens.length}`);
  }
  return tokens.map((token) => {
    if (token === '-' || token === '0' || token === '.') return 0;
    if (pattern && token.toUpperCase() === 'X') return 1;
    const value = Number(token);
    if (!Number.isInteger(value) || value < 1 || value > size) {
      throw new Error(pattern ? 'Pattern cells must be X or -' : `Values must be 1-${size} or -`);
    }
    return pattern ? 1 : value;
  });
}

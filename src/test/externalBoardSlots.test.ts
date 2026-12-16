import { solverCell, solverEdge, solverSlots } from '../solver/gridSlots';
import { gridVertexAt } from '../utils/gridReferences';
import { expect, it, vi } from 'vitest';
import * as gridUtils from '../utils/gridUtils';
import type { GridConfig, PuzzleState } from '../types';
import { createEmptyElements } from '../store/slices/elements/state';
import { gridCellAt, gridEdgeAt } from '../utils/gridReferences';
import { generatePuzzlinkUrl } from '../utils/puzzlinkExporter';
import { exportToPenpaFormat, parsePenpaUrl } from '../utils/penpaCompat';
import { getEdgeIndexById } from '../utils/gridUtils';
import { createPuzzleStore } from '../store/puzzleStore';
import { workerBoard } from '../solver/workerBoard';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';

const grid: GridConfig = { ...createPuzzleStore().useStore.getState().grid,
  gridType: 'square', rows: 2, cols: 3, marginTop: 2, marginLeft: 1, marginRight: 0, marginBottom: 0 };
const state = (): PuzzleState => ({ problem: createEmptyElements(), answer: createEmptyElements() });
const wall = (g: GridConfig) => ({ id: 'w', lineTarget: 'wall' as const,
  edgeId: gridEdgeAt(g, 'v', g.marginTop, g.marginLeft + 1), style: 'solid' as const,
  color: '#000000', layer: 'problem' as const, thickness: 'thick' as const });

it('uses playable coordinates for walls with margins on Penpa and puzz.link round trips', () => {
  const doc = state();
  doc.problem.lines.w = wall(grid);
  const plain = { ...grid, marginTop: 0, marginLeft: 0 };
  const other = state();
  other.problem.lines.w = wall(plain);
  expect(generatePuzzlinkUrl('lits', grid, doc.problem)).toBe(generatePuzzlinkUrl('lits', plain, other.problem));
  expect(generatePuzzlinkUrl('lits', grid, doc.problem)).not.toBe(generatePuzzlinkUrl('lits', plain, state().problem));
  const encoded = exportToPenpaFormat(grid, doc)!;
  const loaded = parsePenpaUrl('https://example.com/?p=' + encoded)!;
  const [restored] = Object.values(loaded.state.problem.lines);
  expect(restored.lineTarget).toBe('wall');
  expect(getEdgeIndexById(restored.edgeId!, loaded.grid)).toEqual({ type: 'v', row: 0, col: 1 });
});

it('exports moved clues at the location owned by the current graph and refuses missing keys', () => {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  const source = store.getState();
  const problem = source.puzzle.problem;
  const moved = { ...problem, numbers: { n0: { ...problem.numbers.n0, cellId: 'cell-0-0' } } };
  const view = workerBoard({ ...source, puzzle: { ...source.puzzle, problem: moved } });
  const expected = { ...problem, numbers: { n0: { ...problem.numbers.n0, cellId: gridCellAt(view.grid, 0, 1)! } } };
  expect(generatePuzzlinkUrl('slither', view.grid, view.problem)).toBe(generatePuzzlinkUrl('slither', view.grid, expected));
  expect(() => generatePuzzlinkUrl('slither', view.grid, problem)).toThrow();
});

it('round-trips solver cells and edges without accepting margins as solution slots', () => {
  const slots = solverSlots(grid);
  expect(solverCell(slots.cell(1, 2), grid)).toEqual({ row: 1, col: 2 });
  expect(slots.vertex(0, 0)).toBe(gridVertexAt(grid, grid.marginTop, grid.marginLeft));
  for (const type of ['h', 'v'] as const) {
    expect(solverEdge(slots.edge(type, 0, 0), grid)).toEqual({ type, row: 0, col: 0 });
    expect(() => slots.edge(type, grid.rows, grid.cols)).toThrow();
  }
  expect(() => slots.cell(-1, 0)).toThrow();
  expect(() => solverCell(gridCellAt(grid, -1, 0)!, grid)).toThrow();
  expect(() => slots.vertex(0.5, 2)).toThrow();
});

it('resolves the requested solver cell by its current unique position and entity kind', () => {
  const at = { row: 0, col: 1 };
  const other = { row: 1, col: 2 };
  const shared = gridVertexAt(grid, grid.marginTop, grid.marginLeft)!;
  const positions = vi.spyOn(gridUtils, 'getCellIndexMap');
  try {
    positions.mockReturnValue(new Map([['opaque', at]]));
    expect(solverSlots(grid).cell(0, 1)).toBe('opaque');
    positions.mockReturnValue(new Map([['opaque', other], [shared, at]]));
    const moved = solverSlots(grid);
    expect(moved.cell(0, 1)).toBe(shared);
    expect(moved.vertex(0, 0)).toBe(shared);
    expect(moved.cell(1, 2)).toBe('opaque');
    positions.mockReturnValue(new Map([[shared, other]]));
    expect(() => solverSlots(grid).cell(0, 1)).toThrow();
    positions.mockReturnValue(new Map([['left', at], ['right', at]]));
    expect(() => solverSlots(grid).cell(0, 1)).toThrow();
  } finally {
    positions.mockRestore();
  }
});

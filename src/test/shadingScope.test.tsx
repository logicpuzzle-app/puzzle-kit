import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { useSurfaceToolHandler } from '../hooks/tool-handlers/useSurfaceToolHandler';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';

function setup() {
  const file = structuredClone(fixture);
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify({ ...file, state: { ...file.state, answer: {} } }))).toBe(true);
  store.getState().setActiveLayer('answer');
  store.getState().setToolSettings({ inputConstraint: 'noAdjacent', color: '#000000' });
  const { result } = renderHook(useSurfaceToolHandler, {
    wrapper: ({ children }) => <PuzzleStoreProvider store={store}>{children}</PuzzleStoreProvider>,
  });
  return { store, result, cell: store.getState().topology!.cells.get('a|b')! };
}

const style = { layer: 'answer', color: '#000000', style: 'solid', thickness: 'normal' } as const;
it.each(['handleSurfaceTool','handleSurfaceCycleTool'] as const)('%s restricts actual cell lines only', method => {
  const { store, result, cell } = setup();
  act(() => {
    store.getState().addLine({ ...style, lineTarget: 'edge', from: cell.id, to: 'c', fromType: 'vertex', toType: 'vertex' });
  });
  expect(Object.keys(store.getState().puzzle.answer.lines)).toHaveLength(1);
  act(() => result.current[method](cell.center, false));
  expect(Object.values(store.getState().puzzle.answer.surfaces).map(s => s.cellId)).toEqual([cell.id]);
  act(() => {
    store.getState().undo();
    result.current.resetSurfaceFillModes();
    store.getState().addLine({ ...style, lineTarget: 'cell', from: cell.id, to: 'cell-0-0', fromType: 'cell', toType: 'cell' });
  });
  expect(Object.keys(store.getState().puzzle.answer.lines)).toHaveLength(2);
  act(() => result.current[method](cell.center, false));
  expect(Object.keys(store.getState().puzzle.answer.surfaces)).toHaveLength(0);
});

it.each([false, true])('uses neighbors of the current board for one stroke in topology mode %s', useTopology => {
  const { store, result, cell } = setup();
  const topology = store.getState().topology!;
  const right = topology.cells.get('cell-0-0')!;
  const diagonal = [...topology.cells.values()].find(c => c.id !== cell.id && !cell.adjacentCells.includes(c.id))!;
  if (!useTopology) act(() => { expect(store.getState().setUseTopology(false).ok).toBe(true); });
  act(() => result.current.handleSurfaceTool(cell.center, false));
  act(() => result.current.handleSurfaceTool(right.center, false));
  act(() => result.current.handleSurfaceTool(diagonal.center, false));
  expect(Object.values(store.getState().puzzle.answer.surfaces)).toHaveLength(2);
  act(() => result.current.resetSurfaceFillModes());
  act(() => result.current.handleSurfaceTool(right.center, false));
  expect(Object.values(store.getState().puzzle.answer.surfaces)).toHaveLength(3);
});

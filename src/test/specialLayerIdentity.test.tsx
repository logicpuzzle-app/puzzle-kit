import { CageLayer } from '../components/canvas/CageLayer';
import { generateSquareGridPoints } from '../types/point';
import { gridCellAt } from '../utils/gridReferences';
import { afterEach, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { SpecialLayer } from '../components/canvas/SpecialLayer';

afterEach(cleanup);
function display(cells: string[], points: string[]) {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  const { puzzle } = store.getState();
  const common = { layer: 'problem' as const, color: '#000' };
  const cages = { area: { ...common, id: 'area', style: 'dashed' as const, label: 'A', cells } };
  const specials = { path: { ...common, id: 'path', type: 'thermo' as const, points } };
  store.setState({ puzzle: { ...puzzle, problem: { ...puzzle.problem, specials, cages } }, showProblemLayer: true });
  return render(<PuzzleStoreProvider store={store}><svg><SpecialLayer layer="problem" /></svg></PuzzleStoreProvider>).container;
}

it('draws the cage of two cells with arbitrary keys and skips their shared boundary', () => {
  const view = display(['a|b', 'A'], ['a|b', 'A']);
  expect(view.querySelectorAll('line')).toHaveLength(6);
  expect(view.querySelector('text')?.textContent).toBe('A');
  expect(view.querySelector('path')?.getAttribute('d')).toBe('M 52 52 L 52 116');
});

it('never draws a partial cage or reconnects points across a missing target', () => {
  const view = display(['cell-0-0', 'cell-1-1'], ['A', 'cell-1-1', 'a|b']);
  expect(view.querySelectorAll('line, path, text, circle')).toHaveLength(0);
});

it('only accepts unique board-to-Penpa correspondences, even for numeric-looking keys', () => {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  expect(store.getState().setUseTopology(false).ok).toBe(true);
  const { puzzle, grid } = store.getState();
  const first = gridCellAt(grid, 0, 0)!;
  const show = (cells: string[], duplicate = false) => {
    const pts = generateSquareGridPoints(grid.cols, grid.rows, grid.cellSize);
    if (duplicate) pts.centerList.push(pts.centerList[0]);
    const area = { id: 'area', style: 'dashed' as const, layer: 'problem' as const, color: '#000', cells };
    store.setState({ puzzle: { ...puzzle, problem: { ...puzzle.problem, cages: { area } } } });
    const view = render(<PuzzleStoreProvider store={store}><svg><CageLayer gridPoints={pts} /></svg></PuzzleStoreProvider>);
    const path = view.container.querySelector('path')?.getAttribute('d');
    view.unmount();
    return path;
  };
  expect(show([first])).toBeTruthy();
  expect(show([first], true)).toBeUndefined();
  expect(show([first, String(generateSquareGridPoints(grid.cols, grid.rows, grid.cellSize).centerList[1])])).toBeUndefined();
});

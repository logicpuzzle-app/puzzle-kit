import { afterEach, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { SolutionAreaMaskLayer, SolutionAreaBorderLayer } from '../components/canvas/SolutionAreaLayer';
import { MulticolorSurfaceLayer } from '../components/canvas/MulticolorSurfaceLayer';
import { FreeLineList } from '../components/panels/properties/FreeLineList';
import '../i18n';

afterEach(cleanup);
function load() {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  return store;
}
it('masks all non-solution cells using the real contour, including IDs with no Grid spelling', () => {
  const store = load();
  const { puzzle } = store.getState();
  store.setState({ puzzle: { ...puzzle, solutionArea: { enabled: true, cells: ['cell-0-0'] } } });
  const view = render(<PuzzleStoreProvider store={store}><svg><SolutionAreaMaskLayer /><SolutionAreaBorderLayer /></svg></PuzzleStoreProvider>);
  expect(view.container.querySelectorAll('polygon')).toHaveLength(3);
  expect(view.container.querySelector('polygon')).toHaveAttribute('points', '20,20 84,20 84,84 20,84');
  expect(view.container.querySelectorAll('line')).toHaveLength(4);
});

it('uses margin-aware Grid positions for area and color masks', () => {
  const store = createPuzzleStore().useStore;
  const s = store.getState();
  const grid = { ...s.grid, gridType: 'square' as const, marginTop: 1, marginLeft: 2, rows: 1, cols: 2, cellSize: 40, outerPadding: 10 };
  store.setState({ useTopology: false, grid, showProblemLayer: true, puzzle: { ...s.puzzle,
    solutionArea: { enabled: true, cells: ['cell-0-1'] },
    multicolorSurfaces: { p: { id: 'p', cellId: 'cell-0-0', colors: [3], pattern: 'cross', layer: 'problem' } },
  } });
  const view = render(<PuzzleStoreProvider store={store}><svg>
    <SolutionAreaMaskLayer /><MulticolorSurfaceLayer layer="problem" />
  </svg></PuzzleStoreProvider>);
  const rects = view.container.querySelectorAll('rect');
  expect(rects.length).toBe(2);
  for (const rect of rects) {
    expect(rect).toHaveAttribute('x', '90');
    expect(rect).toHaveAttribute('y', '50');
  }
});

it('lists the line by its two vertex positions even when the first key also names a cell', () => {
  const store = load();
  const { puzzle } = store.getState();
  const line = Object.values(puzzle.answer.lines)[0];
  store.setState({ activeLayer: 'answer', puzzle: { ...puzzle, answer: { ...puzzle.answer, lines: { [line.id]: line } } } });
  const view = render(<PuzzleStoreProvider store={store}><FreeLineList /></PuzzleStoreProvider>);
  expect(view.container.textContent).toContain('+(1,1)');
  expect(view.container.textContent).toContain('+(1,2)');
});

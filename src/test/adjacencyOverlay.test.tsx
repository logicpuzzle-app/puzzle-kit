import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { AdjacencyOverlay } from '../components/canvas/AdjacencyOverlay';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';

afterEach(cleanup);

it('renders every neighboring pair once when two rows share the same dashed spelling', () => {
  const store = createPuzzleStore().useStore;
  const file = JSON.stringify(fixture).replaceAll('"a|b"', '"d-e"').replaceAll('"cell-0-0"', '"f"')
    .replaceAll('"A"', '"d"').replaceAll('"a"', '"e-f"');
  expect(store.getState().importPuzzle(file)).toBe(true);
  store.setState({ showAdjacency: true });
  const view = render(<PuzzleStoreProvider store={store}><svg><AdjacencyOverlay /></svg></PuzzleStoreProvider>);
  const lines = [...view.container.querySelectorAll('line')];
  expect(lines).toHaveLength(4);
  const endpoints = lines.map(line => ['1', '2'].map(n =>
    [Number(line.getAttribute('x' + n)), Number(line.getAttribute('y' + n))]));
  for (const pair of [[[52, 52], [116, 52]], [[52, 116], [116, 116]],
    [[52, 52], [52, 116]], [[116, 52], [116, 116]]]) {
    expect(endpoints).toContainEqual(expect.arrayContaining(pair));
  }
});

import { act, cleanup, render } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, expect, it } from 'vitest';
import EditApp from '../EditApp';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { resolveCellSelection } from '../utils/cellSelection';

afterEach(cleanup);

it('keeps the number cursor restored by the editor when replaying effects from the player', () => {
  const store = createPuzzleStore().useStore;
  store.getState().setSavedNormalToolSettings('problem', 'number-normal', 'number');
  store.getState().setPlayerMode(true);
  store.getState().setTool('symbol-cross', 'symbol');
  const first = resolveCellSelection(store.getState(), { row: 0, col: 0 });
  expect(first).not.toBeNull();

  render(<StrictMode><PuzzleStoreProvider store={store}>
    <EditApp temporary />
  </PuzzleStoreProvider></StrictMode>);

  expect(store.getState().activeLayer).toBe('problem');
  expect(store.getState().toolSettings.currentTool).toBe('number-normal');
  expect(store.getState().numberSelection).toEqual(first);

  act(() => store.getState().setTool('symbol-cross', 'symbol'));
  expect(store.getState().numberSelection).toBeNull();
});

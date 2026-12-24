import { StrictMode, useEffect } from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { autoSave, generateShareUrl } from '../utils/serialization';
import { useInitialPuzzleLoad } from '../hooks/useInitialPuzzleLoad';
import { useStoragePersistence } from '../hooks/useStoragePersistence';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { loadUIPreferences, saveUIPreferences } from '../utils/storage';
import { encodeStorageJson } from '../utils/storageJson';

const prefKey = 'puzzlekit_ui_preferences';
const modes = { showProblemLayer: false, showAnswerLayer: false };
afterEach(() => { cleanup(); localStorage.clear(); window.history.replaceState({}, '', '/'); });

function preferences(player = false, document?: string, allow = true) {
  const store = createPuzzleStore().useStore;
  store.getState().setPlayerMode(player);
  const before = store.getState().puzzle;
  function Child() {
    useEffect(() => {
      if (document) store.getState().importPuzzle(document);
    }, []);
    return null;
  }
  function Root() {
    useStoragePersistence({ layerVisibility: allow });
    return <Child />;
  }
  const view = render(<StrictMode><PuzzleStoreProvider store={store}><Root /></PuzzleStoreProvider></StrictMode>);
  return { store, view, before };
}

it('restores both saved flags once and keeps unrelated preferences, history and puzzle data intact', () => {
  saveUIPreferences({ ...modes, panelWidths: { right: 245 }, theme: 'dark', language: 'en' });
  const stored = localStorage.getItem(prefKey);
  const { store, before, view } = preferences();
  expect(store.getState()).toMatchObject(modes);
  expect(store.getState().puzzle).toEqual(before);
  expect(store.getState().canUndo()).toBe(false);
  expect(localStorage.getItem(prefKey)).toBe(stored);
  act(() => store.getState().toggleProblemLayer());
  expect(loadUIPreferences()).toMatchObject({ showProblemLayer: true, showAnswerLayer: false,
    panelWidths: { right: 245 }, theme: 'dark', language: 'en' });
  view.unmount();
  act(() => store.getState().toggleAnswerLayer());
  expect(preferences().store.getState()).toMatchObject({ showProblemLayer: true, showAnswerLayer: false });
});

it.each([undefined, null, 'false', 0])('only restores explicit booleans alongside %s', invalid => {
  localStorage.setItem(prefKey, encodeStorageJson({ version: 1, timestamp: 1,
    data: { showProblemLayer: invalid, showAnswerLayer: false } }));
  const { store } = preferences();
  expect(store.getState()).toMatchObject({ showProblemLayer: true, showAnswerLayer: false });
});

it('does not create a visibility entry until a user changes it', () => {
  const { store } = preferences();
  expect(localStorage.getItem(prefKey)).toBeNull();
  act(() => store.getState().toggleAnswerLayer());
  expect(loadUIPreferences()).toMatchObject({ showProblemLayer: true, showAnswerLayer: false });
});

it.each([[true, true], [false, false]])('keeps player and paint independent of editor settings (%s, %s)', (player, allow) => {
  saveUIPreferences(modes);
  const { store } = preferences(player, undefined, allow);
  expect(store.getState()).toMatchObject({ showProblemLayer: true, showAnswerLayer: true });
  act(() => store.getState().toggleAnswerLayer());
  expect(loadUIPreferences()).toMatchObject(modes);
});

it('preserves a child-loaded document without writing its initial display over the saved preferences', () => {
  saveUIPreferences(modes);
  const source = createPuzzleStore().useStore;
  source.getState().setGrid({ rows: 5, cols: 3 });
  const { store } = preferences(false, source.getState().exportPuzzle());
  expect(store.getState().grid).toMatchObject({ rows: 5, cols: 3 });
  expect(store.getState()).toMatchObject({ showProblemLayer: true, showAnswerLayer: true });
  expect(loadUIPreferences()).toMatchObject(modes);
});


it.each(['autosave', 'shared', 'player'])('keeps the correct visibility when a child restores %s', source => {
  const original = createPuzzleStore().useStore;
  original.getState().setGrid({ rows: 5, cols: 6 });
  const { grid, puzzle } = original.getState();
  autoSave(grid, puzzle);
  saveUIPreferences(modes);
  if (source === 'shared') window.history.replaceState({}, '', generateShareUrl(grid, puzzle));
  const store = createPuzzleStore().useStore;
  const layerVisibility = source !== 'player';
  function Child() {
    useInitialPuzzleLoad(store, layerVisibility);
    return null;
  }
  function Root() {
    useStoragePersistence({ layerVisibility });
    return <Child />;
  }
  render(<StrictMode><PuzzleStoreProvider store={store}><Root /></PuzzleStoreProvider></StrictMode>);
  expect(store.getState().grid).toMatchObject({ rows: 5, cols: 6 });
  expect(store.getState()).toMatchObject(source === 'autosave' ? modes : {
    showProblemLayer: true, showAnswerLayer: true,
  });
  expect(loadUIPreferences()).toMatchObject(modes);
});

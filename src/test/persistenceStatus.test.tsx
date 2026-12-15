import { StrictMode, type ReactNode } from 'react';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useStoragePersistence } from '../hooks/useStoragePersistence';
import { PersistenceManager, usePersistence, type PersistedState } from '../store/persistence';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { useStoreIntegration } from '../store/useStoreIntegration';
import { loadCanvasState, saveCanvasState } from '../utils/storage';
import * as compression from '../utils/compression';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
});

function sample(): PersistedState {
  const { grid, puzzle } = createPuzzleStore().useStore.getState();
  return { version: '1.0.0', grid, puzzle };
}

it('starts with no autosave and observes actual writes, slot changes and clears', async () => {
  const { useStore, persistenceManager } = createPuzzleStore();
  const view = renderHook(() => useStoreIntegration(), {
    wrapper: ({ children }: { children: ReactNode }) =>
      <PuzzleStoreProvider store={useStore}>{children}</PuzzleStoreProvider>,
  });
  expect(view.result.current.hasAutoSave).toBe(false);
  await act(async () => { expect(await view.result.current.saveToSlot('one', 'First')).toBe(true); });
  expect(view.result.current.savedSlots.map(slot => slot.id)).toEqual(['one']);
  act(() => { persistenceManager.deleteSlot('one'); });
  expect(view.result.current.savedSlots).toEqual([]);
  persistenceManager.setAutoSaveDelay(500);
  await act(async () => {
    persistenceManager.autoSave(sample());
    await expect.poll(async () => await persistenceManager.loadAutoSave()).not.toBeNull();
  });
  expect(view.result.current.hasAutoSave).toBe(true);
  act(() => { persistenceManager.clearAutoSave(); });
  expect(view.result.current.hasAutoSave).toBe(false);
});

it('discards pending autosave reads after a manager change or clear', async () => {
  const a = new PersistenceManager(), b = new PersistenceManager();
  let finishA!: (value: PersistedState) => void;
  let finishB!: (value: PersistedState) => void;
  vi.spyOn(a, 'loadAutoSave').mockReturnValue(new Promise(resolve => { finishA = resolve; }));
  vi.spyOn(b, 'loadAutoSave').mockReturnValue(new Promise(resolve => { finishB = resolve; }));
  const view = renderHook(manager => usePersistence(manager), { initialProps: a });
  view.rerender(b);
  await act(async () => { finishA(sample()); });
  expect(view.result.current.hasAutoSave).toBe(false);
  act(() => { view.result.current.clearAutoSave(); });
  await act(async () => { finishB(sample()); });
  expect(view.result.current.hasAutoSave).toBe(false);
});

it('does not resurrect a cleared autosave during debounce or compression', async () => {
  vi.useFakeTimers();
  const manager = new PersistenceManager();
  manager.autoSave(sample());
  manager.clearAutoSave();
  await vi.runAllTimersAsync();
  expect(await manager.loadAutoSave()).toBeNull();

  let finish!: (value: string) => void;
  vi.spyOn(compression, 'compress').mockReturnValue(new Promise(resolve => { finish = resolve; }));
  manager.autoSave(sample());
  vi.advanceTimersByTime(2000);
  expect(compression.compress).toHaveBeenCalledOnce();
  manager.clearAll();
  finish('json:' + JSON.stringify(sample()));
  await vi.runAllTimersAsync();
  expect(await manager.loadAutoSave()).toBeNull();
  expect(localStorage.getItem('puzzlekit_autosave')).toBeNull();
});

it('hydrates once, saves zoom independently from pan, and cancels pending saves on unmount', () => {
  vi.useFakeTimers();
  saveCanvasState({ zoom: 1.5 });
  const store = createPuzzleStore().useStore;
  const view = renderHook(useStoragePersistence, {
    wrapper: ({ children }: { children: ReactNode }) =>
      <StrictMode><PuzzleStoreProvider store={store}>{children}</PuzzleStoreProvider></StrictMode>,
  });
  expect(view.result.current).toEqual({ isInitialized: true, isLocalStorageAvailable: true });
  expect(store.getState().canvas.zoom).toBe(1.5);
  act(() => { store.getState().setCanvasState({ zoom: 2 }); });
  vi.advanceTimersByTime(400);
  act(() => { store.getState().setCanvasState({ panX: 200 }); });
  vi.advanceTimersByTime(100);
  expect(loadCanvasState()).toEqual({ zoom: 2 });
  act(() => { store.getState().setCanvasState({ zoom: 3 }); });
  view.unmount();
  store.getState().setCanvasState({ zoom: 4 });
  vi.runAllTimers();
  expect(loadCanvasState()).toEqual({ zoom: 2 });
});

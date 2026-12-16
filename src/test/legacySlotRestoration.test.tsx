import type { ReactNode } from 'react';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { legacyTriangleFixture } from '../../e2e/fixtures/legacy-triangle';
import { triangleExtentFixture } from '../../e2e/fixtures/triangle-extent';
import type { PersistedState } from '../store/persistence';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { useStoreIntegration } from '../store/useStoreIntegration';
import { resolveBoardPoint } from '../utils/lineReferences';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function setup() {
  const { useStore: store, persistenceManager: manager } = createPuzzleStore();
  const { result } = renderHook(() => useStoreIntegration(), {
    wrapper: ({ children }: { children: ReactNode }) => <PuzzleStoreProvider store={store}>{children}</PuzzleStoreProvider>,
  });
  return { store, manager, result };
}

for (const route of ['json', 'slot', 'autosave'] as const) {
  it(`loads the same legacy Grid from ${route} regardless of the previous board`, async () => {
    const { grid, state: puzzle } = legacyTriangleFixture(false);
    const saved: PersistedState = { version: '1.0.0', grid, puzzle };
    const { store, manager, result } = setup();
    if (route === 'slot') {
      await act(async () => { expect(await manager.saveToSlot('old', saved)).toBe(true); });
    } else if (route === 'autosave') {
      manager.setAutoSaveDelay(500);
      await act(async () => {
        manager.autoSave(saved);
        await expect.poll(() => manager.loadAutoSave(), { timeout: 4000 }).not.toBeNull();
      });
    }
    for (const useTopology of [true, false]) {
      await act(async () => {
        store.setState({ useTopology, topologyPreset: 'square', topologyIntensity: useTopology ? 0.8 : 0.2 });
        const loaded = route === 'json' ? result.current.importFromJson(JSON.stringify(saved))
          : route === 'slot' ? await result.current.loadFromSlot('old') : await result.current.loadAutoSave();
        expect(loaded).toBe(true);
      });
      const state = store.getState();
      expect(state).toMatchObject({ useTopology: false, topologyPreset: 'square', topologyIntensity: 0.5 });
      expect(state.grid.triangleColumnUnit).toBe('pair');
      expect(state.topology!.cells.size).toBe(24);
      const clue = state.puzzle.problem.numbers.clue;
      expect(clue.value).toBe('17');
      expect(resolveBoardPoint(clue.cellId, 'cell', state)?.position.x).toBeCloseTo(260);
    }
  });
}

it('keeps the specified mode and opaque references, rejects invalid graphs without clearing undo', () => {
  const file = triangleExtentFixture();
  const saved: PersistedState = { version: '1.0.0', grid: file.grid, puzzle: file.state, ...file.topologySettings!, topologyIntensity: 0.37 };
  const { store, result } = setup();
  act(() => {
    store.getState().setUseTopology(false);
    expect(result.current.importFromJson(JSON.stringify(saved))).toBe(true);
  });
  const state = store.getState();
  expect(state.useTopology).toBe(true);
  expect(state.topologyIntensity).toBe(0.37);
  const mark = state.puzzle.problem.numbers.clue;
  const original = saved.topology!.cells.find(([id]) => id === mark.cellId)!;
  expect(resolveBoardPoint(mark.cellId, 'cell', state)?.position).toEqual(original[1].center);
  expect(state.canUndo()).toBe(false);
  act(() => state.addSurface({ cellId: mark.cellId, color: '#fedcba', layer: 'answer' }));
  const before = store.getState();
  expect(before.canUndo()).toBe(true);
  const broken = structuredClone(saved);
  broken.topology!.cells.push(original);
  act(() => { expect(result.current.importFromJson(JSON.stringify(broken))).toBe(false); });
  expect(store.getState().puzzle).toBe(before.puzzle);
  expect(store.getState().topology).toBe(before.topology);
  expect(store.getState().canUndo()).toBe(true);
  act(() => { expect(result.current.importFromJson(JSON.stringify(saved))).toBe(true); });
  expect(store.getState().canUndo()).toBe(false);
});

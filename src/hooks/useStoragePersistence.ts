import { serializeTopology } from '../utils/serialization';
/**
 * Storage Persistence Hook
 *
 * Automatically saves and loads settings from localStorage
 */

import { useMemo, useSyncExternalStore } from 'react';
import { usePuzzleStoreApi } from '../store/puzzleStoreContext';
import type { PuzzleStore } from '../store/slices/types';
import { restoreBoard } from '../utils/topologyPersistence';
import {
  saveToolSettings,
  loadToolSettings,
  saveGridConfig,
  loadGridConfig,
  loadLayerVisibility,
  saveUIPreferences,
  saveCanvasState,
  loadCanvasState,
  saveTopologyState,
  loadTopologyState,
  saveConstraintState,
  loadConstraintState,
  isLocalStorageAvailable,
} from '../utils/storage';

// Debounce time in milliseconds
const SAVE_DEBOUNCE_MS = 500;
const TOPOLOGY_SAVE_DEBOUNCE_MS = 1000; // Longer debounce for topology (larger data)

type Store = ReturnType<typeof usePuzzleStoreApi>;

function restorePreferences(store: Store, initialGrid: PuzzleStore['grid'] | undefined, layerVisibility: boolean) {
  const { setToolSettings, setCanvasState, setCurrentSchemaId, setInputMode, setValidationOverride } = store.getState();
  // Load persisted settings
  const persistedToolSettings = loadToolSettings();
  const persistedCanvasState = loadCanvasState();

  // A child may already have loaded a complete native document. Its input
  // modes and rule settings take precedence over independent preferences.
  const documentRestored = store.getState().grid !== initialGrid;
  if (documentRestored) {
    // A document owns its input modes, but never stores the appearance of
    // the selection cursor. Restore only these two independent preferences.
    const { cursorCellColor, cursorCellThickness } = persistedToolSettings ?? {};
    setToolSettings({
      ...(typeof cursorCellColor === 'string' && /^#[\da-f]{6}$/i.test(cursorCellColor) && { cursorCellColor }),
      ...(typeof cursorCellThickness === 'number' && Number.isFinite(cursorCellThickness)
        && cursorCellThickness > 0 && { cursorCellThickness }),
    });
  } else {
    setToolSettings({ ...persistedToolSettings });
    // An external document may still be loading in the storage adapter.
    const query = new URLSearchParams(window.location.search);
    if (layerVisibility && !store.getState().isPlayerMode && !query.has('p') && !query.has('id')) {
      store.setState(loadLayerVisibility());
    }
  }

  // Child components may already have restored a native document. Preferences
  // must not regenerate its graph after the document's IDs have been loaded.
  if (!documentRestored) {
    const persistedGridConfig = loadGridConfig();
    const persistedTopologyState = loadTopologyState();
    // Basic grid preferences omit structural edits. The saved graph's own
    // configuration is authoritative for its shape and references.
    const restoredGrid = { ...store.getState().grid, ...persistedGridConfig,
      ...persistedTopologyState.deserializedTopology?.sourceConfig,
    };
    const settings = {
      useTopology: persistedTopologyState.useTopology,
      topologyPreset: persistedTopologyState.topologyPreset,
      topologyIntensity: persistedTopologyState.topologyIntensity,
    };
    try {
      const { topology, grid: loadedGrid } = restoreBoard(restoredGrid, { ...settings,
        ...(persistedTopologyState.deserializedTopology && { topology: serializeTopology(persistedTopologyState.deserializedTopology) }),
      });
      store.setState({
        grid: loadedGrid,
        ...settings,
        topologyPreset: settings.topologyPreset as PuzzleStore['topologyPreset'],
        topology,
      });
    } catch {
      // Grid and graph preferences are stored independently. A stale pair
      // must not replace the current board or prevent the app from opening.
      console.warn('Inconsistent topology preferences; keeping the current board');
    }
  }

  setCanvasState({
    zoom: persistedCanvasState.zoom,
  });

  // Apply constraint preferences only when no native document was restored.
  if (!documentRestored) {
    const persistedConstraintState = loadConstraintState();
    if (persistedConstraintState.currentSchemaId !== undefined) {
      setCurrentSchemaId(persistedConstraintState.currentSchemaId);
    }
    if (persistedConstraintState.currentInputMode) {
      // Cast to InputModeType - the stored value should always be valid
      setInputMode(persistedConstraintState.currentInputMode as Parameters<typeof setInputMode>[0]);
    }
    if (persistedConstraintState.validationOverrides) {
      for (const [ruleId, enabled] of Object.entries(persistedConstraintState.validationOverrides)) {
        setValidationOverride(ruleId, enabled);
      }
    }
  }
}

// Each group has its own timer. Moving the pointer must not keep postponing
// a zoom change or the (more expensive) serialization of an edited board.
function watchPreferences(store: Store, layerVisibility: boolean, documentReady: boolean) {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  function schedule(key: string, save: () => void, delay = SAVE_DEBOUNCE_MS) {
    clearTimeout(timers.get(key));
    timers.set(key, setTimeout(() => {
      timers.delete(key);
      save();
    }, delay));
  }

  function check(state: PuzzleStore, previous?: PuzzleStore) {
    const { toolSettings, grid, canvas: { zoom }, topology, useTopology, topologyPreset,
      topologyIntensity, showProblemLayer, showAnswerLayer, currentSchemaId, currentInputMode,
      validationOverrides } = state;

    if (toolSettings !== previous?.toolSettings) schedule('tool', () => saveToolSettings(toolSettings));
    if (grid !== previous?.grid) schedule('grid', () => saveGridConfig(grid));
    if (zoom !== previous?.canvas.zoom) schedule('zoom', () => saveCanvasState({ zoom }));

    if (!previous || topology !== previous.topology || useTopology !== previous.useTopology ||
        topologyPreset !== previous.topologyPreset || topologyIntensity !== previous.topologyIntensity) {
      schedule('topology', () => saveTopologyState(topology, useTopology, topologyPreset, topologyIntensity),
        TOPOLOGY_SAVE_DEBOUNCE_MS);
    }
    // Subscribing (including StrictMode replay) must not write editor defaults.
    if (layerVisibility && previous && !state.isPlayerMode && state.documentToken === previous.documentToken) {
      const problemChanged = showProblemLayer !== previous.showProblemLayer;
      const answerChanged = showAnswerLayer !== previous.showAnswerLayer;
      if (problemChanged || answerChanged) saveUIPreferences({
        ...(problemChanged && { showProblemLayer }),
        ...(answerChanged && { showAnswerLayer }),
      });
    }
    if (!previous || currentSchemaId !== previous.currentSchemaId || currentInputMode !== previous.currentInputMode ||
        validationOverrides !== previous.validationOverrides) {
      schedule('constraint', () => saveConstraintState(currentSchemaId, currentInputMode, validationOverrides));
    }
  }

  if (!documentReady) check(store.getState());
  const unsubscribe = store.subscribe(check);
  return () => {
    unsubscribe();
    timers.forEach(timer => clearTimeout(timer));
  };
}

const initialStatus = { isInitialized: false, isLocalStorageAvailable: false };

function createSession(store: Store, layerVisibility: boolean, documentReady: boolean, disabled: boolean) {
  // Capture the initial reference before child effects can import a document.
  const initialGrid = documentReady ? undefined : store.getState().grid;
  let status = initialStatus;
  return {
    getSnapshot: () => status,
    subscribe(notify: () => void) {
      if (disabled) return () => {};
      if (!status.isInitialized) {
        if (!isLocalStorageAvailable()) return () => {};
        restorePreferences(store, initialGrid, layerVisibility);
        status = { isInitialized: true, isLocalStorageAvailable: true };
        notify();
      }
      // React can replay a subscription. Hydrate only once, then watch the
      // values actually in the store, including a document loaded by a child.
      return watchPreferences(store, layerVisibility, documentReady);
    },
  };
}

/** Persist preferences once per editor root, independently of render frequency. */
export function useStoragePersistence({
  layerVisibility = true, documentReady = false, disabled = false,
}: { layerVisibility?: boolean; documentReady?: boolean; disabled?: boolean } = {}) {
  const store = usePuzzleStoreApi();
  const session = useMemo(() => createSession(store, layerVisibility, documentReady, disabled),
    [store, layerVisibility, documentReady, disabled]);
  return useSyncExternalStore(session.subscribe, session.getSnapshot, () => initialStatus);
}

export default useStoragePersistence;

import { workerBoard } from '../../../solver/workerBoard';
/**
 * Import handlers for MenuBar
 * Handles JSON, Penpa URL, and puzz.link imports
 */
import type { StoreApi, UseBoundStore } from 'zustand';
import {
  parsePenpaUrl,
  isPenpaUrl,
  parsePuzzlinkUrl,
  isPuzzlinkUrl,
  isPuzsqUrl,
  fetchPuzsqPuzzle,
  generatePuzzlinkUrl,
} from '../../../utils/penpaCompat';
import { syncCountersFromPuzzleState } from '../../../utils/idGenerator';
import { restorePuzzle, type PuzzleDocument } from '../../../store/restorePuzzle';
import { captureTopologySettings } from '../../../utils/topologyPersistence';
import { loadLayerVisibility } from '../../../utils/storage';
import { loadAutoSave, parseShareUrl } from '../../../utils/serialization';
import { getDefaultStorageAdapter } from '../../../modules/storage';
import type { GridConfig, PuzzleState } from '../../../types';
import type { PuzzleStore } from '../../../store/slices/types';
import type { ModalStore } from '../../../store/modalStore';
import { freshPuzzleSession } from '../../../store/puzzleSession';

type PuzzleStoreHook = UseBoundStore<StoreApi<PuzzleStore>>;
type ModalStoreHook = UseBoundStore<StoreApi<ModalStore>>;

interface ImportHandlersOptions {
  store: PuzzleStoreHook;
  modalStore: ModalStoreHook;
  grid: GridConfig;
  puzzle: PuzzleState;
  setActiveMenu: (menu: string | null) => void;
  setCurrentSchemaId: (id: string | null) => void;
  t: (key: string) => string;
}

/**
 * Helper to load puzzle data with topology
 */
export const loadPuzzleData = (
  store: PuzzleStoreHook,
  data: PuzzleDocument,
  visibility: Partial<Pick<PuzzleStore, 'showProblemLayer' | 'showAnswerLayer'>> = {},
) => {
  const state = store.getState();
  const loaded = restorePuzzle(data);
  syncCountersFromPuzzleState(loaded.puzzle);
  store.setState({
    ...freshPuzzleSession(state),
    ...loaded,
    ...visibility,
    toolSettings: { ...state.toolSettings, inputConstraint: 'none' },
  });
  if (loaded.showConstraintLayer && (state.activeLayer === 'problem' || state.activeLayer === 'answer')) {
    store.getState().setInputMode(loaded.currentInputMode);
  }
  store.getState().historyManager.clear();
};

/**
 * Load puzzle from URL parameters or auto-save
 */
export const loadFromUrlOrAutoSave = async (store: PuzzleStoreHook, layerVisibility = false) => {
  const urlParams = new URLSearchParams(window.location.search);

  if (urlParams.has('p')) {
    const shared = parseShareUrl(window.location.href);
    if (!shared) return;
    try {
      loadPuzzleData(store, shared);
      window.history.replaceState({}, '', window.location.pathname);
    } catch (error) {
      console.error('[Load URL] Invalid native snapshot:', error);
    }
    return;
  }

  // Check for puzzle ID (new format)
  const puzzleId = urlParams.get('id');
  if (puzzleId) {
    const adapter = getDefaultStorageAdapter();
    if (adapter && adapter.isAvailable()) {
      try {
        const result = await adapter.load(puzzleId);
        if (result) {
          loadPuzzleData(store, {
            grid: result.data.grid,
            state: result.data.state,
            topologySettings: result.data.topologySettings,
            constraintSettings: result.data.constraintSettings,
          });
          // Clear URL params
          window.history.replaceState({}, '', window.location.pathname);
          return;
        }
      } catch (error) {
        console.error('[Load URL] Failed to load puzzle:', error);
      }
    }
  }

  // Try to load auto-save
  const saved = loadAutoSave();
  if (saved) {
    // The child can restore an autosave before the editor subscribes. Attach
    // its local display flags atomically, only for a local editing session.
    const visibility = layerVisibility && !store.getState().isPlayerMode ? loadLayerVisibility() : {};
    loadPuzzleData(store, {
      grid: saved.grid,
      state: saved.state,
      topologySettings: saved.topologySettings,
      constraintSettings: saved.constraintSettings,
    }, visibility);
  }
};

/**
 * Create import handlers for the MenuBar
 */
export const createImportHandlers = (options: ImportHandlersOptions) => {
  const {
    store,
    modalStore,
    setActiveMenu,
    setCurrentSchemaId,
    t,
  } = options;

  const { showAlert, showUrlImport } = modalStore.getState();

  const handleImportJson = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (e) => {
          try {
            const content = e.target?.result as string;
            const data = JSON.parse(content);
            if (!data?.grid || !data?.state) throw new Error('Invalid puzzle file');
            loadPuzzleData(store, data);
          } catch {
            showAlert({
              title: t('error.invalidFile'),
              message: t('error.invalidFile'),
              variant: 'error',
            });
          }
        };
        reader.readAsText(file);
      }
    };
    input.click();
    setActiveMenu(null);
  };

  const handleImportPenpaUrl = () => {
    setActiveMenu(null);

    showUrlImport(async (url) => {
      let result = null;
      let puzzleType: string | undefined = undefined;

      // Try puzsq format first (needs async fetch)
      if (isPuzsqUrl(url)) {
        result = await fetchPuzsqPuzzle(url);
        puzzleType = result?.puzzleType;
      // Try puzz.link format
      } else if (isPuzzlinkUrl(url)) {
        result = parsePuzzlinkUrl(url);
        puzzleType = result?.puzzleType;
      } else if (isPenpaUrl(url)) {
        result = parsePenpaUrl(url);
      } else {
        showAlert({
          title: t('error.invalidPenpaUrl'),
          message: t('error.invalidPenpaUrl'),
          variant: 'error',
        });
        return;
      }

      if (result) {
        loadPuzzleData(store, {
          grid: result.grid, state: result.state,
          topologySettings: captureTopologySettings({
            topology: result.topology ?? null, useTopology: result.topology !== undefined,
            topologyPreset: 'square', topologyIntensity: 0.5,
          }),
        });

        // If puzz.link puzzle type is known, enable constraint mode
        if (puzzleType) {
          // Map puzz.link puzzle types to constraint schema IDs
          const puzzleTypeToSchemaId: Record<string, string> = {
            'yajilin': 'yajilin',
            'lixloop': 'yajilin',
            'slitherlink': 'slither',
            'slither': 'slither',
            'mashu': 'mashu',
            'masyu': 'mashu',
            'akari': 'lightup',
            'sudoku': 'sudoku',
            'nurikabe': 'nurikabe',
            'heyawake': 'heyawake',
            'ayeheya': 'ayeheya',
            'akichi': 'akichi',
            'numlin': 'numlin',
            'simpleloop': 'simpleloop',
            'lits': 'lits',
            'norinori': 'norinori',
            'cbanana': 'cbanana',
            'nurimisaki': 'nurimisaki',
            'simplegako': 'simplegako',
            'nanro': 'nanro',
          };

          const schemaId = puzzleTypeToSchemaId[puzzleType];
          if (schemaId) {
            setCurrentSchemaId(schemaId);
            store.getState().setActiveLayer('problem');
          }
        }

        showAlert({
          title: t('file.importSuccess'),
          message: t('file.importSuccess'),
          variant: 'success',
        });
      } else {
        showAlert({
          title: t('error.importFailed'),
          message: t('error.importFailed'),
          variant: 'error',
        });
      }
    });
  };

  const handleExportPuzzlink = async () => {
    const puzzleType = prompt('Enter puzzle type (e.g., sudoku, nurikabe, edit):', 'edit');
    if (!puzzleType) return;

    try {
      const state = store.getState();
      const view = workerBoard(state);
      const url = generatePuzzlinkUrl(view.grid, { ...state.puzzle, problem: view.problem }, puzzleType);
      await navigator.clipboard.writeText(url);
      showAlert({
        title: t('share.copied'),
        message: t('share.copied'),
        variant: 'success',
      });
    } catch (error) {
      showAlert({
        title: t('file.exportPuzzlink'),
        message: error instanceof Error ? error.message : t('error.invalidFile'),
        variant: 'error',
      });
    }
    setActiveMenu(null);
  };

  return {
    handleImportJson,
    handleImportPenpaUrl,
    handleExportPuzzlink,
  };
};

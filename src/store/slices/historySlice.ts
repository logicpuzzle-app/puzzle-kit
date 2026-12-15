import { applyLineEdit } from '../lineGroupHistory';
/**
 * History Slice - Undo/Redo functionality
 */

import type { HistorySlice, SliceCreator, PuzzleStore } from './types';
import type { PuzzleAction } from '../actions';
import type { LineElement } from '../../types';
import { createEmptyElements } from './types';

/**
 * Apply a PuzzleAction to state - used for undo/redo
 * Returns partial state update for Zustand set()
 */
export const applyActionToState = (
  state: PuzzleStore,
  action: PuzzleAction
): Partial<PuzzleStore> => {
  const normalizeLegacyLine = (element: LineElement, fallbackTarget: 'edge' | 'wall') => {
    const lineTarget = element.lineTarget ?? fallbackTarget;
    const normalizedId = element.edgeId
      ? `${lineTarget}-${element.edgeId}`
      : element.id;
    return {
      lineTarget,
      id: normalizedId,
      element: normalizedId !== element.id ? { ...element, id: normalizedId, lineTarget } : { ...element, lineTarget },
    };
  };

  switch (action.type) {
    case 'SET_OUTSIDE_CLUES':
    case 'EDIT_ROOM_BORDERS':
      return { puzzle: { ...state.puzzle, problem: { ...state.puzzle.problem, ...action.after } } };
    case 'SET_KAKURO_CLUES':
      return { puzzle: { ...state.puzzle, problem: { ...state.puzzle.problem, clueCells: action.after } } };
    case 'ADD_BOXLINE':
    case 'REMOVE_BOXLINE': {
      const layer = action.element.layer;
      const boxLines = { ...state.puzzle[layer].boxLines };
      if (action.type === 'ADD_BOXLINE') boxLines[action.element.id] = action.element;
      else delete boxLines[action.id];
      return { puzzle: { ...state.puzzle, [layer]: { ...state.puzzle[layer], boxLines } } };
    }
    case 'ADD_VERTEX_SURFACE':
    case 'REMOVE_VERTEX_SURFACE': {
      const layer = action.element.layer;
      const vertexSurfaces = { ...state.puzzle[layer].vertexSurfaces };
      if (action.type === 'ADD_VERTEX_SURFACE') vertexSurfaces[action.element.id] = action.element;
      else delete vertexSurfaces[action.id];
      return { puzzle: { ...state.puzzle, [layer]: { ...state.puzzle[layer], vertexSurfaces } } };
    }
    case 'ADD_SURFACE': {
      const layer = action.element.layer;
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            surfaces: {
              ...state.puzzle[layer].surfaces,
              [action.element.id]: action.element,
            },
          },
        },
      };
    }
    case 'REMOVE_SURFACE': {
      const layer = action.element.layer;
      const newSurfaces = { ...state.puzzle[layer].surfaces };
      delete newSurfaces[action.id];
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            surfaces: newSurfaces,
          },
        },
      };
    }
    case 'EDIT_LINE_GROUPS':
    case 'UPDATE_LINE':
      return { puzzle: applyLineEdit(state.puzzle, action) };
    case 'ADD_LINE': {
      const layer = action.element.layer;
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            lines: {
              ...state.puzzle[layer].lines,
              [action.element.id]: action.element,
            },
          },
        },
      };
    }
    case 'REMOVE_LINE': {
      const layer = action.element.layer;
      const newLines = { ...state.puzzle[layer].lines };
      delete newLines[action.id];
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            lines: newLines,
          },
        },
      };
    }
    case 'ADD_EDGE': {
      const layer = action.element.layer;
      const normalized = normalizeLegacyLine(action.element, 'edge');
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            lines: {
              ...state.puzzle[layer].lines,
              [normalized.id]: normalized.element,
            },
          },
        },
      };
    }
    case 'REMOVE_EDGE': {
      const layer = action.element.layer;
      const normalized = normalizeLegacyLine(action.element, 'edge');
      const newLines = { ...state.puzzle[layer].lines };
      delete newLines[normalized.id];
      if (action.id !== normalized.id) {
        delete newLines[action.id];
      }
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            lines: newLines,
          },
        },
      };
    }
    case 'ADD_WALL': {
      const layer = action.element.layer;
      const normalized = normalizeLegacyLine(action.element, 'wall');
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            lines: {
              ...state.puzzle[layer].lines,
              [normalized.id]: normalized.element,
            },
          },
        },
      };
    }
    case 'REMOVE_WALL': {
      const layer = action.element.layer;
      const normalized = normalizeLegacyLine(action.element, 'wall');
      const newLines = { ...state.puzzle[layer].lines };
      delete newLines[normalized.id];
      if (action.id !== normalized.id) {
        delete newLines[action.id];
      }
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            lines: newLines,
          },
        },
      };
    }
    case 'ADD_NUMBER': {
      const layer = action.element.layer;
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            numbers: {
              ...state.puzzle[layer].numbers,
              [action.element.id]: action.element,
            },
          },
        },
      };
    }
    case 'REMOVE_NUMBER': {
      const layer = action.element.layer;
      const newNumbers = { ...state.puzzle[layer].numbers };
      delete newNumbers[action.id];
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            numbers: newNumbers,
          },
        },
      };
    }
    case 'UPDATE_NUMBER': {
      const layer = action.layer;
      const existing = state.puzzle[layer].numbers[action.id];
      if (!existing) return {};
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            numbers: {
              ...state.puzzle[layer].numbers,
              [action.id]: { ...existing, value: action.newValue },
            },
          },
        },
      };
    }
    case 'ADD_SYMBOL': {
      const layer = action.element.layer;
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            symbols: {
              ...state.puzzle[layer].symbols,
              [action.element.id]: action.element,
            },
          },
        },
      };
    }
    case 'REMOVE_SYMBOL': {
      const layer = action.element.layer;
      const newSymbols = { ...state.puzzle[layer].symbols };
      delete newSymbols[action.id];
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            symbols: newSymbols,
          },
        },
      };
    }
    case 'ADD_CAGE': {
      const layer = action.element.layer;
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            cages: {
              ...state.puzzle[layer].cages,
              [action.element.id]: action.element,
            },
          },
        },
      };
    }
    case 'REMOVE_CAGE': {
      const layer = action.element.layer;
      const newCages = { ...state.puzzle[layer].cages };
      delete newCages[action.id];
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            cages: newCages,
          },
        },
      };
    }
    case 'ADD_SPECIAL': {
      const layer = action.element.layer;
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            specials: {
              ...state.puzzle[layer].specials,
              [action.element.id]: action.element,
            },
          },
        },
      };
    }
    case 'REMOVE_SPECIAL': {
      const layer = action.element.layer;
      const newSpecials = { ...state.puzzle[layer].specials };
      delete newSpecials[action.id];
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            specials: newSpecials,
          },
        },
      };
    }
    case 'SET_ACTIVE_LAYER':
      return { activeLayer: action.layer };
    case 'CLEAR_LAYER':
      return {
        puzzle: {
          ...state.puzzle,
          [action.layer]: action.restore ? action.previousState : createEmptyElements(),
        },
      };
    case 'EDIT_GRID_GEOMETRY':
      // Restore exact snapshots, including removal of optional geometry fields.
      return { grid: action.after.grid, topology: action.after.topology,
        ...(action.after.topology?.appliedPreset && { topologyPreset: action.after.topology.appliedPreset.preset, topologyIntensity: action.after.topology.appliedPreset.intensity }),
        ...(action.after.useTopology !== undefined && { useTopology: action.after.useTopology }),
        ...(action.after.topologyPreset !== undefined && { topologyPreset: action.after.topologyPreset }),
        ...(action.after.topologyIntensity !== undefined && { topologyIntensity: action.after.topologyIntensity }),
        ...action.after.editingState };
    case 'SET_BOARD_ROTATION':
      return { grid: { ...state.grid, boardRotation: action.after } };
    case 'SET_GRID':
      return {
        grid: { ...state.grid, ...action.grid },
      };
    case 'BATCH': {
      // Apply all actions in sequence
      let result: Partial<PuzzleStore> = {};
      for (const subAction of action.actions) {
        const subResult = applyActionToState(
          { ...state, ...result } as PuzzleStore,
          subAction
        );
        result = { ...result, ...subResult };
      }
      return result;
    }
    default:
      return {};
  }
};

export const createHistorySlice: SliceCreator<HistorySlice> = (set, get) => ({
  undo: () => {
    const actions = get().historyManager.getUndoActions();
    if (actions.length === 0) return;

    actions.forEach((action) => {
      set((state) => applyActionToState(state, action));
    });
    get().historyManager.moveToUndo();
  },

  redo: () => {
    const actions = get().historyManager.getRedoActions();
    if (actions.length === 0) return;

    actions.forEach((action) => {
      set((state) => applyActionToState(state, action));
    });
    get().historyManager.moveToRedo();
  },

  canUndo: () => get().historyManager.canUndo(),

  canRedo: () => get().historyManager.canRedo(),

  startHistoryGroup: () => get().historyManager.startGroup(),

  endHistoryGroup: () => get().historyManager.endGroup(),
});

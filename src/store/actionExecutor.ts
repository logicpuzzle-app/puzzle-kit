import { applyLineEdit } from './lineGroupHistory';
/**
 * Action Executor for PuzzleKit
 *
 * Based on crossword app's ActionExecutor pattern:
 * - Single point of mutation for puzzle state
 * - All state changes go through execute()
 * - Integrates with HistoryManager for undo/redo
 */

import type { PuzzleAction, GridGeometrySnapshot } from './actions';
import type { LineElement, PuzzleElements, LayerType, GridConfig } from '../types';
import type { HistoryManager } from './historyManager';
import { historyManager as defaultHistoryManager } from './historyManager';

// ========================================
// Types
// ========================================

export interface PuzzleStateSlice extends Partial<NonNullable<GridGeometrySnapshot['editingState']>>,
  Partial<Pick<GridGeometrySnapshot, 'topology' | 'useTopology' | 'topologyPreset' | 'topologyIntensity'>> {
  puzzle: {
    problem: PuzzleElements;
    answer: PuzzleElements;
  };
  activeLayer: LayerType;
  grid: GridConfig;
}

/**
 * StateMutator receives a callback that, when called with an updater function,
 * applies that updater to the store state.
 *
 * Usage in ActionExecutor:
 *   mutator((set) => {
 *     this.applyAction(action, set);
 *   });
 *
 * Where `set` is: (fn: (state: PuzzleStateSlice) => Partial<PuzzleStateSlice>) => void
 */
export type StateMutator = (
  applyFn: (
    set: (fn: (state: PuzzleStateSlice) => Partial<PuzzleStateSlice>) => void
  ) => void
) => void;

// ========================================
// Action Executor Class
// ========================================

export class ActionExecutor {
  private mutator: StateMutator | null = null;
  private recordHistory: boolean = true;
  private historyManager: HistoryManager;

  constructor(history: HistoryManager = defaultHistoryManager) {
    this.historyManager = history;
  }

  /**
   * Set the state mutator (connected to Zustand store)
   */
  setMutator(mutator: StateMutator): void {
    this.mutator = mutator;
  }

  /**
   * Enable/disable history recording
   */
  setRecordHistory(record: boolean): void {
    this.recordHistory = record;
  }

  /**
   * Execute a single action
   */
  execute(action: PuzzleAction, addToHistory: boolean = true): void {
    if (!this.mutator) {
      console.warn('[ActionExecutor] No mutator set. Action not executed:', action.type);
      return;
    }

    // Execute the action
    this.mutator((set) => {
      this.applyAction(action, set);
    });

    // Add to history if enabled
    if (addToHistory && this.recordHistory) {
      this.historyManager.addAction(action);
    }
  }

  /**
   * Execute multiple actions as a batch
   */
  executeAll(actions: PuzzleAction[], addToHistory: boolean = true): void {
    if (!this.mutator || actions.length === 0) return;

    // Execute all actions in a single state update
    this.mutator((set) => {
      actions.forEach(action => this.applyAction(action, set));
    });

    // Add to history
    if (addToHistory && this.recordHistory) {
      actions.forEach(action => this.historyManager.addAction(action));
    }
  }

  /**
   * Execute action without recording to history
   * Used for undo/redo operations
   */
  executeWithoutHistory(action: PuzzleAction): void {
    this.execute(action, false);
  }

  /**
   * Execute multiple actions without recording to history
   */
  executeAllWithoutHistory(actions: PuzzleAction[]): void {
    this.executeAll(actions, false);
  }

  /**
   * Apply action to state (internal)
   */
  private applyAction(
    action: PuzzleAction,
    set: (fn: (state: PuzzleStateSlice) => Partial<PuzzleStateSlice>) => void
  ): void {
    const normalizeLegacyLine = (
      element: LineElement,
      fallbackTarget: LineElement['lineTarget']
    ): LineElement => {
      const lineTarget = element.lineTarget ?? fallbackTarget;
      const normalized: LineElement = { ...element, lineTarget };
      const normalizedId = normalized.edgeId && lineTarget
        ? `${lineTarget}-${normalized.edgeId}`
        : normalized.id;
      return normalizedId && normalizedId !== normalized.id
        ? { ...normalized, id: normalizedId }
        : normalized;
    };

    switch (action.type) {
      case 'SET_OUTSIDE_CLUES':
      case 'EDIT_ROOM_BORDERS':
        set(state => ({ puzzle: { ...state.puzzle, problem: { ...state.puzzle.problem, ...action.after } } }));
        break;
      case 'ADD_VERTEX_SURFACE':
      case 'REMOVE_VERTEX_SURFACE':
        set((state) => {
          const layer = action.element.layer;
          const vertexSurfaces = { ...state.puzzle[layer].vertexSurfaces };
          if (action.type === 'ADD_VERTEX_SURFACE') vertexSurfaces[action.element.id] = action.element;
          else delete vertexSurfaces[action.id];
          return { puzzle: { ...state.puzzle, [layer]: { ...state.puzzle[layer], vertexSurfaces } } };
        });
        break;

      case 'ADD_SURFACE':
        set((state) => ({
          puzzle: {
            ...state.puzzle,
            [action.element.layer]: {
              ...state.puzzle[action.element.layer],
              surfaces: {
                ...state.puzzle[action.element.layer].surfaces,
                [action.element.id]: action.element,
              },
            },
          },
        }));
        break;

      case 'REMOVE_SURFACE':
        set((state) => {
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
        });
        break;

      case 'EDIT_LINE_GROUPS':
      case 'UPDATE_LINE':
        set(state => ({ puzzle: applyLineEdit(state.puzzle, action) }));
        break;
      case 'ADD_LINE':
        set((state) => ({
          puzzle: {
            ...state.puzzle,
            [action.element.layer]: {
              ...state.puzzle[action.element.layer],
              lines: {
                ...state.puzzle[action.element.layer].lines,
                [action.element.id]: action.element,
              },
            },
          },
        }));
        break;

      case 'REMOVE_LINE':
        set((state) => {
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
        });
        break;

      case 'ADD_EDGE':
        set((state) => {
          const line = normalizeLegacyLine(action.element, 'edge');
          return {
            puzzle: {
              ...state.puzzle,
              [action.element.layer]: {
                ...state.puzzle[action.element.layer],
                lines: {
                  ...state.puzzle[action.element.layer].lines,
                  [line.id]: line,
                },
              },
            },
          };
        });
        break;

      case 'REMOVE_EDGE':
        set((state) => {
          const layer = action.element.layer;
          const line = normalizeLegacyLine(action.element, 'edge');
          const newLines = { ...state.puzzle[layer].lines };
          delete newLines[line.id];
          if (action.id !== line.id) {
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
        });
        break;

      case 'ADD_WALL':
        set((state) => {
          const line = normalizeLegacyLine(action.element, 'wall');
          return {
            puzzle: {
              ...state.puzzle,
              [action.element.layer]: {
                ...state.puzzle[action.element.layer],
                lines: {
                  ...state.puzzle[action.element.layer].lines,
                  [line.id]: line,
                },
              },
            },
          };
        });
        break;

      case 'REMOVE_WALL':
        set((state) => {
          const layer = action.element.layer;
          const line = normalizeLegacyLine(action.element, 'wall');
          const newLines = { ...state.puzzle[layer].lines };
          delete newLines[line.id];
          if (action.id !== line.id) {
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
        });
        break;

      case 'ADD_NUMBER':
        set((state) => ({
          puzzle: {
            ...state.puzzle,
            [action.element.layer]: {
              ...state.puzzle[action.element.layer],
              numbers: {
                ...state.puzzle[action.element.layer].numbers,
                [action.element.id]: action.element,
              },
            },
          },
        }));
        break;

      case 'REMOVE_NUMBER':
        set((state) => {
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
        });
        break;

      case 'UPDATE_NUMBER':
        set((state) => {
          const number = state.puzzle[action.layer].numbers[action.id];
          if (!number) return {};
          return {
            puzzle: {
              ...state.puzzle,
              [action.layer]: {
                ...state.puzzle[action.layer],
                numbers: {
                  ...state.puzzle[action.layer].numbers,
                  [action.id]: { ...number, value: action.newValue },
                },
              },
            },
          };
        });
        break;

      case 'ADD_SYMBOL':
        set((state) => ({
          puzzle: {
            ...state.puzzle,
            [action.element.layer]: {
              ...state.puzzle[action.element.layer],
              symbols: {
                ...state.puzzle[action.element.layer].symbols,
                [action.element.id]: action.element,
              },
            },
          },
        }));
        break;

      case 'REMOVE_SYMBOL':
        set((state) => {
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
        });
        break;

      case 'ADD_CAGE':
        set((state) => ({
          puzzle: {
            ...state.puzzle,
            [action.element.layer]: {
              ...state.puzzle[action.element.layer],
              cages: {
                ...state.puzzle[action.element.layer].cages,
                [action.element.id]: action.element,
              },
            },
          },
        }));
        break;

      case 'REMOVE_CAGE':
        set((state) => {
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
        });
        break;

      case 'ADD_SPECIAL':
        set((state) => ({
          puzzle: {
            ...state.puzzle,
            [action.element.layer]: {
              ...state.puzzle[action.element.layer],
              specials: {
                ...state.puzzle[action.element.layer].specials,
                [action.element.id]: action.element,
              },
            },
          },
        }));
        break;

      case 'REMOVE_SPECIAL':
        set((state) => {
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
        });
        break;

      case 'SET_ACTIVE_LAYER':
        set(() => ({
          activeLayer: action.layer,
        }));
        break;

      case 'CLEAR_LAYER':
        set((state) => ({
          puzzle: {
            ...state.puzzle,
            [action.layer]: action.restore ? action.previousState : {
              surfaces: {},
              lines: {},
              edges: {},
              walls: {},
              numbers: {},
              symbols: {},
              cages: {},
              specials: {},
              boxLines: {},
            },
          },
        }));
        break;

      case 'EDIT_GRID_GEOMETRY':
        set(() => ({
          grid: action.after.grid, topology: action.after.topology,
          ...(action.after.topology?.appliedPreset && { topologyPreset: action.after.topology.appliedPreset.preset, topologyIntensity: action.after.topology.appliedPreset.intensity }),
          ...(action.after.useTopology !== undefined && { useTopology: action.after.useTopology }),
          ...(action.after.topologyPreset !== undefined && { topologyPreset: action.after.topologyPreset }),
          ...(action.after.topologyIntensity !== undefined && { topologyIntensity: action.after.topologyIntensity }),
          ...action.after.editingState,
        }));
        break;

      case 'SET_KAKURO_CLUES':
        set(state => ({ puzzle: { ...state.puzzle, problem: { ...state.puzzle.problem, clueCells: action.after } } }));
        break;
      case 'SET_BOARD_ROTATION':
        set((state) => ({ grid: { ...state.grid, boardRotation: action.after } }));
        break;

      case 'SET_GRID':
        set((state) => ({
          grid: { ...state.grid, ...action.grid },
        }));
        break;

      case 'BATCH':
        action.actions.forEach(subAction => this.applyAction(subAction, set));
        break;
    }
  }
}

// Singleton instance
export const actionExecutor = new ActionExecutor();

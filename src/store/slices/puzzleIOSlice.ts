import { emptySheets } from '../../constraints/helpers/clueSheets';
import { outsidePadding } from '../../constraints/inputProfile';
import { usesOutsideList } from '../../constraints/helpers/perimeter';
import { boardLists } from '../../constraints/helpers/boardLists.js';
import { boardCounts, countKeys } from '../../constraints/helpers/boardCounts.js';
import { fitsBoard } from '../../constraints/helpers/boardBounds.js';
import { partitionStyle } from '../../constraints/helpers/fixedPartition';
import { captureConstraintSettings, restoreConstraintSettings } from '../../utils/constraintPersistence';
/**
 * Puzzle IO Slice - New puzzle, export, and import operations
 */

import type { GridConfig } from '../../types';
import type { PuzzleIOSlice, SliceCreator } from './types';
import { createEmptyState, DEFAULT_TOOL_SETTINGS } from './types';
import { gridConfigToTopology, applyTopologyPreset } from '../../utils/gridTopology';
import {
  optimizePuzzleStateForExport,
} from '../../utils/puzzleExport';
import { PUZZLE_EXPORT_VERSION } from '../../constants/version';
import { migrationRegistry } from '../../migrations';
import { syncCountersFromPuzzleState } from '../../utils/idGenerator';
import { freshPuzzleSession } from '../puzzleSession';
import { restorePuzzle } from '../restorePuzzle';
import { captureTopologySettings } from '../../utils/topologyPersistence';
import { normalizeTriangleColumns } from '../../utils/triangleLayout';

export const createPuzzleIOSlice: SliceCreator<PuzzleIOSlice> = (set, get) => ({
  newPuzzle: (options = {}) => {
    const {
      rows = 10,
      cols = 10,
      gridType = 'square',
      cellSize = 40,
      level,
      isometricFaces,
      isometricView,
      schemaId,
    } = options;

    const state = get();
    const baseGrid: GridConfig = normalizeTriangleColumns({
      rows,
      cols,
      cellSize,
      // Multi-character expressions on row ends need more room than counts.
      ...outsidePadding(schemaId ?? null, { cellSize }),
      outerPadding: !schemaId && (state.workspaceOutside === 'run-arithmetic' || usesOutsideList(state.workspaceOutside)) ? 48 : 20,
      showGrid: true,
      gridStyle: 'normal',
      gridType,
      marginTop: 0,
      marginBottom: 0,
      marginLeft: 0,
      marginRight: 0,
      frameStyle: 'normal',
      frameColor: '#000000',
      gridColor: '#000000',
      backgroundColor: '#ffffff',
      ...(level !== undefined && { level }),
      ...(isometricFaces !== undefined && { isometricFaces }),
      ...(isometricView !== undefined && { isometricView }),
    }, state.useTopology);

    if (!schemaId && state.workspaceBounds && !fitsBoard(state.workspaceBounds, baseGrid)) return;
    if (state.currentSchemaId === null && state.workspacePartition && !schemaId) {
      const style = partitionStyle(state.workspacePartition, rows, cols);
      if (!style || gridType !== 'square') return;
      Object.assign(baseGrid, style);
    }
    const baseTopology = gridConfigToTopology(baseGrid);
    const topology = state.useTopology
      ? applyTopologyPreset(baseTopology, {
          preset: state.topologyPreset,
          intensity: state.topologyIntensity,
        })
      : applyTopologyPreset(baseTopology, { preset: 'square', intensity: 0.5 });

    const puzzle = createEmptyState();
    if (!schemaId && state.workspaceInputs)
      puzzle.problem.ruleParameters = { inputs: state.workspaceInputs.fresh(baseGrid.rows, baseGrid.cols) };
    if (!schemaId && state.workspaceSheets) {
      puzzle.problem.ruleParameters = { sheets: emptySheets(state.workspaceSheets, baseGrid.rows) };
    }
    if (!schemaId && state.workspaceList) {
      puzzle.problem.ruleParameters = { list: [...boardLists[state.workspaceList].initial] };
    }
    if (!schemaId && state.workspaceCount) {
      const key = state.workspaceCount;
      puzzle.problem.ruleParameters = Object.fromEntries(countKeys(key).map(k => [k, boardCounts[k].initial]));
    }
    set({
      ...freshPuzzleSession(state),
      grid: baseGrid,
      puzzle,
      canvas: {
        zoom: 1,
        panX: 0,
        panY: 0,
        isDragging: false,
        isDrawing: false,
        selection: [],
        panMode: false,
      },
      toolSettings: { ...DEFAULT_TOOL_SETTINGS },
      activeLayer: 'grid',
      topology,
      // Set constraint schema if provided
      ...restoreConstraintSettings({ currentSchemaId: schemaId ?? null }),
    });
    get().historyManager.clear();
  },

  exportPuzzle: () => {
    const state = get();
    // Strip 'layer' field from elements - it's implicit from problem/answer structure
    const exportData: Record<string, unknown> = {
      version: PUZZLE_EXPORT_VERSION,
      grid: state.grid,
      state: optimizePuzzleStateForExport(state.puzzle),
      topologySettings: captureTopologySettings(state),
      constraintSettings: captureConstraintSettings(state),
      metadata: {
        created: new Date().toISOString(),
        modified: new Date().toISOString(),
      },
    };
    return JSON.stringify(exportData, null, 2);
  },

  importPuzzle: (json) => {
    try {
      let data = JSON.parse(json);
      if (data.version && data.grid && data.state) {
        // Run migrations if needed (for major version changes)
        if (migrationRegistry.needsMigration(data)) {
          const migrationResult = migrationRegistry.migrate(data);
          if (!migrationResult.success) {
            console.error('[Import] Migration failed:', migrationResult.error);
            return false;
          }
          data = migrationResult.data;
          if (migrationResult.migrationsApplied.length > 0) {
            console.log('[Import] Migrations applied:', migrationResult.migrationsApplied);
          }
        }

        const bounds = get().workspaceBounds;
        if (bounds && data.constraintSettings?.currentSchemaId == null && !fitsBoard(bounds, data.grid)) return false;
        const loaded = restorePuzzle(data);
        syncCountersFromPuzzleState(loaded.puzzle);
        set({
          ...freshPuzzleSession(get()),
          ...loaded,
          toolSettings: { ...get().toolSettings, inputConstraint: 'none' },
        });
        if (loaded.showConstraintLayer && (get().activeLayer === 'problem' || get().activeLayer === 'answer')) {
          get().setInputMode(loaded.currentInputMode);
        }
        get().historyManager.clear();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  },
});

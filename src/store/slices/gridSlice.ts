import { resizedSheets } from '../../constraints/helpers/clueSheets';
import { resizePairedNumbers } from './pairedNumbers';
import { isPolygon } from '../../constraints/helpers/polygonBoards.js';
import { faceRetention } from './faceResize';
import { stepsFit } from '../../constraints/helpers/resizeSteps';
import { resizeOutside } from '../../constraints/helpers/resizeOutside';
import { validList } from '../../constraints/helpers/boardLists.js';
import { countFits } from '../../constraints/helpers/boardCounts.js';
import { fitsBoard } from '../../constraints/helpers/boardBounds.js';
import { partitionStyle } from '../../constraints/helpers/fixedPartition';
/**
 * Grid Slice - Grid configuration, topology, and cell operations
 */

import { migrateReferenceMode, projectBoardReferences } from '../../utils/referenceModeMigration';
import { normalizeBoardRotation } from '../../utils/boardLayout';
import { normalizeTriangleColumns } from '../../utils/triangleLayout';
import type { GridConfig } from '../../types';
import type { GridSlice, SliceCreator, PuzzleStore } from './types';
import type { TopologyPreset, GridTopology } from '../../utils/gridTopology';
import {
  gridConfigToTopology,
  applyTopologyPreset,
} from '../../utils/gridTopology';
import { applyGridCellExclusions, createGridReferenceTopology } from '../../utils/topology/gridExclusions';
import { getCellIndexById } from '../../utils/gridUtils';
import { applyCellExclusions } from '../../utils/topology/exclusions';
import { scaleTopologyLayout } from '../../utils/topology/layout';
import { prepareExclusionBase } from '../../utils/topology/legacyExclusions';
import { resizeRetainedExtent } from '../../utils/topology/retainedExtent';
import { retainTopologyElements, retainTopologyPuzzle, retainGridTriangleElements, retainGridTrianglePuzzle } from '../../utils/topology/retainedElements';
import {
  sculptRotateCluster,
  sculptCutCluster,
  clearSculptOperations,
  toggleCellDisabled,
  setCellDisabled,
  mergeCells,
  setMergedCellGroups,
  unmergeCells,
  addSplitLine,
  removeSplitLine,
  clearSplitLines,
} from './grid';

const TOPOLOGY_KEYS = new Set([
  'rows',
  'cols',
  'level',
  'isometricFaces',
  'isometricView',
  'penroseSide',
  'penroseOrder',
  'penroseRotational',
  'penroseVariation',
  'cellSize',
  'outerPadding',
  'gridType',
  'marginTop',
  'marginBottom',
  'marginLeft',
  'marginRight',
  'triangleColumnUnit',
  'mergedCells',
  'splitLines',
  'sculptOperations',
]);

// Default grid configuration
const DEFAULT_GRID: GridConfig = {
  rows: 10,
  cols: 10,
  cellSize: 40,
  outerPadding: 20,
  showGrid: true,
  gridStyle: 'normal',
  blockRows: 3,
  blockCols: 3,
  gridType: 'square',
  marginTop: 0,
  marginBottom: 0,
  marginLeft: 0,
  marginRight: 0,
  frameStyle: 'normal',
  frameColor: '#000000',
  gridColor: '#000000',
  backgroundColor: '#ffffff',
};

// Initialize default topology
const createDefaultTopology = (): GridTopology => {
  const baseTopology = gridConfigToTopology(DEFAULT_GRID);
  return applyTopologyPreset(baseTopology, { preset: 'square', intensity: 0.5 });
};

const EXTENT_KEYS = new Set(['rows', 'cols', 'level', 'isometricFaces', 'isometricView', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'triangleColumnUnit']);

// A failed retained edit must not silently replace an isometric board's IDs.
function isIsometricExtentChange(before: GridConfig, after: GridConfig): boolean {
  return before.gridType === 'iso' && after.gridType === 'iso'
    && [...EXTENT_KEYS].some(key => JSON.stringify(before[key as keyof GridConfig]) !== JSON.stringify(after[key as keyof GridConfig]));
}

function editGridExtent(state: PuzzleStore, newGrid: GridConfig): Partial<PuzzleStore> | null {
  if (!state.topology) return null;
  const changed = [...TOPOLOGY_KEYS].filter(key => JSON.stringify(state.grid[key as keyof GridConfig]) !== JSON.stringify(newGrid[key as keyof GridConfig]));
  if (!changed.some(key => EXTENT_KEYS.has(key)) || changed.some(key => !EXTENT_KEYS.has(key) && key !== 'cellSize' && key !== 'outerPadding')) return null;
  const applied = state.topology.appliedPreset;
  const before = prepareExclusionBase(state.topology, state.grid,
    applied?.preset ?? 'square', applied?.intensity ?? 0.5);
  const kind = state.grid.gridType ?? 'square';
  if (!state.useTopology && (kind === 'square' || kind === 'hex')) {
    return editLegacyExtent(state, before, newGrid);
  }
  return editRetainedExtent(state, before, newGrid);
}

/** Grid cells use playable coordinates, while vertex/edge keys include
 * margins. Attach everything to the verified retained graph for the edit,
 * then resolve survivors in the new Grid. The store never changes modes. */
function editLegacyExtent(state: PuzzleStore, before: GridTopology, newGrid: GridConfig): Partial<PuzzleStore> | null {
  const blocked = { gridChangeBlocked: true };
  const exclusions = ['voidCells', 'disabledCells', 'outboardCells'] as const;
  // A combined request cannot declare whether its exclusion keys belong
  // to the previous or the next board. Do not guess.
  if (exclusions.some(key => JSON.stringify(state.grid[key] ?? []) !== JSON.stringify(newGrid[key] ?? []))) return blocked;
  const full = before.exclusionBase ?? before;
  for (const layer of [state.puzzle.problem, state.puzzle.answer, ...state.trialStack]) {
    // Vertex notes already belong to the retained graph, even in Grid mode.
    if (Object.values(layer.vertexSurfaces ?? {}).some(note => !note || !full.vertices.has(note.vertexId))) return blocked;
    if (Object.values(layer.lineGroups ?? {}).some(group =>
      !Array.isArray(group?.lineIds) || group.lineIds.some(id => typeof id !== 'string' || !layer.lines || !Object.hasOwn(layer.lines, id)))) return blocked;
  }
  const cell = (key: string | null, map: Map<string, string>) => key === null ? null : map.get(key) ?? null;
  let source: ReturnType<typeof projectBoardReferences>;
  let trialStack: PuzzleStore['trialStack'];
  try {
    source = projectBoardReferences({ ...state, topology: before }, true);
    trialStack = state.trialStack.map(source.elements);
  } catch {
    return blocked;
  }
  const target = { ...newGrid };
  for (const key of exclusions) target[key] = source.grid[key];
  const resized = editRetainedExtent({
    ...state, useTopology: true, grid: source.grid, topology: before, puzzle: source.puzzle, trialStack,
    topologyPreset: 'square', topologyIntensity: 0.5,
    hoverCell: cell(state.hoverCell, source.maps.cell), cursorCell: cell(state.cursorCell, source.maps.cell),
  }, before, target);
  if (!resized?.grid || !resized.topology || !resized.puzzle || !resized.trialStack) return blocked;
  try {
    const output = projectBoardReferences({
      grid: resized.grid, topology: resized.topology, puzzle: resized.puzzle, useTopology: true,
    }, false);
    return {
      ...resized, grid: output.grid, topology: { ...resized.topology, sourceConfig: output.grid },
      puzzle: output.puzzle, trialStack: resized.trialStack.map(output.elements),
      hoverCell: cell(resized.hoverCell ?? null, output.maps.cell), cursorCell: cell(resized.cursorCell ?? null, output.maps.cell),
      annotationSelection: null, drawingLineIds: [], highlightedLineIds: [],
    };
  } catch {
    return blocked;
  }
}

function editRetainedExtent(state: PuzzleStore, before: GridTopology, newGrid: GridConfig): Partial<PuzzleStore> | null {
  const resized = resizeRetainedExtent(before, state.grid, newGrid);
  if (!resized) return null;
  const full = resized.exclusionBase ?? resized;
  const grid = { ...newGrid,
    ...(resized.sourceConfig && { mergedCells: resized.sourceConfig.mergedCells, splitLines: resized.sourceConfig.splitLines, sculptOperations: resized.sourceConfig.sculptOperations, voidCells: resized.sourceConfig.voidCells, disabledCells: resized.sourceConfig.disabledCells, outboardCells: resized.sourceConfig.outboardCells }),
    ...(resized.sourceConfig?.hexRowOffset !== undefined && { hexRowOffset: resized.sourceConfig.hexRowOffset }),
    ...(resized.sourceConfig?.trianglePhase !== undefined && { trianglePhase: resized.sourceConfig.trianglePhase }) };
  for (const key of ['voidCells', 'disabledCells', 'outboardCells'] as const) {
    if (grid[key]) grid[key] = grid[key]!.filter(id => state.useTopology ? full.cells.has(id) : getCellIndexById(id, grid) !== null);
  }
  const projected = state.useTopology ? applyCellExclusions(resized, grid) : applyGridCellExclusions(resized, grid);
  const topology = state.useTopology && (projected.appliedPreset?.preset !== state.topologyPreset || projected.appliedPreset?.intensity !== state.topologyIntensity)
    ? applyTopologyPreset(projected, { preset: state.topologyPreset, intensity: state.topologyIntensity }) : projected;
  const filtered = retainTopologyPuzzle(state.puzzle, before, topology);
  // Legacy cell/line records use their own Grid-format coordinate system. Only
  // the new vertex notes reference this retained graph in that renderer mode.
  const retainVertexNotes = (layer: typeof state.puzzle.answer) => ({ ...layer,
    ...(layer.vertexSurfaces && { vertexSurfaces: retainTopologyElements(layer, before, topology).vertexSurfaces }),
  });
  const gridTriangle = !state.useTopology && grid.gridType === 'triangle';
  const retained = state.useTopology ? filtered : gridTriangle ? retainGridTrianglePuzzle(state.puzzle, before, topology, state.grid, grid) : { ...state.puzzle,
    problem: retainVertexNotes(state.puzzle.problem), answer: retainVertexNotes(state.puzzle.answer) };
  const outside = resizeOutside(state, retained.problem, grid).problem;
  const mode = state.currentSchemaId === null ? state.workspaceSheets : undefined;
  const original = outside.ruleParameters?.sheets;
  const next = mode && resizedSheets(mode, original, state.grid.rows, grid.rows);
  if (mode && !next) return { gridChangeBlocked: true };
  const resizedProblem = next && next !== original
    ? { ...outside, ruleParameters: { ...outside.ruleParameters, sheets: next } } : outside;
  const pairing = state.currentSchemaId === null && (state.workspaceCluePair || state.workspaceGrids);
  const diagram = pairing ? resizePairedNumbers(state, grid, topology) : undefined;
  if (pairing && !diagram) return { gridChangeBlocked: true };
  const polygon = state.currentSchemaId === null && isPolygon(state.workspaceRing) ? state.workspaceRing : undefined;
  const retainFaces = polygon && faceRetention(polygon, state, grid, topology);
  if (polygon && !retainFaces) return { gridChangeBlocked: true };
  const problem = retainFaces ? retainFaces(resizedProblem) : diagram ? {
    ...resizedProblem, numbers: diagram.numbers, surfaces: diagram.problemSurfaces ?? resizedProblem.surfaces,
  } : resizedProblem;
  // Cropping one end removes the pair. The other end is still a cell,
  // but a mark attached to the old pair is no longer an answer there.
  const lost = new Set<string>();
  if (state.currentSchemaId === null && state.workspaceNumbers?.answer?.pairSymbols) {
    for (const [id, pair] of Object.entries(state.puzzle.problem.cages)) {
      if (!Object.hasOwn(problem.cages, id)) for (const cell of pair.cells) lost.add(cell);
    }
  }
  const retainMarks = (layer: typeof retained.answer, source: typeof retained.answer) => retainFaces ? retainFaces(layer) : diagram ? {
    ...layer,
    surfaces: diagram.surfaces(source, layer),
  } : lost.size === 0 ? layer : {
    ...layer,
    numbers: Object.fromEntries(Object.entries(layer.numbers).filter(([, n]) => !lost.has(n.cellId))),
  };
  const answer = retainMarks(retained.answer, state.puzzle.answer);
  const puzzle = problem === retained.problem && answer === retained.answer ? retained : { ...retained, problem, answer };
  // A room, axis clue or rule parameter may share a key with a deleted
  // annotation. Only the surviving drawing records can keep a selection.
  const drawings = [puzzle.problem, puzzle.answer].flatMap(layer => [
    layer.surfaces, layer.vertexSurfaces, layer.lines, layer.edges, layer.walls, layer.lineGroups,
    layer.numbers, layer.symbols, layer.cages, layer.specials, layer.boxLines,
  ]);
  return { grid, topology, puzzle,
    trialStack: state.trialStack.map(layer => retainMarks(state.useTopology
      ? retainTopologyElements(layer, before, topology) : gridTriangle ? retainGridTriangleElements(layer, before, topology, state.grid, grid) : retainVertexNotes(layer), layer)),
    selectedElements: state.selectedElements.filter(id => drawings.some(records => records && Object.hasOwn(records, id))),
    hoverCell: state.hoverCell !== null && full.cells.has(state.hoverCell) ? state.hoverCell : null,
    cursorCell: state.cursorCell !== null && full.cells.has(state.cursorCell) ? state.cursorCell : null,
    // This UI selection uses row/column rather than identity and must be reset.
    numberSelection: null,
  };
}

function requiresCorrespondence(state: PuzzleStore) {
  const { grid, puzzle, trialStack } = state;
  return Boolean(grid.mergedCells?.length || grid.splitLines?.length || grid.sculptOperations?.length ||
    grid.disabledCells?.length || grid.voidCells?.length || grid.outboardCells?.length ||
    puzzle.solutionArea?.cells.length || Object.keys(puzzle.multicolorSurfaces ?? {}).length ||
    [puzzle.problem, puzzle.answer, ...trialStack].some(layer =>
      Object.values(layer).some(collection => collection && Object.keys(collection).length)));
}

function geometryEditingState(state: PuzzleStore) {
  const { puzzle, trialStack, trialStage, selectedElements, hoverCell, cursorCell, numberSelection } = state;
  return { puzzle, trialStack, trialStage, selectedElements, hoverCell, cursorCell, numberSelection };
}

// Geometry operations are immutable. Keep matching grid/topology snapshots so
// undo never restores configuration while leaving a different rendered board.
function recordGeometryEdit(state: PuzzleStore, result: Partial<PuzzleStore>, description: string): Partial<PuzzleStore> {
  if (result === state || !result.grid) return result === state ? {} : result;
  const modeChanged = result.useTopology !== undefined && result.useTopology !== state.useTopology;
  if (JSON.stringify(result.grid) !== JSON.stringify(state.grid) || (result.topology !== undefined && result.topology !== state.topology) ||
      modeChanged) {
    state.historyManager.addAction({
      type: 'EDIT_GRID_GEOMETRY', description,
      before: { grid: state.grid, topology: state.topology, useTopology: state.useTopology,
        ...(modeChanged && { topologyPreset: state.topologyPreset, topologyIntensity: state.topologyIntensity }),
        ...(result.puzzle !== undefined && result.puzzle !== state.puzzle && { editingState: geometryEditingState(state) }) },
      after: { grid: result.grid, topology: result.topology ?? state.topology, useTopology: result.useTopology ?? state.useTopology,
        ...(modeChanged && { topologyPreset: result.topologyPreset ?? state.topologyPreset, topologyIntensity: result.topologyIntensity ?? state.topologyIntensity }),
        ...(result.puzzle !== undefined && result.puzzle !== state.puzzle && { editingState: geometryEditingState({ ...state, ...result }) }) },
    });
  }
  return result;
}

export const createGridSlice: SliceCreator<GridSlice> = (set, get) => ({
  grid: { ...DEFAULT_GRID },
  gridChangeBlocked: false,
  dismissGridWarning: () => set({ gridChangeBlocked: false }),

  setGrid: (gridUpdate) =>
    set((state) => {
      if (Object.keys(gridUpdate).length === 1 && Object.prototype.hasOwnProperty.call(gridUpdate, 'sculptOperations') && !gridUpdate.sculptOperations?.length) {
        return recordGeometryEdit(state, clearSculptOperations(state), 'Clear sculpt operations');
      }
      const newGrid = normalizeTriangleColumns({ ...state.grid, ...gridUpdate }, state.useTopology);
      if (state.currentSchemaId === null && state.workspaceBounds &&
          (!fitsBoard(state.workspaceBounds, newGrid) || !countFits(state.workspaceCount, state.puzzle.problem.ruleParameters, newGrid) ||
            (state.workspaceSheets && !resizedSheets(state.workspaceSheets, state.puzzle.problem.ruleParameters?.sheets, state.grid.rows, newGrid.rows)) ||
            (state.workspaceList && !validList(state.workspaceList, state.puzzle.problem.ruleParameters?.list, newGrid.rows * newGrid.cols)) ||
            !stepsFit(state, newGrid))) return state;
      if (state.currentSchemaId === null && state.workspacePartition) {
        const style = partitionStyle(state.workspacePartition, newGrid.rows, newGrid.cols);
        if (!style || newGrid.gridType !== 'square') return state;
        Object.assign(newGrid, style);
      }
      if (Object.keys(gridUpdate).length === 1 && Object.prototype.hasOwnProperty.call(gridUpdate, 'mergedCells')) {
        return recordGeometryEdit(state, setMergedCellGroups(state, gridUpdate.mergedCells), 'Edit cell merges');
      }
      const extentEdit = editGridExtent(state, newGrid);
      if (!extentEdit && state.currentSchemaId === null && state.workspaceSheets && state.grid.rows !== newGrid.rows) return state;
      if (extentEdit?.gridChangeBlocked) return { gridChangeBlocked: true, previewTopology: null, previewGrid: null, previewState: null };
      if (extentEdit) return { ...recordGeometryEdit(state, extentEdit, 'Resize board'), gridChangeBlocked: false };
      if (state.topology && isIsometricExtentChange(state.grid, newGrid)) return {};
      const forceTopology = newGrid.gridType === 'penrose_P3';
      const nextUseTopology = forceTopology ? true : state.useTopology;
      const changedTopologyKeys = Object.keys(gridUpdate).filter(key => TOPOLOGY_KEYS.has(key)
        && JSON.stringify(newGrid[key as keyof GridConfig]) !== JSON.stringify(state.grid[key as keyof GridConfig]));
      const appliedPreset = state.topology?.appliedPreset;
      const presetChanged = nextUseTopology && appliedPreset && (appliedPreset.preset !== state.topologyPreset || appliedPreset.intensity !== state.topologyIntensity);
      const hasTopologyChange = changedTopologyKeys.length > 0
        || (presetChanged && Object.keys(gridUpdate).some(key => TOPOLOGY_KEYS.has(key)));
      const hasLayoutChange = (changedTopologyKeys.length > 0 || (presetChanged && Object.keys(gridUpdate).some(key => TOPOLOGY_KEYS.has(key))))
        && changedTopologyKeys.every(key => key === 'cellSize' || key === 'outerPadding');
      const hasExclusionChange = ['voidCells', 'disabledCells', 'outboardCells']
        .some(key => Object.prototype.hasOwnProperty.call(gridUpdate, key));

      let newTopology = state.topology;
      if (hasLayoutChange && state.topology) {
        const base = prepareExclusionBase(state.topology, state.grid, nextUseTopology ? state.topologyPreset : 'square', state.topologyIntensity);
        newTopology = scaleTopologyLayout(base, state.grid, newGrid);
        if (presetChanged) newTopology = applyTopologyPreset(newTopology, { preset: state.topologyPreset, intensity: state.topologyIntensity });
        if (hasExclusionChange || !nextUseTopology) newTopology = nextUseTopology
          ? applyCellExclusions(newTopology, newGrid) : applyGridCellExclusions(newTopology, newGrid);
      } else if (hasTopologyChange) {
        if (state.topology?.editBase || requiresCorrespondence(state)) return {
          gridChangeBlocked: true, previewTopology: null, previewGrid: null, previewState: null,
        };
        const base = nextUseTopology ? gridConfigToTopology(newGrid) : createGridReferenceTopology(newGrid);
        newTopology = nextUseTopology ? applyTopologyPreset(base, {
          preset: state.topologyPreset,
          intensity: state.topologyIntensity,
        }) : base;
      }
      if (hasTopologyChange && !hasLayoutChange) {
        // The retained geometry paths above handle supported edits. A new
        // tiling cannot adopt data just because its generator reused keys.
        // Replacing an empty tiling ends every level. Neither side of
        // the edit can resume a trial owned by the old board.
        if (state.trialStage) state.historyManager.finishTrial(true, true);
        return recordGeometryEdit({ ...state, trialStack: [], trialStage: 0 }, {
          grid: newGrid, topology: newTopology, useTopology: nextUseTopology,
          puzzle: { ...state.puzzle }, cursorCell: null, hoverCell: null, numberSelection: null,
          selectedElements: [], annotationSelection: null, highlightedLineIds: [], drawingLineIds: [],
          trialStage: 0, trialStack: [], gridChangeBlocked: false,
        }, 'Replace empty grid');
      }
      if (!hasTopologyChange && hasExclusionChange && state.topology) {
        const base = prepareExclusionBase(state.topology, state.grid, nextUseTopology ? state.topologyPreset : 'square', state.topologyIntensity);
        newTopology = nextUseTopology ? applyCellExclusions(base, newGrid) : applyGridCellExclusions(base, newGrid);
      }
      const result = {
        grid: newGrid,
        topology: newTopology,
        puzzle: state.puzzle,
        ...(forceTopology ? { useTopology: true } : {}),
      };
      return hasLayoutChange || (hasExclusionChange && !hasTopologyChange)
        ? recordGeometryEdit(state, result, hasLayoutChange ? 'Change board layout' : 'Change cell exclusions') : result;
    }),

  setBoardRotation: (angle) => set((state) => {
    if (!Number.isFinite(angle)) return {};
    const before = normalizeBoardRotation(state.grid.boardRotation);
    const after = normalizeBoardRotation(angle);
    if (before === after) return {};
    state.historyManager.addAction({ type: 'SET_BOARD_ROTATION', before, after });
    return { grid: { ...state.grid, boardRotation: after } };
  }),

  // Topology mode
  useTopology: true,
  setUseTopology: (useTopology) => {
    const state = get();
    if (state.useTopology === useTopology) return { ok: true };
    let result: Partial<PuzzleStore>;
    try {
      result = migrateReferenceMode(state, useTopology);
    } catch (error) {
      return { ok: false, reason: error instanceof Error ? error.message : 'Reference migration failed.' };
    }
    state.historyManager.endGroup();
    set(recordGeometryEdit(state, result, 'Change reference mode'));
    return { ok: true };
  },

  topology: createDefaultTopology(),

  updateTopology: () => {
    const state = get();
    if (state.topology) {
      const base = prepareExclusionBase(state.topology, state.grid, state.useTopology ? state.topologyPreset : 'square', state.topologyIntensity);
      set({ topology: state.useTopology ? applyCellExclusions(base, state.grid) : applyGridCellExclusions(base, state.grid) });
    } else if (state.useTopology) {
      get().applyTopologyPreset();
    }
  },

  // Topology preset
  topologyPreset: 'square' as TopologyPreset,
  topologyIntensity: 0.5,
  setTopologyPreset: (preset) => set({ topologyPreset: preset }),
  setTopologyIntensity: (intensity) => set({ topologyIntensity: intensity }),

  applyTopologyPreset: () => {
    const state = get();
    const base = state.topology ?? gridConfigToTopology(state.grid);
    const topology = applyTopologyPreset(base, { preset: state.topologyPreset, intensity: state.topologyIntensity });
    set(recordGeometryEdit(state, { grid: state.grid, topology }, 'Change board deformation'));
  },

  // Preview topology
  previewTopology: null,
  previewGrid: null,
  previewState: null,

  setPreviewGrid: (config) => {
    if (config === null) {
      set({ previewTopology: null, previewGrid: null, previewState: null });
    } else {
      const state = get();
      const previewGridConfig: GridConfig = normalizeTriangleColumns({
        ...state.grid,
        gridType: config.gridType,
        rows: config.rows,
        cols: config.cols,
        cellSize: config.cellSize ?? state.grid.cellSize,
        ...(config.level !== undefined && { level: config.level }),
        ...(config.isometricFaces !== undefined && { isometricFaces: config.isometricFaces }),
        ...(config.isometricView !== undefined && { isometricView: config.isometricView }),
      }, state.useTopology);
      const appliedPreset = state.topology?.appliedPreset;
      const presetChanged = appliedPreset && (appliedPreset.preset !== state.topologyPreset || appliedPreset.intensity !== state.topologyIntensity);
      const layoutOnly = Object.entries(previewGridConfig).every(([key, value]) =>
        key === 'cellSize' || key === 'outerPadding'
        || JSON.stringify(value) === JSON.stringify(state.grid[key as keyof GridConfig]));
      const extentEdit = editGridExtent(state, previewGridConfig);
      const extentPreview = extentEdit?.topology;
      const layout = layoutOnly && state.topology ? scaleTopologyLayout(state.topology, state.grid, previewGridConfig) : null;
      if (extentEdit?.gridChangeBlocked || (!extentPreview && !layout && requiresCorrespondence(state))) {
        // Keep the requested configuration as the unsupported-preview signal.
        // The renderer only adopts it together with a verified graph.
        set({ previewTopology: null, previewGrid: previewGridConfig, previewState: null });
        return;
      }
      const previewTopo = extentPreview ?? (layout
        ? (presetChanged ? applyTopologyPreset(layout, { preset: state.topologyPreset, intensity: state.topologyIntensity }) : layout)
        : state.topology?.editBase || (state.topology && isIsometricExtentChange(state.grid, previewGridConfig)) ? null : applyTopologyPreset(gridConfigToTopology(previewGridConfig), {
            preset: state.topologyPreset,
            intensity: state.topologyIntensity,
          }));
      set({ previewTopology: previewTopo, previewGrid: extentEdit?.grid ?? previewGridConfig,
        previewState: previewTopo ? {
          source: { grid: state.grid, topology: state.topology, puzzle: state.puzzle, trialStack: state.trialStack, useTopology: state.useTopology,
            topologyPreset: state.topologyPreset, topologyIntensity: state.topologyIntensity },
          puzzle: extentEdit?.puzzle ?? state.puzzle,
          trialStack: extentEdit?.trialStack ?? state.trialStack,
          useTopology: previewGridConfig.gridType === 'penrose_P3' || state.useTopology,
        } : null,
      });
    }
  },

  // Show adjacency lines
  showAdjacency: false,
  setShowAdjacency: (show) => set({ showAdjacency: show }),

  // Cell enabled/disabled operations (delegated to cellOperations module)
  toggleCellDisabled: (cellId) =>
    set((state) => recordGeometryEdit(state, toggleCellDisabled(state, cellId), 'Toggle cell exclusion')),

  setCellDisabled: (cellId, disabled) =>
    set((state) => {
      const result = setCellDisabled(state, cellId, disabled);
      return recordGeometryEdit(state, result, disabled ? 'Exclude cell' : 'Restore cell');
    }),

  // Sculpt mode
  sculptMode: 'rotate' as 'rotate' | 'cut',
  setSculptMode: (mode: 'rotate' | 'cut') => set({ sculptMode: mode }),

  // Sculpt operations (delegated to sculptOperations module)
  sculptRotateCluster: (vertexId: string) =>
    set((state) => {
      const result = sculptRotateCluster(state, vertexId);
      return recordGeometryEdit(state, result, 'Rotate isometric cluster');
    }),

  sculptCutCluster: (vertexId: string) =>
    set((state) => {
      const result = sculptCutCluster(state, vertexId);
      return recordGeometryEdit(state, result, 'Cut isometric cluster');
    }),

  // Merge/unmerge cells (delegated to cellOperations module)
  mergeCells: (cellIds) =>
    set((state) => recordGeometryEdit(state, mergeCells(state, cellIds), 'Merge cells')),

  unmergeCells: (cellIds) =>
    set((state) => {
      const result = unmergeCells(state, cellIds);
      return recordGeometryEdit(state, result, 'Unmerge cells');
    }),

  // Split lines (delegated to cellOperations module)
  addSplitLine: (cellId, startVertexId, endVertexId) =>
    set((state) => {
      const result = addSplitLine(state, cellId, startVertexId, endVertexId);
      return recordGeometryEdit(state, result, 'Split cell');
    }),

  removeSplitLine: (cellId) =>
    set((state) => {
      const result = removeSplitLine(state, cellId);
      return recordGeometryEdit(state, result, 'Remove cell split');
    }),

  clearSplitLines: () =>
    set((state) => {
      const result = clearSplitLines(state);
      return recordGeometryEdit(state, result, 'Clear cell splits');
    }),

  // Resizing and editing settings share the same scoped transition, trial
  // snapshots and history. Never classify endpoints using their spelling.
  resizeGrid: (changes) => get().setGrid(changes),
});

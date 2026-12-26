import { divisionProfile, fillProfile, terrainProfile } from '../../constraints/inputProfile';
import { hasFace, workspaceFace } from '../../constraints/helpers/faceMesh.js';
import { lattice } from '../../constraints/helpers/lattice';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { usePuzzleStore, usePuzzleStoreApi } from '../../store/puzzleStoreContext';
import { resolveLinePoints } from '../../utils/lineReferences';
import { createGridReferenceMaps } from '../../utils/referenceModeMigration';
import { prepareExclusionBase } from '../../utils/topology/legacyExclusions';
import { normalizeMulticolorSlots } from '../../utils/multicolor';
import type { Point, PuzzleState, SurfaceElement } from '../../types';
import { getVertexSurfaceRegion, usesVertexSurface, resolveSurfaceVertex } from '../../utils/vertexSurfaces';
import { resolveCell, resolveVertex } from '../../utils/pointResolver';
import { getEditableDataLayer } from '../../utils/editPolicy';
import { findDirectionalNumberByCellId } from '../../utils/numberEntries';

/**
 * Check if a cell has a directional number (Yajilin arrow+number)
 */
function cellHasDirectionalClue(
  cellId: string,
  puzzle: PuzzleState,
): boolean {
  return Boolean(findDirectionalNumberByCellId(puzzle.problem.numbers, cellId));
}

/**
 * Hook providing surface-related tool handlers
 */
export function useSurfaceToolHandler() {
  const {
    grid,
    currentSchemaId,
    showConstraintLayer,
    toolSettings,
    activeLayer,
    isPlayerMode,
    workspaceWallColors,
    addSurface,
    addVertexSurface,
    removeVertexSurface,
    removeSurface,
    puzzle,
    setMulticolorSurface,
    removeMulticolorSurface,
    toggleSolutionAreaCell,
    setCellDisabled,
    updateTopology,
    useTopology,
    topology,
    topologyPreset,
    topologyIntensity,
  } = usePuzzleStore();

  const editableLayer = getEditableDataLayer(activeLayer, isPlayerMode);

  // Helper to find cell ID considering topology mode
  const findCellId = useCallback((point: Point, options?: { allowOutboard?: boolean }): string | null => {
    const cell = resolveCell(point, { grid, useTopology, topology }, { allowOutboard: options?.allowOutboard });
    return cell ? cell.cellId : null;
  }, [grid, useTopology, topology]);

  // Refs for tracking fill modes during drag
  const processedCellsRef = useRef<Set<string>>(new Set());
  const surfaceFillModeRef = useRef<'fill' | 'erase' | null>(null);
  const gridFillModeRef = useRef<'disable' | 'enable' | null>(null);
  const shadedInStroke = useRef(new Set<string>());
  // The active store can retain a graph while editing Grid references.
  // Translate explicitly before consulting graph adjacency in that mode.
  const toGraph = useMemo(() => {
    if (useTopology || !topology || toolSettings.inputConstraint !== 'noAdjacent') return null;
    try {
      return createGridReferenceMaps(grid, topology).cell;
    } catch {
      return null;
    }
  }, [grid, topology, useTopology, toolSettings.inputConstraint]);

  const canShade = useCallback((cellId: string) => {
    // In Yajisan Kazusan a black cell cancels the count on that arrow.
    if (fillProfile(currentSchemaId)?.clue !== 'arrowShade' && cellHasDirectionalClue(cellId, puzzle)) return false;
    const context = { grid, topology, useTopology };
    if (Object.values(puzzle.answer.lines).some(line =>
      resolveLinePoints(line, context)?.some(point => point.type === 'cell' && point.id === cellId))) return false;
    const key = useTopology ? cellId : toGraph?.get(cellId);
    const cell = key === undefined ? null : topology?.cells.get(key);
    if (!cell || cell.adjacentCells.some(id => shadedInStroke.current.has(id))) return false;
    shadedInStroke.current.add(cell.id);
    return true;
  }, [grid, puzzle, topology, useTopology, toGraph, currentSchemaId]);

  const resetSurfaceFillModes = useCallback(() => {
    processedCellsRef.current.clear();
    surfaceFillModeRef.current = null;
    gridFillModeRef.current = null;
    shadedInStroke.current.clear();
  }, []);

  const store = usePuzzleStoreApi();
  useEffect(() => store.subscribe((next, previous) => {
    // Excluding cells edits the grid while the same pointer is down.
    const editingGrid = next.activeLayer === 'grid' && previous.activeLayer === 'grid';
    if (next.activeLayer !== previous.activeLayer || next.isPlayerMode !== previous.isPlayerMode ||
        next.currentSchemaId !== previous.currentSchemaId || next.showConstraintLayer !== previous.showConstraintLayer ||
        next.useTopology !== previous.useTopology || next.toolSettings.currentTool !== previous.toolSettings.currentTool ||
        next.toolSettings.surfaceTarget !== previous.toolSettings.surfaceTarget ||
        (!editingGrid && (next.grid !== previous.grid || next.topology !== previous.topology))) {
      resetSurfaceFillModes();
    }
  }), [store, resetSurfaceFillModes]);

  const applySurface = useCallback(
    (target: { point: Point } | { cellId: string }, isRightClick: boolean, isShiftKey: boolean = false) => {
      if (!editableLayer) return;
      const vertexMode = usesVertexSurface(toolSettings);
      const vertexTopology = topology;
      if (vertexMode && !vertexTopology) return;
      if ('cellId' in target && vertexMode) return;
      const cellId = 'cellId' in target ? target.cellId : vertexMode
        ? resolveVertex(target.point, { grid, useTopology: true, topology: vertexTopology }, { maxDistance: grid.cellSize * 0.75 })?.id
        : findCellId(target.point);
      if (!cellId) return;
      if (vertexMode && !getVertexSurfaceRegion(vertexTopology!, cellId)) return;
      const removeCurrentSurface = vertexMode ? removeVertexSurface : removeSurface;
      const addCurrentSurface = ({ cellId, ...element }: Omit<SurfaceElement, 'id'>) => vertexMode
        ? addVertexSurface({ ...element, vertexId: cellId }) : addSurface({ ...element, cellId });

      // Determine display mode based on current tool
      const isDotTool = toolSettings.currentTool === 'surface-dot' ||
        (workspaceWallColors && editableLayer === 'answer' && isRightClick);
      const displayMode = isDotTool ? 'dot' : 'fill';

      // Skip if this cell was already processed during this drag
      if (processedCellsRef.current.has(cellId)) {
        return;
      }

      const dataLayer = editableLayer;
      const layerData = puzzle[dataLayer];

      // Determine which color to use
      // A terrain or chocolate clue has one defined color. Right-click erases it
      // instead of introducing a secondary color from a previous tool.
      const clearBackground = isRightClick && editableLayer === 'problem' && showConstraintLayer &&
        (!!terrainProfile(currentSchemaId) || divisionProfile(currentSchemaId) === 'chocolate');
      const colorToUse = isRightClick && !clearBackground ? toolSettings.secondaryColor : toolSettings.color;

      // Old files omit displayMode for ordinary fills.
      const existingSurface = Object.values(vertexMode ? layerData.vertexSurfaces ?? {} : layerData.surfaces).find(
        (s) => ('vertexId' in s ? vertexTopology && resolveSurfaceVertex(s, vertexTopology) : s.cellId) === cellId
      );
      const matches = existingSurface && existingSurface.color === colorToUse &&
        (existingSurface.displayMode ?? 'fill') === displayMode;

      // The first target fixes the operation for the entire drag. A different
      // kind of mark must survive an erase pass, even if the color is equal.
      surfaceFillModeRef.current ??= isShiftKey || clearBackground || matches ? 'erase' : 'fill';
      if (!vertexMode && !isDotTool && toolSettings.inputConstraint === 'noAdjacent' &&
          surfaceFillModeRef.current === 'fill' && !canShade(cellId)) return;
      processedCellsRef.current.add(cellId);

      if (surfaceFillModeRef.current === 'erase') {
        if (existingSurface && (isShiftKey || clearBackground || matches)) removeCurrentSurface(existingSurface.id);
        return;
      }
      if (matches) return;
      // A fixed cell can reject a new mark. Keep the old one in that case.
      const added = addCurrentSurface({ cellId, color: colorToUse, layer: dataLayer, displayMode });
      if (added && existingSurface) removeCurrentSurface(existingSurface.id);
    },
    [
      addVertexSurface, removeVertexSurface, grid, puzzle, editableLayer, toolSettings, workspaceWallColors,
      currentSchemaId, showConstraintLayer,
      addSurface, removeSurface, findCellId, canShade, topology,
    ]
  );

  const handleSurfaceTool = useCallback((point: Point, right: boolean, shift = false) => {
    applySurface({ point }, right, shift);
  }, [applySurface]);

  // Polygon views resolve hits in their own geometry. Recheck the live
  // board, kind and target before using the shared drag/erase behavior.
  const handleFaceSurface = useCallback((cellId: string, right: boolean, shift = false) => {
    const state = store.getState(), format = workspaceFace(state);
    if (state.currentSchemaId !== null || state.activeLayer !== 'answer' || state.isSolverMode ||
        state.topology !== topology || state.grid !== grid || state.useTopology !== useTopology ||
        !format) return;
    const board = lattice({ ...state, referenceMode: useTopology ? 'topology' : 'grid' });
    if (hasFace(format, board, cellId)) applySurface({ cellId }, right, shift);
  }, [applySurface, grid, topology, store, useTopology]);

  /**
   * Topology that still contains the excluded cells.
   *
   * A void cell is dropped from the live topology, so the hole it leaves behind has no
   * click target and the cell could never be re-enabled individually - clearing every
   * exclusion was the only way back. The exclude tool resolves against this variant so
   * the hole stays clickable. Outboard exclusions are unaffected: those cells remain in
   * the live topology.
   */
  const topologyWithExcluded = useMemo(() => {
    if (!useTopology || !topology) return null;
    const prepared = prepareExclusionBase(topology, grid, topologyPreset, topologyIntensity);
    return prepared.exclusionBase ?? prepared;
  }, [grid, useTopology, topology, topologyPreset, topologyIntensity]);

  const findCellIdForExclude = useCallback((point: Point): string | null => {
    const cell = resolveCell(
      point,
      { grid, useTopology, topology: topologyWithExcluded ?? topology },
      { allowOutboard: true }
    );
    return cell ? cell.cellId : null;
  }, [grid, useTopology, topology, topologyWithExcluded]);

  const handleGridTool = useCallback(
    (point: Point, isRightClick: boolean, isShiftKey: boolean = false) => {
      const cellId = findCellIdForExclude(point);
      if (!cellId) return;

      // Skip if this cell was already processed during this drag
      if (processedCellsRef.current.has(cellId)) {
        return;
      }
      processedCellsRef.current.add(cellId);

      // Check if cell is currently disabled (either void or outboard)
      const voidCells = grid.voidCells || [];
      const outboardCells = grid.outboardCells || [];
      const legacyDisabled = grid.disabledCells || [];
      const isCurrentlyDisabled = voidCells.includes(cellId) || outboardCells.includes(cellId) || legacyDisabled.includes(cellId);

      // Determine fill mode on first cell of drag
      if (gridFillModeRef.current === null) {
        if (isShiftKey || isRightClick) {
          // Shift or right click always means enable
          gridFillModeRef.current = 'enable';
        } else if (isCurrentlyDisabled) {
          // First cell is disabled -> enable mode
          gridFillModeRef.current = 'enable';
        } else {
          // First cell is enabled -> disable mode
          gridFillModeRef.current = 'disable';
        }
      }

      // Apply visibility immediately; surviving nodes retain their IDs.
      if (gridFillModeRef.current === 'disable') {
        if (!isCurrentlyDisabled) {
          setCellDisabled(cellId, true, true);
        }
      } else {
        if (isCurrentlyDisabled) {
          setCellDisabled(cellId, false, true);
        }
      }
    },
    [grid, setCellDisabled, findCellIdForExclude]
  );

  // Finish grid tool operation and regenerate topology if needed
  const finishGridTool = useCallback(() => {
    if (useTopology && processedCellsRef.current.size > 0) {
      updateTopology();
    }
  }, [useTopology, updateTopology]);

  // Handle multicolor surface tool
  const handleMulticolorSurfaceTool = useCallback(
    (point: Point, isRightClick: boolean) => {
      if (!editableLayer) return;
      const cellId = findCellId(point);
      if (!cellId) return;

      if (isRightClick) {
        // Right-click removes multicolor surface
        removeMulticolorSurface(cellId);
      } else {
        // Left-click adds/updates multicolor surface with current colors
        const colors = normalizeMulticolorSlots(toolSettings.multicolorSlots);
        const pattern = toolSettings.multicolorPattern || 'cross';
        const customColors = toolSettings.multicolorCustomColors || [];
        setMulticolorSurface(cellId, colors, pattern, customColors);
      }
    },
    [toolSettings.multicolorSlots, toolSettings.multicolorPattern, toolSettings.multicolorCustomColors, setMulticolorSurface, removeMulticolorSurface, findCellId, editableLayer]
  );

  // Handle solution area tool
  const handleSolutionAreaTool = useCallback(
    (point: Point) => {
      if (!editableLayer) return;
      const cellId = findCellId(point);
      if (!cellId) return;

      // Toggle cell in solution area
      toggleSolutionAreaCell(cellId);
    },
    [toggleSolutionAreaCell, findCellId, editableLayer]
  );

  // Handle surface cycle tool (auto mode: none -> shade -> unshade -> none)
  // colorOverride allows direct color specification without relying on async state updates
  const handleSurfaceCycleTool = useCallback(
    (point: Point, isRightClick: boolean, colorOverride?: { color?: string; secondaryColor?: string }) => {
      if (!editableLayer) return;
      const cellId = findCellId(point);
      if (!cellId) return;

      // Skip if this cell was already processed during this drag
      if (processedCellsRef.current.has(cellId)) {
        return;
      }

      const dataLayer = editableLayer;
      const layerData = puzzle[dataLayer];

      // Use color override if provided, otherwise fall back to toolSettings
      const shadeColor = colorOverride?.color ?? toolSettings.color; // black/shade
      const unshadeColor = colorOverride?.secondaryColor ?? toolSettings.secondaryColor; // green/unshade

      // Find existing surface
      const existingSurface = Object.values(layerData.surfaces).find(
        (s) => s.cellId === cellId
      );

      const willShade = isRightClick ? existingSurface?.displayMode === 'dot' : !existingSurface;
      if (toolSettings.inputConstraint === 'noAdjacent' && willShade && !canShade(cellId)) return;
      processedCellsRef.current.add(cellId);

      if (isRightClick) {
        // Right click: reverse cycle (none -> unshade -> shade -> none)
        if (!existingSurface) {
          // none -> unshade (displayed as dot)
          addSurface({ cellId, color: unshadeColor, layer: dataLayer, displayMode: 'dot' });
        } else if (existingSurface.displayMode === 'dot') {
          // unshade (dot) -> shade
          removeSurface(existingSurface.id);
          addSurface({ cellId, color: shadeColor, layer: dataLayer, displayMode: 'fill' });
        } else {
          // shade -> none
          removeSurface(existingSurface.id);
        }
      } else {
        // Left click: forward cycle (none -> shade -> unshade -> none)
        if (!existingSurface) {
          // none -> shade
          addSurface({ cellId, color: shadeColor, layer: dataLayer, displayMode: 'fill' });
        } else if (existingSurface.displayMode !== 'dot') {
          // shade -> unshade (displayed as dot)
          removeSurface(existingSurface.id);
          addSurface({ cellId, color: unshadeColor, layer: dataLayer, displayMode: 'dot' });
        } else {
          // unshade (dot) -> none
          removeSurface(existingSurface.id);
        }
      }
    },
    [puzzle, editableLayer, toolSettings.color, toolSettings.secondaryColor, toolSettings.inputConstraint, addSurface, removeSurface, findCellId, canShade]
  );

  return {
    handleSurfaceTool, handleFaceSurface,
    handleGridTool,
    finishGridTool,
    handleMulticolorSurfaceTool,
    handleSolutionAreaTool,
    handleSurfaceCycleTool,
    resetSurfaceFillModes,
  };
}

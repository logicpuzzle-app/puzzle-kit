import { numberedLineProfile, divisionProfile, roomLoopProfile, terrainProfile } from '../../constraints/inputProfile';
import { useCallback, useEffect, useRef } from 'react';
import { usePuzzleStore, usePuzzleStoreApi } from '../../store/puzzleStoreContext';
import {
  getEdgeBetweenVertices,
  getEdgeBetweenCells,
} from '../../utils/gridTopology';
import { findLineByReferences, sameBoardPoint, resolveBoardPoint, type BoardPointRef } from '../../utils/lineReferences';
import {
  isInteriorEdge,
  determineFillMode,
  determineSegmentAction,
  determineLineAction,
  pointDistance,
  executeLineAction,
  FREEHAND_MIN_DISTANCE,
} from '../../utils/lineUtils';
import { useGridPointUtils } from '../useGridPointUtils';
import type { Point, LineTargetType, LineElement, LineDirection } from '../../types';
import { resolveEdge, resolveVertexClue } from '../../utils/pointResolver';
import { snapVertices } from '../../utils/gridPath';
import { generateId } from '../../utils/idGenerator';
import { getEditableDataLayer } from '../../utils/editPolicy';

interface UseLineToolHandlerOptions {
  drawStartPoint: string | null;
  setDrawStartPoint: (point: string | null) => void;
  drawStartPosition: Point | null;
  setDrawStartPosition: (position: Point | null) => void;
  currentStrokeId: string | null;
  setCurrentStrokeId: (id: string | null) => void;
}

/**
 * Hook providing line-related tool handlers
 */
export function useLineToolHandler({
  drawStartPoint,
  setDrawStartPoint,
  setDrawStartPosition,
  currentStrokeId,
  setCurrentStrokeId,
}: UseLineToolHandlerOptions) {
  const {
    grid,
    toolSettings,
    activeLayer,
    isPlayerMode,
    addLine,
    removeLine,
    workspaceBorders,
    currentSchemaId,
    puzzle,
    useTopology,
    topology,
    setHighlightedLineIds,
    setDrawingLineIds,
    addLineGroup,
    addLinesToGroup,
  } = usePuzzleStore();

  const { findNearestGridPoint, getInterpolatedPointPath } = useGridPointUtils(grid);
  const editableLayer = getEditableDataLayer(activeLayer, isPlayerMode);

  const store = usePuzzleStoreApi();
  const startReference = useRef<BoardPointRef | null>(null);
  const freehand = useRef<{ id: string; position: Point; drawn: boolean } | null>(null);
  useEffect(() => { if (drawStartPoint === null) startReference.current = null; }, [drawStartPoint]);
  useEffect(() => { if (currentStrokeId === null) freehand.current = null; }, [currentStrokeId]);

  // Pointer samples may arrive in the same render. Resolve at the time of the event.
  const rememberPoint = useCallback((point: BoardPointRef) => {
    startReference.current = point;
    setDrawStartPoint(point.id);
  }, [setDrawStartPoint]);
  const resolveStart = useCallback(() => {
    const start = startReference.current;
    const state = store.getState();
    if (!start || state.grid !== grid || state.topology !== topology || state.useTopology !== useTopology ||
      getEditableDataLayer(state.activeLayer, state.isPlayerMode) !== editableLayer) return null;
    return resolveBoardPoint(start.id, start.type, state);
  }, [store, grid, topology, useTopology, editableLayer]);

  const findExistingLine = useCallback((lines: Record<string, LineElement>, candidate: Pick<LineElement, 'lineTarget' | 'edgeId' | 'from' | 'to' | 'fromType' | 'toType'>) =>
    findLineByReferences(lines, candidate, { grid, useTopology, topology }), [grid, useTopology, topology]);

  const scope = currentSchemaId === null && editableLayer ? workspaceBorders?.[editableLayer] : undefined;
  const interior = currentSchemaId === 'pencils' || currentSchemaId === 'balloon' || scope === 'interior' || !!divisionProfile(currentSchemaId) ||
    (editableLayer === 'problem' && (currentSchemaId === 'curvedata' || !!roomLoopProfile(currentSchemaId) || terrainProfile(currentSchemaId) === 'barns' || !!toolSettings.boundaryClue));
  const frameEndpoints = interior || scope === 'all' || numberedLineProfile(currentSchemaId) === 'litherslink';

  // Helper to find vertex ID considering topology mode
  const findVertexId = useCallback((point: Point): string | null => {
    // Both dividers and vertex loops can start on either half of a frame
    // stroke. Only the latter may follow the perimeter.
    if (frameEndpoints)
      return resolveVertexClue(point, { grid, useTopology, topology })?.id ?? null;
    const vertex = findNearestGridPoint(point, ['vertex'], false, {
      maxDistance: grid.cellSize * 0.85,
    });
    return vertex ? vertex.id : null;
  }, [findNearestGridPoint, grid, useTopology, topology, frameEndpoints]);

  // Helper to find edge ID considering topology mode
  const findEdgeId = useCallback((point: Point): string | null => {
    const edge = resolveEdge(
      point,
      { grid, useTopology, topology },
      { maxDistance: grid.cellSize * 0.3 }
    );
    return edge ? edge.id : null;
  }, [grid, useTopology, topology]);

  // Ref for tracking line fill mode during drag
  const lineFillModeRef = useRef<'draw' | 'erase' | null>(null);

  // Ref for accumulating added line IDs during a single drag operation
  const addedLineIdsRef = useRef<string[]>([]);

  const clearDrag = useCallback(() => {
    startReference.current = null;
    freehand.current = null;
    lineFillModeRef.current = null;
    if (addedLineIdsRef.current.length) {
      addedLineIdsRef.current = [];
      setDrawingLineIds([]);
    }
  }, [setDrawingLineIds]);

  useEffect(() => {
    const unsubscribe = store.subscribe((next, prev) => {
      if (next.grid !== prev.grid || next.topology !== prev.topology || next.useTopology !== prev.useTopology ||
        next.activeLayer !== prev.activeLayer || next.isPlayerMode !== prev.isPlayerMode ||
        next.toolSettings.currentTool !== prev.toolSettings.currentTool ||
        next.toolSettings.lineDirections !== prev.toolSettings.lineDirections ||
        next.toolSettings.lineGridPoints !== prev.toolSettings.lineGridPoints) clearDrag();
    });
    return () => { unsubscribe(); clearDrag(); };
  }, [store, clearDrag]);

  // Helper to add a line ID and update drawing preview in store
  const addDrawingLineId = useCallback((id: string) => {
    addedLineIdsRef.current.push(id);
    setDrawingLineIds([...addedLineIdsRef.current]);
  }, [setDrawingLineIds]);

  // Reset line fill mode (call on mouse down/touch start)
  // Note: addedLineIdsRef is reset in finalizeLineSelection, not here,
  // because RESET_FILL_MODES is called before CLEAR_DRAW_STATE in the state machine
  const resetLineFillMode = useCallback(() => {
    lineFillModeRef.current = null;
  }, []);

  // Finalize line selection (call on mouse up/touch end)
  // Also resets addedLineIdsRef for the next drag operation
  // If directed lines were added, automatically create/extend a line group
  const finalizeLineSelection = useCallback(() => {
    const current = store.getState();
    const layer = getEditableDataLayer(current.activeLayer, current.isPlayerMode);
    const ids = addedLineIdsRef.current;
    clearDrag();
    if (!layer || layer !== editableLayer || !ids.length) return;
    const layerData = current.puzzle[layer];
    const addedIds = [...new Set(ids)].filter(id => Object.hasOwn(layerData.lines, id));
    if (addedIds.length > 0) {
      setHighlightedLineIds(addedIds);
      // In Evolmino each side carries its own direction. The complete
      // arrow is determined by incidence even after separate drags.
      if (current.currentSchemaId === 'evolmino') return;
      const lineGroups = layerData.lineGroups || {};

      // Filter to only directed (arrow) lines that were added
      const directedLineIds = addedIds.filter(id => {
        const line = layerData.lines[id];
        return line && line.directed && !line.isFree;
      });

      if (directedLineIds.length > 0) {
        const existingGroupWithAddedLine = Object.values(lineGroups).find(
          group => group.groupType === 'arrow' && group.lineIds.some(id => directedLineIds.includes(id))
        );

        if (existingGroupWithAddedLine) {
          // Add new lines to existing group
          const newLineIds = directedLineIds.filter(id => !existingGroupWithAddedLine.lineIds.includes(id));
          if (newLineIds.length > 0) {
            addLinesToGroup(existingGroupWithAddedLine.id, newLineIds);
          }
        } else if (directedLineIds.length >= 2) {
          // Create new group with all directed lines from this drag
          addLineGroup(directedLineIds, 'arrow');
        }
      }
    }
  }, [store, clearDrag, setHighlightedLineIds, editableLayer, addLineGroup, addLinesToGroup]);

  const drawPath = useCallback((from: BoardPointRef, path: BoardPointRef[], target: LineTargetType, color: string, shift: boolean, straight = false) => {
    if (!editableLayer) return;
    const lines = store.getState().puzzle[editableLayer].lines;
    const clue = target === 'edge' && editableLayer === 'problem' ? toolSettings.boundaryClue : undefined;
    const ink = clue ?? color;
    const match = (line?: LineElement) => line ? (clue ? line.boundaryClue ?? 'untyped' : line.color) : null;
    const segment = (a: BoardPointRef, b: BoardPointRef) => ({
      ...(clue && { boundaryClue: clue }),
      from: a.id, to: b.id, fromType: a.type, toType: b.type, lineTarget: target,
      edgeId: useTopology && topology
        ? a.type === 'cell' && b.type === 'cell' ? getEdgeBetweenCells(topology, a.id, b.id) ?? undefined
        : target === 'edge' && a.type === 'vertex' && b.type === 'vertex' ? getEdgeBetweenVertices(topology, a.id, b.id) ?? undefined : undefined
        : undefined,
    });
    let previous = from;
    const segments = path.map(next => { const result = segment(previous, next); previous = next; return result; });
    if (target === 'edge' && interior && !segments.every(data => isInteriorEdge(data.from, data.to, { grid, useTopology, topology }))) return;
    if (!straight && lineFillModeRef.current === null) {
      const allExisting = segments.every(data => match(findExistingLine(lines, data)) === ink);
      lineFillModeRef.current = allExisting ? 'erase' : determineFillMode(shift, match(findExistingLine(lines, segments[0])), ink);
    }
    for (const data of segments) {
      const existing = findExistingLine(lines, data);
      const action = straight ? determineLineAction(shift, match(existing), ink)
        : determineSegmentAction(lineFillModeRef.current!, shift, match(existing), ink);
      const id = executeLineAction(action, addLine, removeLine, existing?.id, {
        ...data, style: toolSettings.lineStyle, thickness: toolSettings.lineThickness,
        color, layer: editableLayer, directed: toolSettings.lineDirected,
        arrowDirection: toolSettings.lineDirected ? toolSettings.lineArrowDirection || 'forward' : undefined,
      });
      if (id) addDrawingLineId(id);
    }
  }, [editableLayer, store, grid, useTopology, topology, findExistingLine, addLine, removeLine, toolSettings, addDrawingLineId, interior]);

  const handleLineTool = useCallback(
    (point: Point, isStart: boolean, isRightClick: boolean = false, isShiftKey: boolean = false, ending = false) => {
      if (!editableLayer) return;
      const allowedGridPoints = toolSettings.lineGridPoints || ['cell'];
      const allowedDirections = toolSettings.lineDirections || ['orthogonal'];
      const halfMode = toolSettings.lineHalfMode || false;
      const isFreehandMode = allowedDirections.includes('freehand');
      const isStraightMode = allowedDirections.includes('straight');
      const colorToUse = isRightClick ? toolSettings.secondaryColor : toolSettings.color;

      if (isStart) clearDrag();
      const resolvedStart = isStart ? null : resolveStart();

      // Freehand mode - use raw SVG coordinates without grid snap
      if (isFreehandMode) {
        if (isStart) {
          // Generate a new stroke ID for this drawing session
          const newStrokeId = 'stroke-' + Date.now() + '-' + generateId('x');
          freehand.current = { id: newStrokeId, position: point, drawn: false };
          setCurrentStrokeId(newStrokeId);
          setDrawStartPoint(null);
          setDrawStartPosition(point);
        } else if (freehand.current) {
          const { id, position, drawn } = freehand.current;
          // Sample during movement but retain the end of a real stroke.
          // A tap or a repeat of the final position adds no extra segment.
          const distance = pointDistance(point, position);
          if (!Number.isFinite(distance) || distance === 0 ||
            (!(ending && drawn) && distance < FREEHAND_MIN_DISTANCE)) return;

          if (!isShiftKey) {
            // Add freehand line segment with stroke ID
            const added = addLine({
              from: 'freehand',
              to: 'freehand',
              style: toolSettings.lineStyle,
              thickness: toolSettings.lineThickness,
              color: colorToUse,
              layer: editableLayer,
              directed: toolSettings.lineDirected,
              arrowDirection: toolSettings.lineArrowDirection,
              isFree: true,
              fromX: position.x,
              fromY: position.y,
              toX: point.x,
              toY: point.y,
              strokeId: id,
            });
            if (!added) return;
          }

          freehand.current = { id, position: point, drawn: drawn || !isShiftKey };
          setDrawStartPosition(point);
        }
        return;
      }

      // Straight mode - single straight line from mouse down to mouse up
      if (isStraightMode) {
        const gridPoint = findNearestGridPoint(point, allowedGridPoints, halfMode);
        if (!gridPoint) return;

        if (isStart) {
          // Store starting point
          rememberPoint(gridPoint);
          setDrawStartPosition(gridPoint.position);
        }
        return;
      }

      // Grid-snapped line mode (orthogonal/diagonal with interpolation)
      const gridPoint = findNearestGridPoint(point, allowedGridPoints, halfMode);
      if (!gridPoint) return;

      if (isStart) {
        rememberPoint(gridPoint);
        setDrawStartPosition(gridPoint.position);
      } else if (resolvedStart && !sameBoardPoint(resolvedStart, gridPoint)) {
        const path = getInterpolatedPointPath(resolvedStart, gridPoint, allowedDirections, halfMode);
        if (!path?.length) return;
        drawPath(resolvedStart, path, 'cell', colorToUse, isShiftKey);
        rememberPoint(gridPoint);
        setDrawStartPosition(gridPoint.position);
      }
    },
    [
      editableLayer, toolSettings, addLine, findNearestGridPoint, getInterpolatedPointPath,
      rememberPoint, resolveStart, drawPath, clearDrag, setDrawStartPoint, setDrawStartPosition, setCurrentStrokeId,
    ]
  );

  const handleEdgeTool = useCallback(
    (point: Point, isStart: boolean, isRightClick: boolean = false, isShiftKey: boolean = false) => {
      if (!editableLayer) return;
      if (isStart) clearDrag();
      const state = store.getState();
      if (state.currentSchemaId === 'kouchoku' || state.currentSchemaId === null && state.workspaceGeometry === 'marked-pairs') return;
      const resolvedStart = isStart ? null : resolveStart();
      const vertexId = findVertexId(point);
      if (!vertexId) return;

      const colorToUse = isRightClick ? toolSettings.secondaryColor : toolSettings.color;
      const allowedDirections = (toolSettings.lineDirections || ['orthogonal']).filter(
        (dir) => dir === 'orthogonal' || dir === 'diagonal'
      );
      const effectiveDirections: LineDirection[] = allowedDirections.length > 0 ? allowedDirections : ['orthogonal'];

      const vertex = { id: vertexId, type: 'vertex' as const };
      if (isStart) {
        rememberPoint(vertex);
      } else if (resolvedStart && !sameBoardPoint(resolvedStart, vertex)) {
        const path = getInterpolatedPointPath(resolvedStart, vertex, effectiveDirections, false)
          ?? (useTopology ? null : snapVertices(grid, resolvedStart, vertex, point, effectiveDirections));
        if (path?.length) drawPath(resolvedStart, path, 'edge', colorToUse, isShiftKey);
        rememberPoint(path?.at(-1) ?? vertex);
      }
    },
    [
      grid, editableLayer, useTopology, getInterpolatedPointPath, rememberPoint, resolveStart,
      drawPath, toolSettings, findVertexId, clearDrag, store,
    ]
  );

  const handleWallTool = useCallback(
    (point: Point, isRightClick: boolean, isShiftKey: boolean = false) => {
      if (!editableLayer) return;
      const edgeId = findEdgeId(point);
      if (!edgeId) return;

      const colorToUse = isRightClick ? toolSettings.secondaryColor : toolSettings.color;
      const dataLayer = editableLayer;
      const layerData = puzzle[dataLayer];

      // Look in unified lines collection for existing element
      const existing = findExistingLine(layerData.lines, {
        lineTarget: 'wall',
        edgeId,
      });

      const existingColor = existing?.color ?? null;
      if (lineFillModeRef.current === null) {
        lineFillModeRef.current = determineFillMode(isShiftKey, existingColor, colorToUse);
      }
      const action = determineSegmentAction(
        lineFillModeRef.current,
        isShiftKey,
        existingColor,
        colorToUse
      );

      // Use addLine with lineTarget='wall' for new unified representation
      const addedId = executeLineAction(
        action,
        addLine,
        removeLine,
        existing?.id,
        {
          edgeId,
          lineTarget: 'wall' as LineTargetType,
          style: toolSettings.lineStyle,
          thickness: toolSettings.lineThickness,
          color: colorToUse,
          layer: editableLayer,
          directed: toolSettings.lineDirected,
          arrowDirection: toolSettings.lineArrowDirection,
        }
      );

      // Accumulate added line ID for selection on drag end
      if (addedId) {
        addDrawingLineId(addedId);
      }
    },
    [puzzle, editableLayer, toolSettings, addLine, addDrawingLineId, removeLine, findEdgeId, findExistingLine]
  );

  // Handle straight line completion on mouse up
  const handleStraightLineEnd = useCallback(
    (point: Point, isRightClick: boolean, isShiftKey: boolean) => {
      if (!editableLayer) return;
      const allowedGridPoints = toolSettings.lineGridPoints || ['cell'];
      const halfMode = toolSettings.lineHalfMode || false;
      const colorToUse = isRightClick ? toolSettings.secondaryColor : toolSettings.color;

      const gridPoint = findNearestGridPoint(point, allowedGridPoints, halfMode);
      const resolvedStart = resolveStart();
      if (!gridPoint || !resolvedStart || sameBoardPoint(resolvedStart, gridPoint)) return;
      drawPath(resolvedStart, [gridPoint], 'cell', colorToUse, isShiftKey, true);
      finalizeLineSelection();
    },
    [editableLayer, toolSettings, findNearestGridPoint, finalizeLineSelection, resolveStart, drawPath]
  );

  return {
    handleLineTool,
    handleEdgeTool,
    handleWallTool,
    handleStraightLineEnd,
    resetLineFillMode,
    finalizeLineSelection,
    cancelLineSelection: clearDrag,
  };
}

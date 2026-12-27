/**
 * useTouchHandlers - Hook for handling pointer (touch/pen) events on canvas
 */

import { useCallback, useMemo, useRef } from 'react';
import { usePuzzleStore, usePuzzleStoreApi } from '../store/puzzleStoreContext';
import type { PuzzleStore } from '../store/slices/types';
import { getEditableDataLayer } from '../utils/editPolicy';
import { resolveCellSelection } from '../utils/cellSelection';
import { usesVertexSurface } from '../utils/vertexSurfaces';
import { useCellFinder } from './useCellFinder';
import { useCanvasPoint } from './useCanvasPoint';
import { shouldAllowOutboardForTool } from '../utils/outboardPolicy';
import { createToolDispatchers, type ToolDispatchHandlers } from './toolDispatchers';
import type { DirectionalNumberGesture } from './useDirectionalNumberGesture';
import type { Point } from '../types';
import type { TextClickInfo } from '../types/canvasInput';

interface SurfaceTap {
  board: PuzzleStore;
  cellId: string;
}

// Painting happens on pointer down. Keep the cell actually edited (including an
// erase or color replacement), without dispatching a second stroke or hit test.
function paintedCell(before: PuzzleStore, after: PuzzleStore): SurfaceTap | undefined {
  const { currentTool } = before.toolSettings;
  if (currentTool !== 'surface-fill' && currentTool !== 'surface-dot') return;
  if (usesVertexSurface(before.toolSettings) || before.documentToken !== after.documentToken) return;
  const layer = getEditableDataLayer(before.activeLayer, before.isPlayerMode);
  if (!layer) return;
  const previous = before.puzzle[layer].surfaces, current = after.puzzle[layer].surfaces;
  if (previous === current) return;
  const changed = new Set<string>();
  for (const mark of Object.values(previous)) if (current[mark.id] !== mark) changed.add(mark.cellId);
  for (const mark of Object.values(current)) if (previous[mark.id] !== mark) changed.add(mark.cellId);
  if (changed.size !== 1) return;
  const [cellId] = changed;
  return { board: after, cellId };
}

function selectPaintedCell({ board, cellId }: SurfaceTap, state: PuzzleStore) {
  if (board.documentToken !== state.documentToken || board.puzzle !== state.puzzle ||
      board.grid !== state.grid || board.topology !== state.topology || board.useTopology !== state.useTopology ||
      board.activeLayer !== state.activeLayer || board.isPlayerMode !== state.isPlayerMode ||
      board.toolSettings.currentTool !== state.toolSettings.currentTool || usesVertexSurface(state.toolSettings) ||
      state.canvas.panMode || !resolveCellSelection(state, { cellId })) return;
  state.setCursorCell(cellId);
}

interface TouchState {
  isPinching: boolean;
  isPanning: boolean;
  initialPinchDistance: number;
  initialZoom: number;
  lastTouchPoint: Point | null;
  touchStartTime: number;
  tapPoint: Point | null;
  initialTouchCount: number;
  /** Whether a drag occurred during this touch sequence */
  isDragging: boolean;
  directional: boolean;
}

interface PointerInfo {
  clientX: number;
  clientY: number;
  startX: number;
  startY: number;
  surfaceTap?: SurfaceTap;
}

const idleTouch: Readonly<TouchState> = {
  isPinching: false,
  isPanning: false,
  initialPinchDistance: 0,
  initialZoom: 1,
  lastTouchPoint: null,
  touchStartTime: 0,
  tapPoint: null,
  initialTouchCount: 0,
  isDragging: false,
  directional: false,
};

interface UseTouchHandlersOptions {
  svgRef: React.RefObject<SVGSVGElement | null>;
  allowMultiTouchPanZoom?: boolean;
  onTextClick?: (info: TextClickInfo) => void;
  gridHandlers?: {
    down: (point: Point) => void;
    move: (point: Point) => void;
    up: (point: Point) => void;
    cancel: () => void;
  };
  toolHandlers: ToolDispatchHandlers & {
    handleStraightLineEnd: (point: Point, isRightClick: boolean, isShiftKey: boolean) => void;
    resetFillModes: () => void;
    finalizeLineSelection: () => void;
    cancelLineSelection: () => void;
    handleNumberTool?: (point: Point, isRightClick: boolean, options?: { cellId?: string }) => void;
    handleTextTool?: (point: Point, isRightClick: boolean) => TextClickInfo | null;
  };
  directionalGesture?: DirectionalNumberGesture;
  drawStartPoint: string | null;
  setDrawStartPoint: (point: string | null) => void;
  setDrawStartPosition: (point: Point | null) => void;
  setCurrentStrokeId: (id: string | null) => void;
  setSpecialPath: (path: string[]) => void;
}

// Helper functions
const getPinchDistance = (points: PointerInfo[]): number => {
  if (points.length < 2) return 0;
  const dx = points[0].clientX - points[1].clientX;
  const dy = points[0].clientY - points[1].clientY;
  return Math.sqrt(dx * dx + dy * dy);
};

const getPinchCenter = (points: PointerInfo[]): Point => {
  if (points.length < 2) {
    return { x: points[0].clientX, y: points[0].clientY };
  }
  return {
    x: (points[0].clientX + points[1].clientX) / 2,
    y: (points[0].clientY + points[1].clientY) / 2,
  };
};

export function useTouchHandlers({
  svgRef,
  allowMultiTouchPanZoom = true,
  onTextClick,
  gridHandlers,
  toolHandlers,
  directionalGesture,
  setDrawStartPoint,
  setDrawStartPosition,
  setCurrentStrokeId,
  setSpecialPath,
}: UseTouchHandlersOptions) {
  const {
    canvas,
    toolSettings,
    setCanvasState,
    setPan,
    startHistoryGroup,
    endHistoryGroup,
    grid,
    activeLayer,
    setNumberSelection,
  } = usePuzzleStore();
  const store = usePuzzleStoreApi();
  const { findCellAtPoint } = useCellFinder();

  const touchStateRef = useRef<TouchState>({ ...idleTouch });
  const activePointersRef = useRef<Map<number, PointerInfo>>(new Map());
  const resetTouches = useCallback(() => {
    const svg = svgRef.current;
    const pointers = activePointersRef.current;
    for (const id of pointers.keys()) {
      if (svg?.hasPointerCapture?.(id)) svg.releasePointerCapture(id);
    }
    pointers.clear();
    touchStateRef.current = { ...idleTouch };
  }, [svgRef]);

  const getCanvasPoint = useCanvasPoint({
    svgRef,
    zoom: canvas.zoom,
    panX: canvas.panX,
    panY: canvas.panY,
    exportPaddingLeft: grid.exportPaddingLeft ?? 0,
    exportPaddingTop: grid.exportPaddingTop ?? 0,
  });

  const {
    handleSurfaceTool,
    handleSurfaceCycleTool,
    handleLineTool,
    handleEdgeTool,
    handleWallTool,
    handleSymbolTool,
    handleSpecialTool,
    handleCageTool,
    handleBoxLineTool,
    handleMulticolorSurfaceTool,
    handleSolutionAreaTool,
    handleStraightLineEnd,
    resetFillModes,
    finalizeLineSelection,
    cancelLineSelection,
    handleNumberTool,
    handleTextTool,
  } = toolHandlers;

  const toolDispatchers = useMemo(() => createToolDispatchers({
    handleSurfaceTool,
    handleSurfaceCycleTool,
    handleLineTool,
    handleEdgeTool,
    handleWallTool,
    handleSymbolTool,
    handleSpecialTool,
    handleCageTool,
    handleBoxLineTool,
    handleMulticolorSurfaceTool,
    handleSolutionAreaTool,
  }), [
    handleSurfaceTool,
    handleSurfaceCycleTool,
    handleLineTool,
    handleEdgeTool,
    handleWallTool,
    handleSymbolTool,
    handleSpecialTool,
    handleCageTool,
    handleBoxLineTool,
    handleMulticolorSurfaceTool,
    handleSolutionAreaTool,
  ]);

  // Pointer start handler (touch/pen only)
  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse') return;
      if (e.cancelable) {
        e.preventDefault();
      }
      const touchState = touchStateRef.current;
      const pointers = activePointersRef.current;
      if (pointers.has(e.pointerId)) return;
      const pointer: PointerInfo = { clientX: e.clientX, clientY: e.clientY, startX: e.clientX, startY: e.clientY };
      pointers.set(e.pointerId, pointer);
      e.currentTarget.setPointerCapture(e.pointerId);
      const points = Array.from(pointers.values());

      if (points.length === 1) touchState.touchStartTime = Date.now();
      touchState.initialTouchCount = Math.max(touchState.initialTouchCount, points.length);

      if (points.length >= 2) {
        // Switching to a multi-finger gesture abandons pending shape previews,
        // while incremental edits remain in the current undo group.
        gridHandlers?.cancel();
        directionalGesture?.cancel();
        setSpecialPath([]);
        setDrawStartPoint(null);
        setDrawStartPosition(null);
        setCurrentStrokeId(null);
        setCanvasState({ isDrawing: false, isDragging: allowMultiTouchPanZoom });
        if (!allowMultiTouchPanZoom) {
          touchState.isPinching = false;
          touchState.lastTouchPoint = null;
          return;
        }
        touchState.isPinching = true;
        touchState.initialPinchDistance = getPinchDistance(points);
        touchState.initialZoom = store.getState().canvas.zoom;
        touchState.lastTouchPoint = getPinchCenter(points);
        return;
      }

      if (points.length === 1) {
        touchState.isPinching = false;
        touchState.lastTouchPoint = { x: points[0].clientX, y: points[0].clientY };

        const point = getCanvasPoint(points[0].clientX, points[0].clientY);
        const tool = toolSettings.currentTool;
        touchState.tapPoint = point;

        resetFillModes();
        touchState.isDragging = false;
        touchState.isPanning = canvas.panMode;
        if (touchState.isPanning) {
          setCanvasState({ isDragging: true, isDrawing: false });
          return;
        }
        startHistoryGroup();
        setCanvasState({ isDrawing: true });

        touchState.directional = directionalGesture?.begin(point, false, false) ?? false;
        if (touchState.directional) return;
        if (activeLayer === 'grid') {
          gridHandlers?.down(point);
        } else {
          const before = store.getState();
          toolDispatchers.dispatchStart(tool, point, false, false);
          pointer.surfaceTap = paintedCell(before, store.getState());
        }
      }
    },
    [
      allowMultiTouchPanZoom,
      store,
      setDrawStartPoint,
      setDrawStartPosition,
      setCurrentStrokeId,
      setSpecialPath,
      canvas.panMode,
      activeLayer,
      gridHandlers,
      directionalGesture,
      getCanvasPoint,
      toolSettings.currentTool,
      setCanvasState,
      toolDispatchers,
      startHistoryGroup,
      resetFillModes,
    ]
  );

  const handleTapInput = useCallback((
    point: Point
  ) => {
    const tool = toolSettings.currentTool;

    if (tool.startsWith('number')) {
      const cellInfo = findCellAtPoint(point, {
        allowOutboard: shouldAllowOutboardForTool(tool, activeLayer),
      });
      if (cellInfo) {
        setNumberSelection({ cellId: cellInfo.cellId });
      }
      if ((toolSettings.numberInputMode ?? 'number') !== 'number') {
        return;
      }
      handleNumberTool?.(point, false);
      return;
    }

    if (tool.startsWith('text')) {
      const result = handleTextTool?.(point, false);
      if (result) onTextClick?.(result);
      return;
    }

    return;
  }, [
    activeLayer,
    findCellAtPoint,
    handleNumberTool,
    handleTextTool,
    setNumberSelection,
    onTextClick,
    toolSettings.currentTool,
    toolSettings.numberInputMode,
  ]);

  // Pointer move handler (touch/pen only)
  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse') return;
      if (e.cancelable) {
        e.preventDefault();
      }
      const touchState = touchStateRef.current;
      const pointers = activePointersRef.current;
      const previousPoint = pointers.get(e.pointerId);
      if (!previousPoint) return;
      if (touchState.initialTouchCount >= 2 &&
          Math.hypot(e.clientX - previousPoint.startX, e.clientY - previousPoint.startY) > 0.5) {
        touchState.isDragging = true;
      }
      pointers.set(e.pointerId, { ...previousPoint, clientX: e.clientX, clientY: e.clientY });
      const points = Array.from(pointers.values());

      if (touchState.initialTouchCount >= 2 && !allowMultiTouchPanZoom) {
        return;
      }

      // Pointer events can arrive before React renders the preceding update.
      const currentCanvas = store.getState().canvas;
      if (points.length >= 2 && touchState.isPinching) {
        const currentDistance = getPinchDistance(points);
        const scale = touchState.initialPinchDistance > 0 ? currentDistance / touchState.initialPinchDistance : 1;
        const newZoom = Math.max(0.1, Math.min(5, touchState.initialZoom * scale));

        const center = getPinchCenter(points);
        if (touchState.lastTouchPoint) {
          // Keep the point under the previous midpoint under the new midpoint.
          // Both transforms use live store values, including clamped zoom. The
          // export padding is inside the scaled group, so it needs no extra shift.
          const rect = svgRef.current?.getBoundingClientRect();
          const previousX = touchState.lastTouchPoint.x - (rect?.left ?? 0);
          const previousY = touchState.lastTouchPoint.y - (rect?.top ?? 0);
          const ratio = newZoom / currentCanvas.zoom;
          setCanvasState({
            zoom: newZoom,
            panX: center.x - (rect?.left ?? 0) - (previousX - currentCanvas.panX) * ratio,
            panY: center.y - (rect?.top ?? 0) - (previousY - currentCanvas.panY) * ratio,
          });
        }

        touchState.lastTouchPoint = center;
      } else if (points.length === 1 && touchState.lastTouchPoint) {
        if (touchState.initialTouchCount >= 2 || touchState.isPanning || !currentCanvas.isDrawing) {
          const dx = points[0].clientX - touchState.lastTouchPoint.x;
          const dy = points[0].clientY - touchState.lastTouchPoint.y;
          setPan(currentCanvas.panX + dx, currentCanvas.panY + dy);
          touchState.lastTouchPoint = { x: points[0].clientX, y: points[0].clientY };
        } else {
          touchState.isDragging = true;
          const point = getCanvasPoint(points[0].clientX, points[0].clientY);
          const tool = toolSettings.currentTool;
          // Touch events always use isRightClick=false, isShiftKey=false
          const isRightClick = false;
          const isShiftKey = false;

          if (touchState.directional) {
            directionalGesture?.move(point);
          } else if (activeLayer === 'grid') {
            gridHandlers?.move(point);
          } else {
            toolDispatchers.dispatchMove(tool, point, isRightClick, isShiftKey);
          }

          touchState.lastTouchPoint = { x: points[0].clientX, y: points[0].clientY };
        }
      }
    },
    [
      store,
      svgRef,
      setCanvasState,
      activeLayer,
      gridHandlers,
      directionalGesture,
      setPan,
      getCanvasPoint,
      allowMultiTouchPanZoom,
      toolSettings.currentTool,
      toolDispatchers,
    ]
  );

  // Pointer end handler (touch/pen only)
  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse') return;
      if (e.cancelable) {
        e.preventDefault();
      }
      const touchState = touchStateRef.current;
      const touchDuration = Date.now() - touchState.touchStartTime;
      const initialTouches = touchState.initialTouchCount;
      const pointers = activePointersRef.current;
      const pointInfo = pointers.get(e.pointerId);
      if (!pointInfo) return;
      const cancelled = e.type === 'pointercancel';
      pointers.delete(e.pointerId);
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
      if (!cancelled && pointers.size > 0) {
        const remaining = Array.from(pointers.values());
        touchState.lastTouchPoint = getPinchCenter(remaining);
        touchState.isPinching = allowMultiTouchPanZoom && remaining.length >= 2;
        touchState.initialPinchDistance = getPinchDistance(remaining);
        touchState.initialZoom = store.getState().canvas.zoom;
        return;
      }
      const point = initialTouches >= 2 && touchState.tapPoint
        ? touchState.tapPoint : getCanvasPoint(pointInfo.clientX, pointInfo.clientY);

      // Cancellation is cleanup, never a tap or a free-segment commit. Exclusions
      // already applied during a drag still need their topology refreshed.
      if (touchState.directional) {
        if (cancelled || initialTouches !== 1 || touchState.isPanning) directionalGesture?.cancel();
        else directionalGesture?.finish(getCanvasPoint(e.clientX, e.clientY), touchDuration < 300 && !touchState.isDragging);
      } else if (activeLayer === 'grid' && !touchState.isPanning) {
        if (cancelled || initialTouches >= 2) gridHandlers?.cancel();
        else gridHandlers?.up(point);
      } else if (!cancelled && !touchState.isPanning) {
        // Multi-finger tap gestures
        if (touchDuration < 300 && !touchState.isDragging && initialTouches >= 2) {
          const tool = toolSettings.currentTool;
          const isSecondaryColor = initialTouches === 2;
          const isDeleteMode = initialTouches >= 3;

          resetFillModes();
          toolDispatchers.dispatchTap(tool, point, isSecondaryColor, isDeleteMode);
        }
        // Single-finger tap for selection or click-style input.
        else if (touchDuration < 300 && !touchState.isDragging && initialTouches === 1) {
          if (pointInfo.surfaceTap) selectPaintedCell(pointInfo.surfaceTap, store.getState());
          else handleTapInput(point);
        }
        // Long press for deletion
        else if (touchDuration > 500 && !touchState.isDragging && initialTouches === 1) {
          const tool = toolSettings.currentTool;

          toolDispatchers.dispatchLongPress(tool, point);
        }

        // Complete a single-finger stroke at the actual release point
        if (initialTouches === 1) {
          const tool = toolSettings.currentTool;
          if (tool.startsWith('line')) {
            const allowedDirections = toolSettings.lineDirections || ['orthogonal'];
            if (allowedDirections.includes('freehand') && store.getState().currentSchemaId === 'paint') {
              if (touchState.isDragging) handleLineTool(getCanvasPoint(e.clientX, e.clientY), false, false, false, true);
            } else if (allowedDirections.includes('straight')) {
              handleStraightLineEnd(point, false, false);
            }
          } else if (tool.startsWith('special-') && !(touchDuration > 500 && !touchState.isDragging)) {
            // Long press already deleted its target; do not create it again.
            toolDispatchers.dispatchEnd(tool, getCanvasPoint(e.clientX, e.clientY));
          }
        }
      }

      if (cancelled || initialTouches > 1 || touchState.isPanning) cancelLineSelection();
      else finalizeLineSelection();
      if (!touchState.isPanning) endHistoryGroup();
      resetTouches();
      resetFillModes();

      setCanvasState({ isDrawing: false, isDragging: false });
      setDrawStartPoint(null);
      setDrawStartPosition(null);
      setCurrentStrokeId(null);
      // Discard pending Special previews on cancellation, pan and completion,
      // including releases outside a cell where the tool cannot finalize.
      setSpecialPath([]);
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    },
    [
      handleTapInput,
      store,
      allowMultiTouchPanZoom,
      activeLayer,
      gridHandlers,
      directionalGesture,
      getCanvasPoint,
      toolSettings.currentTool,
      toolSettings.lineDirections,
      finalizeLineSelection,
      cancelLineSelection,
      handleLineTool,
      handleStraightLineEnd,
      setCanvasState,
      endHistoryGroup,
      resetTouches,
      resetFillModes,
      setDrawStartPoint,
      setDrawStartPosition,
      setCurrentStrokeId,
      setSpecialPath,
      toolDispatchers,
    ]
  );

  return {
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    touchStateRef,
    resetTouches,
  };
}

import { resolveSymbolSize } from '../../utils/symbolSize';
import { useCallback, useState, useRef, useEffect } from 'react';
import type { GridConfig, ToolSettings } from '../../types';
import type { GridTopology } from '../../utils/gridTopology';
import type { Point } from '../../types';
import { usePuzzleStoreApi } from '../../store/puzzleStoreContext';
import { calculateFlickDirection } from '../inputStrategies';

interface SymbolArrowFlickState {
  startCellId: string;
  startCellCenter: Point;
  startPoint: Point;
  rotation: number | null;
}

interface SymbolArrowInputOptions {
  grid: GridConfig;
  toolSettings: ToolSettings;
  useTopology: boolean;
  topology: GridTopology | null;
  setToolSettings: (updates: Partial<ToolSettings>) => void;
  setCursorCell: (cellId: string | null) => void;
  handleSymbolTool: (
    point: Point,
    isRightClick: boolean,
    isShiftKey: boolean,
    options?: {
      symbolTypeOverride?: string;
      inputMode?: 'add' | 'remove' | 'toggle';
      colorOverride?: string;
      symbolGridPointsOverride?: ('cell' | 'vertex' | 'edge')[];
      rotationOverride?: number;
    }
  ) => void;
}

export function useSymbolArrowInput({
  grid,
  toolSettings,
  useTopology,
  topology,
  setToolSettings,
  setCursorCell,
  handleSymbolTool,
}: SymbolArrowInputOptions) {
  const store = usePuzzleStoreApi();
  const pending = useRef<SymbolArrowFlickState | null>(null);
  const [preview, setPreview] = useState<SymbolArrowFlickState | null>(null);
  const resetSymbolArrow = useCallback(() => {
    pending.current = null;
    setPreview(null);
  }, []);

  useEffect(() => {
    const unsubscribe = store.subscribe((state, prev) => {
      if (!pending.current) return;
      const layer = state.activeLayer;
      if (((layer === 'problem' || layer === 'answer') && state.puzzle[layer].symbols !== prev.puzzle[layer].symbols) ||
          state.grid !== prev.grid || state.topology !== prev.topology || state.useTopology !== prev.useTopology ||
          state.previewTopology !== prev.previewTopology || state.activeLayer !== prev.activeLayer ||
          state.toolSettings.currentTool !== prev.toolSettings.currentTool ||
          state.toolSettings.overrideSymbolType !== prev.toolSettings.overrideSymbolType ||
          state.toolSettings.symbolGridPoints !== prev.toolSettings.symbolGridPoints ||
          state.isPlayerMode !== prev.isPlayerMode || state.canvas.panMode !== prev.canvas.panMode ||
          state.currentInputMode !== prev.currentInputMode || state.currentSchemaId !== prev.currentSchemaId) {
        resetSymbolArrow();
      }
    });
    return () => { unsubscribe(); pending.current = null; };
  }, [store, resetSymbolArrow]);

  const beginSymbolArrow = useCallback((
    point: Point,
    cellInfo: { cellId: string; row?: number; col?: number; center?: Point } | null,
    isRightButton: boolean,
    isShiftKey: boolean,
    getCellCenter: (row: number, col: number, gridConfig: GridConfig) => Point
  ): boolean => {
    if (!toolSettings.currentTool.startsWith('symbol-arrow')) {
      return false;
    }

    resetSymbolArrow();
    if (isRightButton) {
      handleSymbolTool(point, true, isShiftKey);
      return true;
    }

    if (!cellInfo) return true;

    const center =
      cellInfo.center ??
      (cellInfo.row !== undefined && cellInfo.col !== undefined
        ? getCellCenter(cellInfo.row, cellInfo.col, grid)
        : null);

    if (!center) return true;
    pending.current = {
      startCellId: cellInfo.cellId,
      startCellCenter: center,
      startPoint: point,
      rotation: null,
    };
    setCursorCell(cellInfo.cellId);
    return true;
  }, [grid, handleSymbolTool, setCursorCell, toolSettings.currentTool, resetSymbolArrow]);

  const updateSymbolArrow = useCallback((point: Point) => {
    if (!toolSettings.currentTool.startsWith('symbol-arrow')) {
      return;
    }

    const arrowFlick = pending.current;
    if (arrowFlick) {
      const dx = point.x - arrowFlick.startPoint.x;
      const dy = point.y - arrowFlick.startPoint.y;
      const threshold = grid.cellSize * 0.3;
      const { direction, angle } = calculateFlickDirection(
        dx,
        dy,
        threshold,
        arrowFlick.startCellId,
        useTopology ? topology : null
      );
      if (direction !== 0 || angle !== null) {
        let rotation: number | null = null;
        if (angle !== null) {
          rotation = (angle + 90) % 360;
        } else if (direction === 1) {
          rotation = 0;
        } else if (direction === 2) {
          rotation = 180;
        } else if (direction === 3) {
          rotation = 270;
        } else if (direction === 4) {
          rotation = 90;
        }
        if (rotation !== null && rotation !== arrowFlick.rotation) {
          const next = { ...arrowFlick, rotation };
          pending.current = next;
          setPreview(next);
          setToolSettings({ symbolRotation: rotation });
        }
      }
    }
  }, [grid.cellSize, setToolSettings, toolSettings.currentTool, topology, useTopology]);

  const finishSymbolArrow = useCallback(() => {
    const flick = pending.current;
    resetSymbolArrow();
    if (!flick || !toolSettings.currentTool.startsWith('symbol-arrow')) return;
    if (flick.rotation === null) {
      handleSymbolTool(flick.startCellCenter, false, false);
    } else {
      handleSymbolTool(flick.startCellCenter, false, false, { inputMode: 'add', rotationOverride: flick.rotation });
    }
  }, [handleSymbolTool, toolSettings.currentTool, resetSymbolArrow]);

  const symbolPreview = preview && preview.rotation !== null && toolSettings.currentTool.startsWith('symbol-arrow') ? {
    x: preview.startCellCenter.x,
    y: preview.startCellCenter.y,
    size: grid.cellSize * resolveSymbolSize(toolSettings.symbolSize),
    rotation: preview.rotation,
    color: toolSettings.color,
    symbolType: toolSettings.overrideSymbolType || toolSettings.currentTool.replace('symbol-', ''),
    directions: toolSettings.multiDirections,
    directionAngles: toolSettings.multiDirectionAngles,
  } : null;

  return {
    beginSymbolArrow,
    updateSymbolArrow,
    finishSymbolArrow,
    resetSymbolArrow,
    symbolPreview,
  };
}

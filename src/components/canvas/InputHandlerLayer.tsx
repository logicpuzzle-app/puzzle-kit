/**
 * InputHandlerLayer - Handles all user input events for the canvas
 *
 * This layer wraps the canvas and handles:
 * - Mouse events (click, drag, wheel)
 * - Touch events (tap, pinch, pan)
 * - Context menu
 * - Number/text tool dialogs
 * - Selection tool
 */

import { isRelationReading } from '../../constraints/helpers/relationMarks';
import { getVertexSurfaceRegion, usesVertexSurface } from '../../utils/vertexSurfaces';
import { getBoardLayout } from '../../utils/boardLayout';
import React, { useMemo, RefObject } from 'react';
import { usePuzzleStore } from '../../store/puzzleStoreContext';
import { useCanvasRenderState } from '../../hooks/useCanvasRenderState';
import { useCanvasInputRouter } from '../../hooks/useCanvasInputRouter';
import { useCellFinder } from '../../hooks/useCellFinder';
import { useSpecialPreview } from '../../hooks/useSpecialPreview';
import { useNumberKeyboard } from '../../hooks/useNumberKeyboard';
import { cellArea, cellCursor } from './cellArea';
import { getEdgeIndexById } from '../../utils/gridUtils';
import type { Point } from '../../types';
import type { NumberClickInfo, TextClickInfo } from '../../types/canvasInput';
import { getCellPolygon } from '../../utils/topology/queries';
import { CanvasCursors } from './CanvasCursors';
import { SpecialToolPreview } from './SpecialToolPreview';
import { getEdgeLineDrawInfo } from '../../utils/gridTopology';
export type { NumberClickInfo, TextClickInfo } from '../../types/canvasInput';

export interface InputHandlerLayerProps {
  /** Reference to the SVG canvas element */
  svgRef: RefObject<SVGSVGElement | null>;
  /** Allow multi-touch pan/zoom gestures */
  allowMultiTouchPanZoom?: boolean;
  /** Callback when number tool is clicked */
  onNumberClick?: (info: NumberClickInfo) => void; // unused for number tools (typing/selection only)
  /** Callback when text tool is clicked */
  onTextClick?: (info: TextClickInfo) => void;
  /** Children elements (the actual canvas content) */
  children: React.ReactNode;
}

// ========================================
// Component
// ========================================

export const InputHandlerLayer: React.FC<InputHandlerLayerProps> = ({
  svgRef,
  allowMultiTouchPanZoom,
  onNumberClick,
  onTextClick,
  children,
}) => {
  const {
    canvas,
    toolSettings,
    grid,
    hoverCell,
    cursorCell,
    numberSelection,
    useTopology,
    topology: storeTopology,
    previewTopology,
    previewGrid,
    gridEditMode,
    currentInputMode,
    activeLayer,
  } = useCanvasRenderState();

  // Excel-like keyboard input for number tools
  useNumberKeyboard();

  // Derived state: grid mode is when activeLayer is 'grid'
  const isGridMode = activeLayer === 'grid';

  // Use preview topology if available (for grid shape preview)
  const topology = previewTopology ?? storeTopology;
  const { contentTransform } = getBoardLayout(previewGrid ?? grid, topology, useTopology);

  // Unified cell finder hook
  const { resolveSelection } = useCellFinder();

  const {
    handleWheel,
    handleContextMenu,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerLeave,
    specialPath,
    lineHoverPoint,
    lineStartPoint,
    symbolHoverPoint,
    symbolHoverId,
    isSelecting,
    selectionRect,
    mergingCells,
    splitStartVertex,
    splitHoverVertex,
    sculptHover,
    getSculptHoverPolygons,
    symbolPreview,
  } = useCanvasInputRouter({ svgRef, allowMultiTouchPanZoom, onNumberClick, onTextClick });

  // Get cursor configuration from centralized cursor model
  const { getCssCursor, getOverlayConfig, currentSchemaId, workspaceSymbolReading, isSolverMode, isSolving } = usePuzzleStore();
  // A touch can leave the previous toolbar button focused, so it would consume Space.
  const focusCellInput = currentSchemaId === null && isRelationReading(workspaceSymbolReading) &&
    (activeLayer === 'problem' || activeLayer === 'answer' && workspaceSymbolReading === 'room-arrows') &&
    toolSettings.currentCategory === 'symbol' && !isSolverMode && !isSolving && !previewGrid && !canvas.panMode;
  const cursorClass = getCssCursor();
  const overlayConfig = getOverlayConfig();

  // Calculate hover cell position using overlay config
  const isLineTool = overlayConfig.showLineCursor;
  const isSymbolTool = overlayConfig.showSymbolCursor;

  const showSymbolEdgeLine = useMemo(() => {
    const points = toolSettings.symbolGridPoints || [];
    return points.includes('edge') && currentInputMode !== 'peke';
  }, [currentInputMode, toolSettings.symbolGridPoints]);

  const symbolHoverEdgeLine = useMemo(() => {
    if (!showSymbolEdgeLine) return null;
    if (!symbolHoverPoint || !symbolHoverId) return null;
    if (useTopology && topology) {
      const edgeInfo = getEdgeLineDrawInfo(topology, symbolHoverId);
      if (!edgeInfo) return null;
      return {
        x1: edgeInfo.startVertex.x,
        y1: edgeInfo.startVertex.y,
        x2: edgeInfo.endVertex.x,
        y2: edgeInfo.endVertex.y,
      };
    }
    const edgeIndex = getEdgeIndexById(symbolHoverId, grid);
    if (!edgeIndex) return null;
    const { cellSize, outerPadding } = grid;
    if (edgeIndex.type === 'h') {
      const x1 = outerPadding + edgeIndex.col * cellSize;
      const x2 = x1 + cellSize;
      const y = outerPadding + edgeIndex.row * cellSize;
      return { x1, y1: y, x2, y2: y };
    }
    const y1 = outerPadding + edgeIndex.row * cellSize;
    const y2 = y1 + cellSize;
    const x = outerPadding + edgeIndex.col * cellSize;
    return { x1: x, y1, x2: x, y2 };
  }, [grid, symbolHoverId, symbolHoverPoint, showSymbolEdgeLine, topology, useTopology]);

  const { polygon: hoverCellPolygon, rect: hoverCellRect } = useMemo(() => {
    const shown = overlayConfig.showCellCursor && (!previewTopology || isGridMode);
    return cellCursor(shown ? hoverCell : null, { grid, useTopology, topology });
  }, [hoverCell, grid, overlayConfig.showCellCursor, useTopology, topology, previewTopology, isGridMode]);

  const { polygon: cursorCellPolygon, rect: cursorCellRect } = useMemo(() =>
    cellCursor(overlayConfig.showCursorCellHighlight ? cursorCell : null, { grid, useTopology, topology }),
  [cursorCell, overlayConfig.showCursorCellHighlight, grid, useTopology, topology]);

  // Use special preview hook for thermo/arrow/cage/boxline tools
  const {
    specialToolType,
    specialPreviewCells,
    specialPreviewPoints,
  } = useSpecialPreview({ specialPath, hoverCell });

  // Calculate split mode preview (line between vertices)
  const splitPreview = useMemo(() => {
    if (!splitStartVertex || !topology) return null;

    const startVertex = topology.vertices.get(splitStartVertex);
    if (!startVertex) return null;

    const startPos = startVertex.position;
    let endPos: Point | null = null;

    if (splitHoverVertex) {
      const hoverVertex = topology.vertices.get(splitHoverVertex);
      if (hoverVertex) {
        endPos = hoverVertex.position;
      }
    }

    return {
      startPos,
      endPos,
      startVertexId: splitStartVertex,
      endVertexId: splitHoverVertex,
    };
  }, [splitStartVertex, splitHoverVertex, topology]);

  // Calculate split mode hover vertex position (for cursor display when not dragging)
  const splitHoverVertexPos = useMemo(() => {
    if (!isGridMode || gridEditMode !== 'split') return null;
    if (!splitHoverVertex || !topology) return null;

    const vertex = topology.vertices.get(splitHoverVertex);
    return vertex?.position ?? null;
  }, [isGridMode, gridEditMode, splitHoverVertex, topology]);

  // Calculate merging cells highlight polygons
  const mergingCellsPolygons = useMemo(() => {
    if (!mergingCells || mergingCells.length === 0) return [];
    if (!topology) return [];

    return mergingCells.map(cellId => {
      const vertices = getCellPolygon(topology, cellId);
      if (!vertices.length) return null;
      return { cellId, points: vertices.map(v => `${v.x},${v.y}`).join(' ') };
    }).filter((p): p is { cellId: string; points: string } => p !== null);
  }, [mergingCells, topology]);

  // Calculate sculpt mode hover polygons (3-cell cluster)
  const sculptHoverPolygons = useMemo(() => {
    if (!isGridMode || gridEditMode !== 'sculpt') return null;
    return getSculptHoverPolygons(sculptHover);
  }, [isGridMode, gridEditMode, sculptHover, getSculptHoverPolygons]);

  const cellCursorPath = useMemo(() => {
    const tool = toolSettings.currentTool;
    if (usesVertexSurface(toolSettings)) {
      return hoverCell && topology ? getVertexSurfaceRegion(topology, hoverCell)?.path ?? null : null;
    }
    if (!tool.startsWith('number')) return null;

    // Determine target cellId using unified finder
    let targetCellId: string | null = null;
    if (numberSelection) {
      targetCellId = resolveSelection(numberSelection);
    } else if (hoverCell) {
      targetCellId = hoverCell;
    }
    if (targetCellId === null) return null;
    const area = cellArea(targetCellId, { grid, useTopology, topology });
    if (!area) return null;
    if (area.polygon) return `M ${area.polygon.map(p => `${p.x} ${p.y}`).join(' L ')} Z`;
    const { x, y } = area.center;
    const half = grid.cellSize/2;
    return `M ${x-half} ${y-half} L ${x+half} ${y-half} L ${x+half} ${y+half} L ${x-half} ${y+half} Z`;
  }, [hoverCell, numberSelection, grid, toolSettings, useTopology, topology, resolveSelection]);

  return (
    <svg
      id="puzzle-canvas"
      ref={svgRef}
      className={`w-full h-full touch-none select-none ${cursorClass}`}
      onWheel={handleWheel}
      tabIndex={focusCellInput ? -1 : undefined}
      onPointerDownCapture={focusCellInput ? event => {
        if (event.isPrimary && event.button === 0) event.currentTarget.focus({ preventScroll: true });
      } : undefined}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      onContextMenu={handleContextMenu}
    >
      {children}
      {/* Special preview (thermo/arrow/cage/boxline) */}
      <SpecialToolPreview
        canvas={canvas}
        boardTransform={contentTransform}
        specialToolType={specialToolType}
        specialPreviewPoints={specialPreviewPoints}
        specialPreviewCells={specialPreviewCells}
        color={toolSettings.color}
      />
      {/* All cursor overlays */}
      <CanvasCursors
        canvas={canvas}
        boardTransform={contentTransform}
        hoverCellPolygon={hoverCellPolygon}
        hoverCellRect={hoverCellRect}
        cursorCellPolygon={cursorCellPolygon}
        cursorCellRect={cursorCellRect}
        lineStartPoint={lineStartPoint}
        lineHoverPoint={lineHoverPoint}
        isLineTool={isLineTool}
        isStraightMode={toolSettings.lineDirections?.includes('straight') ?? false}
        symbolHoverPoint={symbolHoverPoint}
        symbolHoverEdgeLine={symbolHoverEdgeLine}
        isSymbolTool={isSymbolTool}
        symbolPreview={symbolPreview}
        cellCursorPath={cellCursorPath}
        isSelecting={isSelecting}
        selectionRect={selectionRect}
        mergingCellsPolygons={mergingCellsPolygons}
        splitPreview={splitPreview}
        splitHoverVertexPos={splitHoverVertexPos}
        sculptHoverPolygons={sculptHoverPolygons}
      />
    </svg>
  );
};

export default InputHandlerLayer;

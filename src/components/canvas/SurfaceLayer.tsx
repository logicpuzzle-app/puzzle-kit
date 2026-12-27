import { resolveBoardPoint } from '../../utils/lineReferences';
import { fillPlacement } from '../../constraints/schemas/coloring';
import { FillPlacement } from './FillPlacement';
import { clueNumbers, fillProfile } from '../../constraints/inputProfile';
import { readRingInput } from '../../constraints/helpers/runValues';
import { hintDotOffset } from './ringHintLayout';
import { symbolSet } from '../../constraints/helpers/cellHints';
import { PointMarks } from './PointMarks';
import { VertexSurfaceLayer } from './VertexSurfaceLayer';
import React, { useMemo } from 'react';
import { useCanvasRenderState } from '../../hooks/useCanvasRenderState';
import { getCellCenter, getCellIndexById } from '../../utils/gridUtils';
import type { SurfaceElement, DataLayerType } from '../../types';
import type { TopologyVertex } from '../../utils/gridTopology';

interface SurfaceLayerProps {
  layer: DataLayerType;
}

// Dot display color (pzprjs style: gray)
const DOT_COLOR = 'gray';
// Dot size ratio relative to cell size (pzprjs: cw * 0.06)
const DOT_SIZE_RATIO = 0.06;

export const SurfaceLayer: React.FC<SurfaceLayerProps> = ({ layer }) => {
  const { grid, puzzle, showProblemLayer, showAnswerLayer, useTopology, topology,
    currentSchemaId, workspacePointCells, workspaceRing, workspaceFixedClues, workspaceSymbolReading, workspaceNumbers } = useCanvasRenderState();

  const pointsOnly = currentSchemaId === null && workspacePointCells;
  const surfacesData = puzzle[layer].surfaces;
  const { cellSize } = grid;

  const isVisible =
    (layer === 'problem' && showProblemLayer) ||
    (layer === 'answer' && showAnswerLayer);

  // The player can paint many cells without changing the problem.
  // Only lay out the clue marks again when their layer changes.
  const offsets = useMemo(() => {
    const result = new Map<string, [number, number]>();
    if (layer === 'answer' && currentSchemaId && showProblemLayer && clueNumbers(currentSchemaId)?.shadeable) {
      for (const clue of Object.values(puzzle.problem.numbers))
        if (clue.position === 'center') result.set(clue.cellId, [0, 0.36]);
    }
    if (layer === 'answer' && currentSchemaId === null && showProblemLayer) {
      if (workspaceSymbolReading && !symbolSet(workspaceSymbolReading).white) {
        for (const symbol of Object.values(puzzle.problem.symbols))
          if (symbol.pointType === 'cell') result.set(symbol.cellId, hintDotOffset(1));
      }
      if (workspaceNumbers?.problem?.shadeable) {
        for (const clue of Object.values(puzzle.problem.numbers))
          if (clue.position === 'center') result.set(clue.cellId, [0, 0.36]);
      } else if (workspaceRing && workspaceFixedClues !== 'all') {
        for (const clue of Object.values(puzzle.problem.numbers)) {
          if (clue.position !== 'center') continue;
          const count = readRingInput(clue.value, workspaceRing)?.length ?? 1;
          result.set(clue.cellId, hintDotOffset(count));
        }
      }
    }
    return result;
  }, [layer, currentSchemaId, workspaceRing, workspaceFixedClues, workspaceSymbolReading, workspaceNumbers,
    showProblemLayer, puzzle.problem.symbols, puzzle.problem.numbers]);

  const surfaces = useMemo(() => {
    if (!isVisible) return null;
    if (pointsOnly) return <PointMarks marks={layer === 'answer' ? surfacesData : undefined} />;
    const clue = layer === 'answer' ? fillProfile(currentSchemaId)?.clue : undefined;
    return Object.values(surfacesData).map((surface: SurfaceElement) => {
      // Check if this surface should be displayed as a dot
      const isDot = surface.displayMode === 'dot';
      if (!isDot && clue && fillPlacement(clue)) {
        const center = resolveBoardPoint(surface.cellId, 'cell', { grid, useTopology, topology })?.position;
        return center ? <FillPlacement key={surface.id} clue={clue} center={center} size={cellSize} /> : null;
      }
      const dotRadius = cellSize * DOT_SIZE_RATIO;
      const offset = isDot ? offsets.get(surface.cellId) : undefined;
      const dx = (offset?.[0] ?? 0) * cellSize, dy = (offset?.[1] ?? 0) * cellSize;

      // In topology mode, render as polygon or dot using vertex positions
      if (useTopology && topology) {
        const cell = topology.cells.get(surface.cellId);
        if (!cell) return null;

        // Keep the answer dot in its own cell.
        if (isDot) {
          // Calculate centroid of the cell
          const vertices = cell.boundaryVertices
            .map(vId => topology.vertices.get(vId))
            .filter((v): v is TopologyVertex => v !== undefined);

          if (vertices.length === 0) return null;

          const centroid = vertices.reduce(
            (acc, v) => ({ x: acc.x + v.position.x, y: acc.y + v.position.y }),
            { x: 0, y: 0 }
          );
          centroid.x /= vertices.length;
          centroid.y /= vertices.length;

          return (
            <circle
              key={surface.id}
              cx={centroid.x + dx}
              cy={centroid.y + dy}
              r={dotRadius}
              fill={DOT_COLOR}
            />
          );
        }

        // For shade, render as polygon
        const points = cell.boundaryVertices
          .map(vId => topology.vertices.get(vId))
          .filter((v): v is TopologyVertex => v !== undefined)
          .map(v => `${v.position.x},${v.position.y}`)
          .join(' ');

        if (!points) return null;

        return (
          <polygon
            key={surface.id}
            points={points}
            fill={surface.color}
          />
        );
      }

      // Standard mode
      const index = getCellIndexById(surface.cellId, grid);
      if (!index) return null;

      const center = getCellCenter(index.row, index.col, grid);

      // Keep the answer dot in its own cell.
      if (isDot) {
        return (
          <circle
            key={surface.id}
            cx={center.x + dx}
            cy={center.y + dy}
            r={dotRadius}
            fill={DOT_COLOR}
          />
        );
      }

      // For shade, render as rectangle
      return (
        <rect
          key={surface.id}
          x={center.x - cellSize / 2}
          y={center.y - cellSize / 2}
          width={cellSize}
          height={cellSize}
          fill={surface.color}
        />
      );
    });
  }, [currentSchemaId, pointsOnly, layer, surfacesData, isVisible, grid, cellSize, useTopology, topology, offsets]);

  if (!isVisible) return null;

  return <><g className={`surface-layer-${layer}`}>{surfaces}</g><VertexSurfaceLayer layer={layer} /></>;
};

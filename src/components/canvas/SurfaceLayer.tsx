import { cellArea } from './cellArea';
import { CellPaint } from './CellPaint';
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
import type { SurfaceElement, DataLayerType } from '../../types';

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
      const area = cellArea(surface.cellId, { grid, useTopology, topology });
      if (!area) return null;
      if (surface.displayMode === 'dot') {
        const offset = offsets.get(surface.cellId);
        return <circle key={surface.id}
          cx={area.center.x + (offset?.[0] ?? 0) * cellSize}
          cy={area.center.y + (offset?.[1] ?? 0) * cellSize}
          r={cellSize * DOT_SIZE_RATIO} fill={DOT_COLOR} />;
      }
      if (clue && fillPlacement(clue))
        return <FillPlacement key={surface.id} clue={clue} center={area.center} size={cellSize} />;
      return <CellPaint key={surface.id} area={area} size={cellSize} fill={surface.color} />;
    });
  }, [currentSchemaId, pointsOnly, layer, surfacesData, isVisible, grid, cellSize, useTopology, topology, offsets]);

  if (!isVisible) return null;

  return <><g className={`surface-layer-${layer}`}>{surfaces}</g><VertexSurfaceLayer layer={layer} /></>;
};

import React, { useMemo } from 'react';
import { useCanvasRenderState } from '../../hooks/useCanvasRenderState';
import { useHighlightOutput } from '../../hooks/useHighlightOutput';
import { type HighlightFill, type HighlightLayerHint } from '../../constraints/highlights';
import { cellArea } from './cellArea';
import { CellPaint } from './CellPaint';

interface HighlightLayerProps {
  layer?: HighlightLayerHint;
}

export const HighlightLayer: React.FC<HighlightLayerProps> = ({ layer = 'under-lines' }) => {
  const { grid, useTopology, topology } = useCanvasRenderState();
  const highlightOutput = useHighlightOutput();

  const fills = highlightOutput?.fills;

  const layerFills = useMemo(
    () => (fills ?? []).filter((fill) => (fill.layer ?? 'under-lines') === layer),
    [fills, layer]
  );

  const fillElements = useMemo(() => {
    if (layerFills.length === 0) return null;

    return layerFills.map((fill: HighlightFill) => {
      const area = cellArea(fill.cellId, { grid, useTopology, topology });
      return area && <CellPaint key={fill.cellId} area={area} size={grid.cellSize}
        fill={fill.color} opacity={fill.opacity ?? 1} />;
    });
  }, [grid, layerFills, topology, useTopology]);

  if (layerFills.length === 0) return null;

  return (
    <g className="highlight-layer" pointerEvents="none">
      {fillElements}
    </g>
  );
};

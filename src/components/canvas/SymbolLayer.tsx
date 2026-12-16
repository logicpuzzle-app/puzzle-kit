import { placedCellHint } from '../../constraints/helpers/cellHints';
import { ArrowBSymbol } from './symbols/ArrowSymbols';
import { resolveSymbolSize } from '../../utils/symbolSize';
import { createTextColorResolver } from '../../utils/textContrast';
/**
 * Symbol rendering layer for puzzle canvas
 */

import React, { useMemo } from 'react';
import { useCanvasRenderState } from '../../hooks/useCanvasRenderState';
import { resolveBoardPoint } from '../../utils/lineReferences';
import type { SymbolElement, LayerType } from '../../types';
import { renderSymbol } from './symbols';

interface SymbolLayerProps {
  layer: LayerType;
}

export const SymbolLayer: React.FC<SymbolLayerProps> = ({ layer }) => {
  const { grid, puzzle, showProblemLayer, showAnswerLayer, trialStage, trialStack, useTopology, topology,
    currentSchemaId, workspaceSymbolReading } = useCanvasRenderState();
  const { cellSize } = grid;

  const textColor = useMemo(() => createTextColorResolver(puzzle, showProblemLayer, showAnswerLayer, { backgroundColor: grid.backgroundColor, trialStage, trialStack }), [puzzle, showProblemLayer, showAnswerLayer, grid.backgroundColor, trialStage, trialStack]);

  const isVisible =
    (layer === 'problem' && showProblemLayer) ||
    (layer === 'answer' && showAnswerLayer);

  const symbols = useMemo(() => {
    if (!isVisible) return null;

    const layerData = puzzle[layer];
    const elements: React.ReactElement[] = [];

    Object.values(layerData.symbols).forEach((symbol: SymbolElement) => {
      const target = resolveBoardPoint(symbol.cellId, symbol.pointType, { grid, useTopology, topology });
      const center = target?.position;

      if (!center) return;

      if (layer === 'problem' && currentSchemaId === null && workspaceSymbolReading && target.type === 'cell') {
        const hint = placedCellHint(symbol, workspaceSymbolReading);
        if (hint?.item.k === 'arrow') {
          elements.push(<g key={symbol.id} data-arrow-clue={hint.token}>
            <ArrowBSymbol x={center.x} y={center.y} size={cellSize * 0.82} rotation={hint.rotation}
              color="#000000" fillColor={hint.item.t === 'w' ? '#ffffff' : undefined} />
          </g>);
          return;
        }
        if (hint?.item.k === 'circle') {
          const clue = hint.item.v === 1 ? 'black' : 'white';
          // Keep a contrasting rim even when the answer underneath is black.
          const dark = clue === 'black';
          elements.push(<circle key={symbol.id} data-circle-clue={clue} cx={center.x} cy={center.y}
            r={cellSize * 0.28} fill={dark ? '#000000' : '#ffffff'}
            stroke={dark ? '#ffffff' : '#000000'} strokeWidth={cellSize * 0.045} />);
          return;
        }
      }
      const sizeMultiplier =
        resolveSymbolSize(symbol.size);

      elements.push(
        <g key={symbol.id}>
          {renderSymbol(symbol.symbolType, {
            x: center.x,
            y: center.y,
            size: cellSize * sizeMultiplier,
            color: symbol.symbolType.startsWith('text-') ? textColor(symbol.cellId, symbol.color) : symbol.color,
            fillColor: symbol.fillColor,
            rotation: symbol.rotation,
            directions: symbol.directions,
            directionAngles: symbol.directionAngles,
          })}
        </g>
      );
    });

    return elements;
  }, [puzzle, layer, grid, cellSize, isVisible, useTopology, topology, textColor, currentSchemaId, workspaceSymbolReading]);

  if (!isVisible) return null;

  return <g className={`symbol-layer-${layer}`}>{symbols}</g>;
};

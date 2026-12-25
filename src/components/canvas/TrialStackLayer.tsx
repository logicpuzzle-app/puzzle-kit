/**
 * TrialStackLayer - Renders saved trial states with graduated opacity
 *
 * When in trial mode, this component renders all saved states from the trial stack
 * with the following opacity scheme:
 * - Base layer (index 0): 100%
 * - Intermediate layers: 75%
 * - Current layer (puzzle.answer): 50% (handled separately in PuzzleCanvas)
 */

import { VertexSurfaceLayer } from './VertexSurfaceLayer';
import React from 'react';
import { useCanvasRenderState } from '../../hooks/useCanvasRenderState';
import { useSolverNumbers } from './useSolverNumbers';
import { getCellCenter, getCellIndexById } from '../../utils/gridUtils';
import type { PuzzleElements, SurfaceElement, SymbolElement, NumberElement } from '../../types';
import type { TopologyVertex } from '../../utils/gridTopology';
import { resolveBoardPoint } from '../../utils/lineReferences';
import { OverlayLines } from './OverlayLine';
import { isDirectionalNumber } from '../../utils/numberEntries';

interface TrialStackLayerProps {
  /** The saved elements to render */
  elements: PuzzleElements;
  /** Opacity for this layer */
  opacity: number;
  /** Layer index for key generation */
  layerIndex: number;
  covered?: ReadonlySet<string>;
}

/**
 * Renders a single trial layer with all its elements
 */
const TrialLayer: React.FC<TrialStackLayerProps> = ({ elements, opacity, layerIndex, covered }) => {
  const { grid, showAnswerLayer, useTopology, topology } = useCanvasRenderState();
  const { cellSize } = grid;

  if (!showAnswerLayer || (useTopology && !topology)) return null;
  const context = { grid, useTopology, topology };

  return (
    <g className={`trial-layer-${layerIndex}`} opacity={opacity}>
      <VertexSurfaceLayer layer="answer" elements={elements.vertexSurfaces ?? {}} />
      {/* Surfaces */}
      {Object.values(elements.surfaces).map((surface: SurfaceElement) => {
        if (useTopology && topology) {
          const cell = topology.cells.get(surface.cellId);
          if (!cell) return null;

          const points = cell.boundaryVertices
            .map(vId => topology.vertices.get(vId))
            .filter((v): v is TopologyVertex => v !== undefined)
            .map(v => `${v.position.x},${v.position.y}`)
            .join(' ');

          if (!points) return null;

          return (
            <polygon
              key={`trial-${layerIndex}-surface-${surface.id}`}
              points={points}
              fill={surface.color}
            />
          );
        }

        const index = getCellIndexById(surface.cellId, grid);
        if (!index) return null;

        const center = getCellCenter(index.row, index.col, grid);

        return (
          <rect
            key={`trial-${layerIndex}-surface-${surface.id}`}
            x={center.x - cellSize / 2}
            y={center.y - cellSize / 2}
            width={cellSize}
            height={cellSize}
            fill={surface.color}
          />
        );
      })}

      {/* Lines */}
      <OverlayLines elements={elements} context={context} />

      {/* Symbols */}
      {Object.values(elements.symbols).map((symbol: SymbolElement) => {
        const center = resolveBoardPoint(symbol.cellId, symbol.pointType, context)?.position;
        if (!center) return null;
        const size = cellSize * 0.3;

        // Simple circle/cross rendering for trial layers
        if (symbol.symbolType === 'circle' || symbol.symbolType === 'circle-large') {
          return (
            <circle
              key={`trial-${layerIndex}-symbol-${symbol.id}`}
              cx={center.x}
              cy={center.y}
              r={size}
              fill="none"
              stroke={symbol.color}
              strokeWidth={2}
            />
          );
        }

        if (symbol.symbolType === 'cross' || symbol.symbolType === 'x') {
          return (
            <g key={`trial-${layerIndex}-symbol-${symbol.id}`}>
              <line
                x1={center.x - size}
                y1={center.y - size}
                x2={center.x + size}
                y2={center.y + size}
                stroke={symbol.color}
                strokeWidth={2}
              />
              <line
                x1={center.x + size}
                y1={center.y - size}
                x2={center.x - size}
                y2={center.y + size}
                stroke={symbol.color}
                strokeWidth={2}
              />
            </g>
          );
        }

        return null;
      })}

      {/* Numbers */}
      {Object.values(elements.numbers)
        .filter(num => !isDirectionalNumber(num) && !(num.position === 'center' && covered?.has(num.cellId)))
        .map((num: NumberElement) => {
        const center = (() => {
          if (useTopology && topology) {
            return topology.cells.get(num.cellId)?.center ?? null;
          }
          const index = getCellIndexById(num.cellId, grid);
          return index ? getCellCenter(index.row, index.col, grid) : null;
        })();

        if (!center) return null;

        return (
          <text
            key={`trial-${layerIndex}-number-${num.id}`}
            x={center.x}
            y={center.y}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={cellSize * 0.6}
            fill={num.color}
          >
            {num.value}
          </text>
        );
      })}
    </g>
  );
};

/**
 * Renders all trial stack layers with graduated opacity
 */
export const TrialStackLayer: React.FC = () => {
  const state = useCanvasRenderState();
  const { trialStack, trialStage } = state;
  const covered = useSolverNumbers(state, trialStage > 0)?.centers;

  // Only render if in trial mode
  if (trialStage === 0 || trialStack.length === 0) {
    return null;
  }

  // Calculate opacity for each layer
  // trialStack[0] is the base state (opacity 100%)
  // trialStack[1..n-1] are intermediate states (opacity 75%)
  // Current puzzle.answer is the latest (opacity 50%, rendered separately)

  return (
    <>
      {trialStack.map((elements, index) => {
        let opacity: number;
        if (index === 0) {
          opacity = 1; // Base layer: 100%
        } else {
          opacity = 0.75; // Intermediate layers: 75%
        }

        return (
          <TrialLayer
            key={`trial-stack-${index}`}
            elements={elements}
            opacity={opacity}
            layerIndex={index}
            covered={covered}
          />
        );
      })}
    </>
  );
};

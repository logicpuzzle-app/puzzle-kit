/**
 * Direction Panel - Arrow direction and symbol selector for symbol placement
 * Direction toggle buttons, single/multi toggle, plus arrow symbol selection
 * Supports topology-aware direction counts (edges × 2: edge midpoints + vertices)
 */

import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { usePuzzleStore } from '../../store/puzzleStoreContext';
import { SymbolPanel } from './SymbolPanel';
import { NumericInput } from '../common';
import type { TopologyVertex } from '../../utils/gridTopology';
import { directionMode, directionTarget } from '../../utils/directionSymbols';

// Get default edge count based on grid type
const getDefaultEdgeCount = (gridType: string): number => {
  switch (gridType) {
    case 'hex':
    case 'hexFlat':
    case 'hexPointy':
      return 6;
    case 'triangle':
    case 'pyramid':
      return 3;
    case 'isometric':
      return 6;
    default:
      return 4; // square, cairo, etc.
  }
};

export const DirectionPanel: React.FC = () => {
  const { t } = useTranslation();
  const state = usePuzzleStore();
  const {
    toolSettings,
    setToolSettings,
    setTool,
    grid,
    topology,
    cursorCell,
    useTopology,
    editDirectionSymbol,
  } = state;
  const arrowMode = directionMode(toolSettings.currentTool.replace(/^symbol-/, '')) ?? 'single';
  const [selectedShapeIndex, setSelectedShapeIndex] = useState(0);
  const [hoveredDirection, setHoveredDirection] = useState<number | null>(null);

  // Current rotation
  const currentRotation = toolSettings.symbolRotation;

  // Get unique cell shapes for topology mode
  const uniqueShapes = useMemo(() => {
    if (!useTopology || !topology) return [];

    const shapeGroups = new Map<number, string[]>();
    for (const [cellId, cell] of topology.cells) {
      if (cell.outboard) continue;
      const vertexCount = cell.boundaryVertices.length;
      if (!shapeGroups.has(vertexCount)) {
        shapeGroups.set(vertexCount, []);
      }
      shapeGroups.get(vertexCount)!.push(cellId);
    }

    const shapes: Array<{
      cellId: string;
      vertexCount: number;
      vertices: { x: number; y: number }[];
      center: { x: number; y: number };
    }> = [];

    for (const [vertexCount, cellIds] of shapeGroups) {
      const cellId = cellIds[0];
      const cell = topology.cells.get(cellId);
      if (!cell) continue;

      const vertices = cell.boundaryVertices
        .map(vId => topology.vertices.get(vId))
        .filter((v): v is TopologyVertex => v !== undefined)
        .map(v => v.position);

      if (vertices.length < 3) continue;

      // Normalize to fit in preview size
      const size = 90;
      const minX = Math.min(...vertices.map(v => v.x));
      const maxX = Math.max(...vertices.map(v => v.x));
      const minY = Math.min(...vertices.map(v => v.y));
      const maxY = Math.max(...vertices.map(v => v.y));
      const width = maxX - minX;
      const height = maxY - minY;
      const scale = (size - 20) / Math.max(width, height);
      const offsetX = (size - width * scale) / 2;
      const offsetY = (size - height * scale) / 2;

      const normalizedVertices = vertices.map(v => ({
        x: (v.x - minX) * scale + offsetX,
        y: (v.y - minY) * scale + offsetY,
      }));

      const centerX = normalizedVertices.reduce((sum, v) => sum + v.x, 0) / normalizedVertices.length;
      const centerY = normalizedVertices.reduce((sum, v) => sum + v.y, 0) / normalizedVertices.length;

      shapes.push({
        cellId,
        vertexCount,
        vertices: normalizedVertices,
        center: { x: centerX, y: centerY },
      });
    }

    return shapes.sort((a, b) => a.vertexCount - b.vertexCount);
  }, [useTopology, topology]);

  // Get currently selected cell shape
  const cellShape = useMemo(() => {
    if (!useTopology || !topology) return null;

    // If cursor cell is available (last tapped cell), use its shape
    if (cursorCell !== null) {
      const cell = topology.cells.get(cursorCell);
      if (cell && !cell.outboard) {
        const vertices = cell.boundaryVertices
          .map(vId => topology.vertices.get(vId))
          .filter((v): v is TopologyVertex => v !== undefined)
          .map(v => v.position);

        if (vertices.length >= 3) {
          const size = 90;
          const minX = Math.min(...vertices.map(v => v.x));
          const maxX = Math.max(...vertices.map(v => v.x));
          const minY = Math.min(...vertices.map(v => v.y));
          const maxY = Math.max(...vertices.map(v => v.y));
          const width = maxX - minX;
          const height = maxY - minY;
          const scale = (size - 20) / Math.max(width, height);
          const offsetX = (size - width * scale) / 2;
          const offsetY = (size - height * scale) / 2;

          const normalizedVertices = vertices.map(v => ({
            x: (v.x - minX) * scale + offsetX,
            y: (v.y - minY) * scale + offsetY,
          }));

          const centerX = normalizedVertices.reduce((sum, v) => sum + v.x, 0) / normalizedVertices.length;
          const centerY = normalizedVertices.reduce((sum, v) => sum + v.y, 0) / normalizedVertices.length;

          return {
            vertices: normalizedVertices,
            center: { x: centerX, y: centerY },
          };
        }
      }
    }

    // Otherwise use selected shape from uniqueShapes
    if (uniqueShapes.length > 0) {
      const idx = Math.min(selectedShapeIndex, uniqueShapes.length - 1);
      const shape = uniqueShapes[idx];
      return {
        vertices: shape.vertices,
        center: shape.center,
      };
    }

    return null;
  }, [useTopology, topology, cursorCell, uniqueShapes, selectedShapeIndex]);

  // Calculate direction count and angles based on cell shape
  const { directionCount, directionAngles, vertexDirections } = useMemo(() => {
    const vertexDirections: boolean[] = [];
    if (cellShape) {
      const numVertices = cellShape.vertices.length;
      const count = numVertices * 2; // vertices + edge midpoints
      const angles: number[] = [];
      const center = cellShape.center;

      // Calculate angles for each vertex and edge midpoint
      for (let i = 0; i < numVertices; i++) {
        const v = cellShape.vertices[i];
        const nextV = cellShape.vertices[(i + 1) % numVertices];

        vertexDirections.push(true, false);
        // Vertex direction
        const vAngle = Math.atan2(v.y - center.y, v.x - center.x) * 180 / Math.PI + 90;
        angles.push(((vAngle % 360) + 360) % 360);

        // Edge midpoint direction
        const midX = (v.x + nextV.x) / 2;
        const midY = (v.y + nextV.y) / 2;
        const mAngle = Math.atan2(midY - center.y, midX - center.x) * 180 / Math.PI + 90;
        angles.push(((mAngle % 360) + 360) % 360);
      }

      return { directionCount: count, directionAngles: angles, vertexDirections };
    } else {
      // Default: square grid = 8 directions
      const edgeCount = getDefaultEdgeCount(grid.gridType);
      const count = edgeCount * 2;
      const angles: number[] = [];
      for (let i = 0; i < count; i++) {
        vertexDirections.push(i % 2 === 1);
        angles.push((360 / count) * i);
      }
      return { directionCount: count, directionAngles: angles, vertexDirections };
    }
  }, [cellShape, grid.gridType]);

  // Update multiDirectionAngles and multiDirections in toolSettings when directionAngles change
  React.useEffect(() => {
    // Only update if angles are different
    const currentAngles = toolSettings.multiDirectionAngles || [];
    const isSameAngles = currentAngles.length === directionAngles.length &&
      currentAngles.every((a, i) => Math.abs(a - directionAngles[i]) < 0.1);

    if (!isSameAngles) {
      // Also ensure multiDirections array has correct length
      const currentDirs = toolSettings.multiDirections || [];
      const newDirs = directionAngles.map((_, i) => currentDirs[i] ?? true);
      setToolSettings({
        multiDirectionAngles: directionAngles,
        multiDirections: newDirs,
      });
    }
  }, [directionAngles, toolSettings.multiDirectionAngles, toolSettings.multiDirections, setToolSettings]);

  // Only a unique mark in the active cell can supply settings or receive edits.
  // Changing the cursor or loading a document must never apply the previous tool.
  const symbol = directionTarget(state)?.symbol;
  React.useEffect(() => {
    if (!symbol) return;
    if (arrowMode === 'single') {
      setToolSettings({ symbolRotation: symbol.rotation ?? 0 });
    } else if (symbol.directions) {
      const directions = symbol.directions;
      const angles = symbol.directionAngles;
      const selected = directionAngles.map((angle, i) => {
        if (!angles?.length) return directions[i] ?? true;
        const at = angles.findIndex(old => Math.abs(((old - angle + 540) % 360) - 180) < 0.1);
        return at !== -1 && !!directions[at];
      });
      setToolSettings({ multiDirections: selected });
    }
  }, [arrowMode, directionAngles, setToolSettings, symbol]);

  const previous = React.useRef(state);
  React.useEffect(() => {
    const before = previous.current;
    previous.current = state;
    if (!symbol || before.documentToken !== state.documentToken || before.grid !== state.grid ||
        before.useTopology !== state.useTopology || before.topology !== state.topology ||
        before.activeLayer !== state.activeLayer || before.cursorCell !== state.cursorCell ||
        before.isPlayerMode !== state.isPlayerMode) return;
    const changeShape = before.toolSettings.currentTool !== toolSettings.currentTool;
    const changeColor = before.toolSettings.color !== toolSettings.color;
    if ((!changeShape && !changeColor) || directionTarget(before)?.symbol !== symbol) return;
    if (changeShape) editDirectionSymbol({ type: 'shape' });
    else editDirectionSymbol({ type: 'color', color: toolSettings.color });
  }, [state, symbol, editDirectionSymbol, toolSettings.currentTool, toolSettings.color]);

  const normalizeAngle = (angle: number) => ((angle % 360) + 360) % 360;

  const selectAngle = (angle: number) => {
    const rotation = normalizeAngle(angle);
    setToolSettings({ symbolRotation: rotation });
    editDirectionSymbol({ type: 'angle', rotation });
  };

  const selectDirections = (directions: boolean[]) => {
    setToolSettings({ multiDirections: directions });
    editDirectionSymbol({ type: 'directions', directions, directionAngles });
  };

  // Find closest angle index for current rotation
  const getClosestAngleIndex = (): number => {
    let minDiff = 360;
    let closestIndex = 0;
    directionAngles.forEach((angle, i) => {
      const diff = Math.abs(normalizeAngle(currentRotation - angle));
      const wrappedDiff = Math.min(diff, 360 - diff);
      if (wrappedDiff < minDiff) {
        minDiff = wrappedDiff;
        closestIndex = i;
      }
    });
    return closestIndex;
  };

  // Get active directions
  const getActiveDirections = (): boolean[] => {
    const dirs = toolSettings.multiDirections;
    return directionAngles.map((_, i) => dirs[i] ?? true);
  };

  // Render the direction selector SVG
  const renderDirectionSelector = (isMultiMode: boolean) => {
    const size = 100;
    const dirs = getActiveDirections();
    const selectedIndex = isMultiMode ? -1 : getClosestAngleIndex();

    if (cellShape) {
      // Topology mode: render with actual cell shape
      const center = cellShape.center;
      const vertices = cellShape.vertices;
      const numVertices = vertices.length;

      // Calculate edge midpoints
      const edgeMidpoints = vertices.map((v, i) => {
        const next = vertices[(i + 1) % numVertices];
        return { x: (v.x + next.x) / 2, y: (v.y + next.y) / 2 };
      });

      // All direction points: alternating vertices and edge midpoints
      const directionPoints: { x: number; y: number; isVertex: boolean }[] = [];
      for (let i = 0; i < numVertices; i++) {
        directionPoints.push({ ...vertices[i], isVertex: true });
        directionPoints.push({ ...edgeMidpoints[i], isVertex: false });
      }

      return (
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="mx-auto"
        >
          {/* Background */}
          <rect width={size} height={size} fill="white" rx={4} />

          {/* Cell shape outline */}
          <polygon
            points={vertices.map(v => `${v.x},${v.y}`).join(' ')}
            fill="#f8f8f8"
            stroke="#ccc"
            strokeWidth={1}
          />

          {/* Direction arrows */}
          {directionPoints.map((point, i) => {
            const isActive = isMultiMode ? dirs[i] : i === selectedIndex;
            const isHovered = hoveredDirection === i;
            const dx = point.x - center.x;
            const dy = point.y - center.y;
            const len = Math.sqrt(dx * dx + dy * dy);
            const unitX = dx / len;
            const unitY = dy / len;

            // Arrow from near center to 80% of the way to the point
            const startDist = 8;
            const endDist = len * 0.8; // 80% of full distance
            const x1 = center.x + unitX * startDist;
            const y1 = center.y + unitY * startDist;
            const x2 = center.x + unitX * endDist;
            const y2 = center.y + unitY * endDist;

            // Arrowhead
            const headSize = isHovered ? 6 : 5;
            const angle = Math.atan2(dy, dx);
            const hx1 = x2 - Math.cos(angle - 0.5) * headSize;
            const hy1 = y2 - Math.sin(angle - 0.5) * headSize;
            const hx2 = x2 - Math.cos(angle + 0.5) * headSize;
            const hy2 = y2 - Math.sin(angle + 0.5) * headSize;

            // Color: hovered shows accent color, active shows tool color, inactive shows gray
            const color = isHovered ? '#0078d4' : (isActive ? '#000' : '#ccc');
            const strokeWidth = isHovered ? (point.isVertex ? 2.5 : 2) : (point.isVertex ? 2 : 1.5);
            const opacity = isHovered ? 1 : (isActive ? 1 : 0.5);

            return (
              <g
                key={i}
                onClick={() => {
                  if (isMultiMode) {
                    selectDirections(dirs.map((on, index) => index === i ? !on : on));
                  } else {
                    const angle = directionAngles[i];
                    selectAngle(angle);
                  }
                }}
                onMouseEnter={() => setHoveredDirection(i)}
                onMouseLeave={() => setHoveredDirection(null)}
                style={{ cursor: 'pointer' }}
              >
                {/* Hit area */}
                <line
                  x1={center.x}
                  y1={center.y}
                  x2={point.x + unitX * 5}
                  y2={point.y + unitY * 5}
                  stroke="transparent"
                  strokeWidth={12}
                />
                {/* Arrow line */}
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={color}
                  strokeWidth={strokeWidth}
                  opacity={opacity}
                />
                {/* Arrowhead */}
                <polygon
                  points={`${x2},${y2} ${hx1},${hy1} ${hx2},${hy2}`}
                  fill={color}
                  opacity={opacity}
                />
              </g>
            );
          })}

          {/* Center dot */}
          <circle cx={center.x} cy={center.y} r={3} fill="#000" />
        </svg>
      );
    } else {
      // Standard mode: circular layout
      const cx = size / 2;
      const cy = size / 2;
      const outerRadius = 40;
      const innerRadius = 12;

      return (
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="mx-auto"
        >
          {/* Background circle */}
          <circle cx={cx} cy={cy} r={outerRadius + 4} fill="white" stroke="#e0e0e0" strokeWidth={1} />

          {/* Direction arrows */}
          {directionAngles.map((angle, i) => {
            const rad = (angle - 90) * Math.PI / 180;
            const isActive = isMultiMode ? dirs[i] : i === selectedIndex;
            const isHovered = hoveredDirection === i;
            // For standard 8-direction grids: even indices = edges (0°,90°,180°,270°), odd = vertices (45°,135°,225°,315°)
            // Edges (orthogonal) are shown thicker, Vertices (diagonal) are shown thinner
            const isEdgeDirection = !vertexDirections[i];

            const arrowRadius = outerRadius * 0.8; // 80% of full radius
            const x1 = cx + Math.cos(rad) * innerRadius;
            const y1 = cy + Math.sin(rad) * innerRadius;
            const x2 = cx + Math.cos(rad) * arrowRadius;
            const y2 = cy + Math.sin(rad) * arrowRadius;

            const headSize = isHovered ? 6 : 5;
            const hx1 = x2 + Math.cos(rad + Math.PI * 0.75) * headSize;
            const hy1 = y2 + Math.sin(rad + Math.PI * 0.75) * headSize;
            const hx2 = x2 + Math.cos(rad - Math.PI * 0.75) * headSize;
            const hy2 = y2 + Math.sin(rad - Math.PI * 0.75) * headSize;

            // Color: hovered shows accent color, active shows tool color, inactive shows gray
            // Edges (orthogonal) are thicker, Vertices (diagonal) are thinner
            const color = isHovered ? '#0078d4' : (isActive ? '#000' : '#ccc');
            const strokeWidth = isHovered ? (isEdgeDirection ? 3 : 2) : (isEdgeDirection ? 2.5 : 1.5);
            const opacity = isHovered ? 1 : (isActive ? 1 : 0.4);

            return (
              <g
                key={angle}
                onClick={() => {
                  if (isMultiMode) {
                    selectDirections(dirs.map((on, index) => index === i ? !on : on));
                  } else {
                    selectAngle(angle);
                  }
                }}
                onMouseEnter={() => setHoveredDirection(i)}
                onMouseLeave={() => setHoveredDirection(null)}
                style={{ cursor: 'pointer' }}
              >
                <line
                  x1={cx}
                  y1={cy}
                  x2={cx + Math.cos(rad) * (outerRadius + 8)}
                  y2={cy + Math.sin(rad) * (outerRadius + 8)}
                  stroke="transparent"
                  strokeWidth={10}
                />
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={color}
                  strokeWidth={strokeWidth}
                  opacity={opacity}
                />
                <polygon
                  points={`${x2},${y2} ${hx1},${hy1} ${hx2},${hy2}`}
                  fill={color}
                  opacity={opacity}
                />
              </g>
            );
          })}

          {/* Center dot */}
          <circle cx={cx} cy={cy} r={3} fill="#000" />

          {/* Angle text */}
          {!isMultiMode && (
            <text x={cx} y={cy + 14} textAnchor="middle" fontSize="9" fill="#666">
              {Math.round(currentRotation)}°
            </text>
          )}
        </svg>
      );
    }
  };

  return (
    <div className="border-t border-office-border">
      <div className="panel-header">{t('tools.direction', 'Direction')}</div>

      <div className="p-2">
        {/* Single/Multi toggle */}
        <div className="flex justify-center mb-2">
          <div className="flex border border-office-border rounded overflow-hidden">
            <button
              className={`px-3 py-1 text-xs transition-colors ${
                arrowMode === 'single'
                  ? 'bg-office-accent text-white'
                  : 'bg-white hover:bg-office-ribbon-hover'
              }`}
              onClick={() => {
                setTool('symbol-arrow_N', 'symbol');
              }}
            >
              {t('tools.single', 'Single')}
            </button>
            <button
              className={`px-3 py-1 text-xs transition-colors ${
                arrowMode === 'multi'
                  ? 'bg-office-accent text-white'
                  : 'bg-white hover:bg-office-ribbon-hover'
              }`}
              onClick={() => {
                setTool('symbol-arrow_eight', 'symbol');
              }}
            >
              {t('tools.multi', 'Multi')}
            </button>
          </div>
        </div>

        {/* Shape selector for topology mode with multiple shapes */}
        {uniqueShapes.length > 1 && (
          <div className="flex justify-center gap-1 mb-2">
            {uniqueShapes.map((shape, idx) => (
              <button
                key={shape.cellId}
                className={`w-7 h-7 border rounded transition-colors flex items-center justify-center ${
                  selectedShapeIndex === idx
                    ? 'bg-office-accent text-white border-office-accent'
                    : 'bg-white border-office-border hover:bg-office-ribbon-hover'
                }`}
                onClick={() => setSelectedShapeIndex(idx)}
                title={`${shape.vertexCount}-gon`}
              >
                <svg width="18" height="18" viewBox="0 0 90 90">
                  <polygon
                    points={shape.vertices.map(v => `${v.x},${v.y}`).join(' ')}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                </svg>
              </button>
            ))}
          </div>
        )}

        {/* Direction count indicator */}
        <div className="text-xs text-office-text-secondary text-center mb-1">
          {directionCount} {t('tools.directions', 'directions')}
        </div>

        {/* SVG Direction selector */}
        {renderDirectionSelector(arrowMode === 'multi')}

        {/* Single mode: Fine rotation controls */}
        {arrowMode === 'single' && (
          <div className="flex items-center justify-center gap-1 mt-2">
            <button
              className="px-2 py-1 text-sm border rounded bg-white border-office-border hover:bg-office-ribbon-hover"
              onClick={() => selectAngle(currentRotation - (360 / directionCount))}
              title={t('tools.rotateCounterClockwise', 'Rotate counter-clockwise') + ` (-${Math.round(360 / directionCount)}°)`}
            >
              ↺
            </button>
            <NumericInput
              value={currentRotation}
              onChange={(val) => val !== null && selectAngle(val)}
              normalize={normalizeAngle}
              suffix="°"
              className="w-12"
            />
            <button
              className="px-2 py-1 text-sm border rounded bg-white border-office-border hover:bg-office-ribbon-hover"
              onClick={() => selectAngle(currentRotation + (360 / directionCount))}
              title={t('tools.rotateClockwise', 'Rotate clockwise') + ` (+${Math.round(360 / directionCount)}°)`}
            >
              ↻
            </button>
          </div>
        )}

        {/* Multi mode: Quick select buttons */}
        {arrowMode === 'multi' && (
          <div className="flex justify-center gap-1 mt-2 flex-wrap">
            <button
              className="px-2 py-1 text-xs border rounded bg-white border-office-border hover:bg-office-ribbon-hover"
              onClick={() => selectDirections(directionAngles.map(() => true))}
            >
              {t('tools.selectAll', 'All')}
            </button>
            <button
              className="px-2 py-1 text-xs border rounded bg-white border-office-border hover:bg-office-ribbon-hover"
              onClick={() => selectDirections(directionAngles.map(() => false))}
            >
              {t('tools.selectNone', 'None')}
            </button>
            <button
              className="px-2 py-1 text-xs border rounded bg-white border-office-border hover:bg-office-ribbon-hover"
              onClick={() => selectDirections(vertexDirections)}
            >
              {t('tools.vertices', 'Vertices')}
            </button>
            <button
              className="px-2 py-1 text-xs border rounded bg-white border-office-border hover:bg-office-ribbon-hover"
              onClick={() => selectDirections(vertexDirections.map(vertex => !vertex))}
            >
              {t('tools.edges', 'Edges')}
            </button>
          </div>
        )}
      </div>

      {/* Arrow symbol selection - filter by mode */}
      <SymbolPanel filterCategory="arrows" filterArrowMode={arrowMode} />
    </div>
  );
};

export default DirectionPanel;

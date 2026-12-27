import { PencilTip } from './PencilTip';
import { CellSign } from './RoomSignIcon';
import { entryProfile, fillProfile, numberedLineProfile } from '../../constraints/inputProfile';
import { fillPlacement } from '../../constraints/schemas/coloring';
import { FillPlacement } from './FillPlacement';
import { WhiteDigit } from './CircleDigit';
import { circledCells } from './ringHintLayout';
import { digitSize, presetDigits, sharedDigitCells } from './digitSize';
import { SharedDigit } from './SharedDigit';
import { CellLetter } from './CellLetter';
import { WallDigit } from './WallDigit';
import { WallMarker } from './WallMarker';
import { lineMarker, usesWallDigits, wallCircles, wallColors } from '../../constraints/helpers/wallColors';
import { resolveSymbolSize } from '../../utils/symbolSize';
/**
 * SolverLayer - Displays solver results as an overlay
 *
 * Renders the solver's solution on top of the answer layer
 * with blue-colored lines and semi-transparent surfaces.
 */

import React, { useMemo } from 'react';
import { useCanvasRenderState } from '../../hooks/useCanvasRenderState';
import { useSolverNumbers } from './useSolverNumbers';
import { PointMarks } from './PointMarks';
import { resolveBoardPoint } from '../../utils/lineReferences';
import { getCellCenter, getCellCorners, getCellIndexById } from '../../utils/gridUtils';
import type { SurfaceElement, NumberElement, SymbolElement, Point } from '../../types';
import type { TopologyVertex } from '../../utils/gridTopology';
import { ArrowSite } from './ArrowSite';
import { AntRank } from './AntRank';
import { Futons } from './Futons';
import { RouteBends } from './RouteBends';
import { OverlayLines } from './OverlayLine';
import { renderSymbol } from './symbols';

// Blue color for complete solution
const SOLVER_LINE_COLOR = '#3B82F6';  // Tailwind blue-500
const SOLVER_SURFACE_COLOR = '#3B82F6';
const SOLVER_SURFACE_OPACITY = 0.3;

// Orange color for partial solution
const PARTIAL_LINE_COLOR = '#F97316';  // Tailwind orange-500
const PARTIAL_SURFACE_COLOR = '#F97316';
const PARTIAL_SURFACE_OPACITY = 0.25;

export const SolverLayer: React.FC = () => {
  const state = useCanvasRenderState();
  const { grid, puzzle, isSolverMode, solverResult, isPartialResult, useTopology, topology, workspacePointCells, currentSchemaId, workspaceWallColors, workspaceRing, workspaceCount, workspaceNumbers } = state;
  const digits = useSolverNumbers(state)?.numbers;

  const pointsOnly = currentSchemaId === null && workspacePointCells;
  const activeTopology = useTopology ? topology : null;
  const { cellSize } = grid;

  // Choose colors based on whether result is partial
  const lineColor = isPartialResult ? PARTIAL_LINE_COLOR : SOLVER_LINE_COLOR;
  const surfaceColor = isPartialResult ? PARTIAL_SURFACE_COLOR : SOLVER_SURFACE_COLOR;
  const surfaceOpacity = isPartialResult ? PARTIAL_SURFACE_OPACITY : SOLVER_SURFACE_OPACITY;

  // Render surfaces
  const surfaces = useMemo(() => {
    if (!isSolverMode || !solverResult) return null;

    const elements: React.ReactElement[] = [];

    if (pointsOnly) return <PointMarks marks={solverResult.surfaces ?? {}} color={lineColor} />;
    const clue = fillProfile(currentSchemaId)?.clue;
    Object.values(solverResult.surfaces || {}).forEach((surface: SurfaceElement) => {
      if (surface.displayMode === 'dot') {
        const center = resolveBoardPoint(surface.cellId, 'cell', { grid, useTopology, topology })?.position;
        if (center) elements.push(<circle key={surface.id} cx={center.x} cy={center.y}
          r={cellSize * 0.09} fill={lineColor} data-solver-dot="" />);
        return;
      }
      if (clue && fillPlacement(clue)) {
        const center = resolveBoardPoint(surface.cellId, 'cell', { grid, useTopology, topology })?.position;
        if (center) elements.push(<FillPlacement key={surface.id} clue={clue} center={center} size={cellSize} color={lineColor} />);
        return;
      }
      // The usual translucent highlight would erase the distinction
      // between two answer values, or blend them with a previous answer.
      const wall = workspaceWallColors && (surface.color === wallColors[1] ? 'black' :
        surface.color === wallColors[2] ? 'gray' : undefined);
      const paint = wall ? { fill: surface.color, fillOpacity: 1, 'data-wall-color': wall } :
        { fill: surfaceColor, fillOpacity: surfaceOpacity };
      // In topology mode, use cell center and polygon
      if (activeTopology) {
        const cell = activeTopology.cells.get(surface.cellId);
        if (!cell || cell.boundaryVertices.length < 3 || cell.boundaryVertices.some(id => !activeTopology.vertices.has(id))) return;
        const points = cell.boundaryVertices.map(id => {
          const { x, y } = activeTopology.vertices.get(id)!.position;
          return `${x},${y}`;
        }).join(' ');
        elements.push(<polygon key={surface.id} points={points} {...paint} stroke="none" />);
        return;
      }

      // Standard square grid
      const index = getCellIndexById(surface.cellId, grid);
      if (!index) return;
      const [topLeft] = getCellCorners(index.row, index.col, grid);
      const x = topLeft.x;
      const y = topLeft.y;

      elements.push(
        <rect
          key={surface.id}
          x={x}
          y={y}
          width={cellSize}
          height={cellSize}
          {...paint}
          stroke="none"
        />
      );
    });

    return elements;
  }, [isSolverMode, solverResult, grid, activeTopology, cellSize, surfaceColor, surfaceOpacity, workspaceWallColors, pointsOnly, lineColor, useTopology, topology, currentSchemaId]);

  const lines = useMemo(() => {
    if (!isSolverMode || !solverResult) return null;
    const context = { grid, useTopology, topology };
    if (currentSchemaId === 'shugaku') return <Futons {...context} answer={solverResult} color={lineColor} />;
    return <OverlayLines elements={solverResult} context={context} color={lineColor} />;
  }, [isSolverMode, solverResult, grid, topology, useTopology, lineColor, currentSchemaId]);

  // Render symbols
  const symbols = useMemo(() => {
    if (!isSolverMode || !solverResult) return null;

    const elements: React.ReactElement[] = [];

    Object.values(solverResult.symbols || {}).forEach((symbol: SymbolElement) => {
      const center = resolveBoardPoint(symbol.cellId, symbol.pointType, { grid, useTopology, topology })?.position;
      if (!center) return;

      if (currentSchemaId === 'pencils' && symbol.pointType === 'cell') {
        elements.push(<PencilTip key={symbol.id} shape={symbol.symbolType} center={center} cellSize={cellSize} color={lineColor} />);
        return;
      }
      if (workspaceCount && lineMarker(workspaceCount) && symbol.pointType === 'cell') {
        elements.push(<WallMarker key={symbol.id} count={workspaceCount}
          shape={symbol.symbolType} center={center} cellSize={cellSize} />);
        return;
      }
      const sizeMultiplier = resolveSymbolSize(symbol.size);
      const circle = workspaceRing === 'circle-counts' && symbol.pointType === 'cell'
        ? symbol.symbolType === wallCircles[1] ? 'black' : symbol.symbolType === wallCircles[2] ? 'white' : undefined
        : undefined;

      elements.push(
        <g key={symbol.id} data-wall-circle={circle}>
          {renderSymbol(symbol.symbolType, {
            x: center.x,
            y: center.y,
            size: cellSize * sizeMultiplier,
            color: circle ? symbol.color : lineColor,
            fillColor: circle === 'white' ? '#ffffff' : symbol.fillColor,
            rotation: symbol.rotation,
            directions: symbol.directions,
            directionAngles: symbol.directionAngles,
          })}
        </g>
      );
    });

    return elements;
  }, [isSolverMode, solverResult, grid, useTopology, topology, cellSize, lineColor, workspaceRing, workspaceCount, currentSchemaId]);

  // Render numbers
  const numbers = useMemo(() => {
    if (!digits) return null;

    const elements: React.ReactElement[] = [];

    const preset = presetDigits(currentSchemaId);
    const entry = entryProfile(currentSchemaId);
    const signs = entry === 'signs' || entry === 'directions';
    const shared = currentSchemaId === null && sharedDigitCells(workspaceNumbers, puzzle.problem);
    const circles = workspaceRing === 'circle-lengths' ? circledCells(puzzle.problem) : undefined;
    digits.forEach((num: NumberElement) => {
      let center: Point;
      let corners: Point[];

      if (activeTopology) {
        const cell = activeTopology.cells.get(num.cellId);
        if (!cell) return;

        center = cell.center;
        corners = cell.boundaryVertices
          .map((vId) => activeTopology.vertices.get(vId))
          .filter((v): v is TopologyVertex => v !== undefined)
          .map((v) => v.position);

        if (corners.length < 4) {
          corners = [center, center, center, center];
        }
      } else {
        const index = getCellIndexById(num.cellId, grid);
        if (!index) return;
        center = getCellCenter(index.row, index.col, grid);
        corners = getCellCorners(index.row, index.col, grid);
      }

      if (currentSchemaId === 'armyants' && num.position === 'center') {
        elements.push(<AntRank key={num.id} point={center} size={cellSize} text={num.value} color={lineColor} />);
        return;
      }
      if (signs && num.position === 'center') {
        elements.push(<CellSign key={num.id} value={num.value} center={center} cellSize={cellSize} color={lineColor} />);
        return;
      }
      if (shared && shared.has(num.cellId) && num.position === 'center') {
        elements.push(<SharedDigit key={num.id} value={num.value} color={lineColor} center={center} cellSize={cellSize} />);
        return;
      }
      if (circles) {
        elements.push(<WhiteDigit key={num.id} value={num.value} circle={circles.has(num.cellId)}
          center={center} cellSize={cellSize} />);
        return;
      }
      if (workspaceNumbers?.answer?.letters) {
        elements.push(<CellLetter key={num.id} value={num.value} side={workspaceNumbers.answer.letters}
          center={center} cellSize={cellSize} />);
        return;
      }
      if (usesWallDigits(workspaceRing)) {
        elements.push(<WallDigit key={num.id} value={num.value} center={center} cellSize={cellSize} />);
        return;
      }
      const fontSize = digitSize(num, cellSize, currentSchemaId === null ? workspaceNumbers?.answer : preset);
      let x = center.x;
      let y = center.y;
      let textAnchor: 'start' | 'middle' | 'end' = 'middle';
      let dominantBaseline: 'auto' | 'middle' | 'hanging' | 'ideographic' = 'middle';

      if (num.position === 'corner' && num.cornerIndex !== undefined) {
        const cornerOffset = cellSize * 0.2;
        switch (num.cornerIndex) {
          case 0:
            x = corners[0].x + cornerOffset;
            y = corners[0].y + cornerOffset;
            textAnchor = 'start';
            dominantBaseline = 'hanging';
            break;
          case 1:
            x = corners[1].x - cornerOffset;
            y = corners[1].y + cornerOffset;
            textAnchor = 'end';
            dominantBaseline = 'hanging';
            break;
          case 2:
            x = corners[3].x + cornerOffset;
            y = corners[3].y - cornerOffset;
            textAnchor = 'start';
            dominantBaseline = 'ideographic';
            break;
          case 3:
            x = corners[2].x - cornerOffset;
            y = corners[2].y - cornerOffset;
            textAnchor = 'end';
            dominantBaseline = 'ideographic';
            break;
          default:
            break;
        }
      } else if (num.position === 'side' && num.sideIndex !== undefined) {
        switch (num.sideIndex) {
          case 0:
            y = corners[0].y + cellSize * 0.15;
            dominantBaseline = 'hanging';
            break;
          case 1:
            x = corners[1].x - cellSize * 0.15;
            textAnchor = 'end';
            break;
          case 2:
            y = corners[2].y - cellSize * 0.15;
            dominantBaseline = 'ideographic';
            break;
          case 3:
            x = corners[0].x + cellSize * 0.15;
            textAnchor = 'start';
            break;
          default:
            break;
        }
      } else {
        const yOffset = fontSize * 0.05;
        y += yOffset;
      }

      elements.push(
        <text
          key={num.id}
          x={x}
          y={y}
          fill={lineColor}
          fontSize={fontSize}
          fontFamily="Helvetica, Verdana, Arial, sans-serif"
          fontWeight="normal"
          textAnchor={textAnchor}
          dominantBaseline={dominantBaseline}
        >
          {num.value}
        </text>
      );
    });

    return elements;
  }, [digits, grid, activeTopology, cellSize, lineColor, workspaceRing, workspaceNumbers, puzzle.problem, currentSchemaId]);

  if (!isSolverMode || !solverResult || (useTopology && !topology)) return null;

  return (
    <g className="solver-layer" opacity={workspaceWallColors ? 1 : 0.9}>
      {surfaces}
      {numberedLineProfile(currentSchemaId) === 'keywest' ? (
        // Bridges are single cell steps. Leave the printed islands and
        // their digits clear without changing the recorded endpoints.
        <g strokeDasharray={`${cellSize * .32} ${cellSize * .68}`} strokeDashoffset={-cellSize * .34}>
          {lines}
        </g>
      ) : lines}
      {currentSchemaId === 'firefly' && <g className="beam-ends">
        {Object.values(puzzle.problem.numbers).map(n => {
          const point = resolveBoardPoint(n.cellId, 'cell', { grid, useTopology, topology })?.position;
          return point && <ArrowSite key={n.id} pid="firefly" point={point} size={cellSize}
            value={n.value} direction={n.direction} />;
        })}
      </g>}
      {currentSchemaId === 'armyants' && <g className="ant-starts">
        {Object.values(puzzle.problem.numbers).map(n => {
          const point = resolveBoardPoint(n.cellId, 'cell', { grid, useTopology, topology })?.position;
          return point && <AntRank key={n.id} start point={point} size={cellSize} text={n.value} color="#171717" />;
        })}
      </g>}
      {(currentSchemaId === 'firewalk' || currentSchemaId === 'nanameguri') && !isPartialResult &&
        <RouteBends diagonal={currentSchemaId === 'nanameguri'} grid={grid} useTopology={useTopology} topology={topology}
          problem={puzzle.problem} answer={solverResult} color={lineColor} />}
      {symbols}
      {numbers}
    </g>
  );
};

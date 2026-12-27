import { AreaMark } from './AreaMark';
import { Boat } from './PointMarks';
import { PencilTip } from './PencilTip';
import { contactClue } from '../../constraints/schemas/coloring';
import { coffeeTone } from '../../constraints/helpers/circlePaths';
import { dotTone, guideSymbol } from '../../constraints/helpers/fillMarks';
import { ContactDot, GuideMark, MazeMark } from './ContactDot';
import { circleClue } from '../../utils/circleClues';
import { entryProfile, fillProfile } from '../../constraints/inputProfile';
import { entrySymbol } from '../../constraints/helpers/entryClues';
import { siteMark } from '../../constraints/helpers/digitSites';
import { lattice } from '../../constraints/helpers/lattice';
import { getCellCenter } from '../../utils/gridUtils';
import { lineMarker } from '../../constraints/helpers/wallColors';
import { CellLetter } from './CellLetter';
import { WallMarker } from './WallMarker';
import { placedCellHint, symbolSet } from '../../constraints/helpers/cellHints';
import { ArrowBSymbol, ArrowCrossSymbol } from './symbols/ArrowSymbols';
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
    currentSchemaId, workspaceCount, workspaceSymbolReading, workspaceCircleShade, workspacePointCells, workspaceNumbers } = useCanvasRenderState();
  const { cellSize } = grid;

  const textColor = useMemo(() => createTextColorResolver(puzzle, showProblemLayer, showAnswerLayer, { backgroundColor: grid.backgroundColor, trialStage, trialStack }), [puzzle, showProblemLayer, showAnswerLayer, grid.backgroundColor, trialStage, trialStack]);

  const isVisible =
    (layer === 'problem' && showProblemLayer) ||
    (layer === 'answer' && showAnswerLayer);

  const symbols = useMemo(() => {
    if (!isVisible) return null;

    const layerData = puzzle[layer];
    const elements: React.ReactElement[] = [];

    const shading = layer === 'problem' ? fillProfile(currentSchemaId)?.clue : undefined;
    const entry = layer === 'problem' && entryProfile(currentSchemaId);
    const sites = entry === 'circles' ? 'circles' :
      layer === 'problem' && currentSchemaId === null ? workspaceNumbers?.answer?.sites : undefined;
    if (sites === 'circles') {
      // The gray cells are the complement of the printed circles. Derive
      // them on each render so edits need no synthetic surface records.
      const active = new Set(Object.values(layerData.numbers).map(n => n.cellId));
      for (const s of Object.values(layerData.symbols)) if (siteMark(sites, s)) active.add(s.cellId);
      const board = lattice({ grid, topology, puzzle, referenceMode: useTopology ? 'topology' : 'grid' });
      if (board) for (const { id, row, col } of board.cells.values()) {
        if (active.has(id)) continue;
        const center = useTopology ? topology?.cells.get(id)?.center : getCellCenter(row, col, grid);
        if (center) elements.push(<rect key={'inactive:' + id} data-digit-site="inactive"
          x={center.x - cellSize * 0.48} y={center.y - cellSize * 0.48}
          width={cellSize * 0.96} height={cellSize * 0.96} fill="#a5a5a5" />);
      }
    }

    const marks = Object.values(layerData.symbols);
    const goal = shading === 'guide' ? marks.find(s => s.symbolType === guideSymbol.star && s.pointType === 'cell') : undefined;
    const shared = goal && marks.some(s => s !== goal && s.pointType === 'cell' && s.cellId === goal.cellId);
    marks.forEach((symbol: SymbolElement) => {
      const target = resolveBoardPoint(symbol.cellId, symbol.pointType, { grid, useTopology, topology });
      const center = target?.position;

      if (!center) return;

      if (layer === 'problem' && currentSchemaId === null && target.type === 'cell') {
        if (workspaceNumbers?.problem?.overlay === 'black') {
          if (!Object.values(puzzle.problem.numbers).some(n => n.cellId === symbol.cellId && n.position === 'center'))
            elements.push(<AreaMark key={symbol.id} x={center.x} y={center.y} size={cellSize} dark={symbol.symbolType === 'circle-filled'} />);
          return;
        }
        if (workspacePointCells === 'boat' && symbol.symbolType === 'boat') {
          elements.push(<Boat key={symbol.id} x={center.x} y={center.y} size={cellSize} color={symbol.color} />);
          return;
        }
        if (workspaceCircleShade && (symbol.symbolType === 'circle' || symbol.symbolType === 'circle-filled')) {
          const background = workspaceCircleShade !== 'only';
          const dark = symbol.symbolType === 'circle-filled';
          elements.push(<g key={symbol.id} data-circle-shade={workspaceCircleShade}>
            {background && <rect x={center.x - cellSize * .485} y={center.y - cellSize * .485}
              width={cellSize * .97} height={cellSize * .97} fill="#252525" />}
            <circle cx={center.x} cy={center.y} r={cellSize * .345} strokeWidth={cellSize * .043}
              fill={workspaceCircleShade === 'both' && !dark ? 'white' : 'none'} stroke={background ? 'white' : '#171717'} />
          </g>);
          return;
        }
      }
      if (currentSchemaId === 'pencils' && target.type === 'cell') {
        elements.push(<PencilTip key={symbol.id} shape={symbol.symbolType} center={center}
          cellSize={cellSize} color={layer === 'problem' ? '#171717' : '#008000'} />);
        return;
      }
      if (layer === 'problem' && currentSchemaId === 'coffeemilk' && target.type === 'cell') {
        const tone = coffeeTone(symbol.symbolType);
        if (tone) elements.push(<circle key={symbol.id} data-coffee-circle={tone}
          cx={center.x} cy={center.y} r={cellSize * 0.35} stroke="#171717" strokeWidth={cellSize * .04}
          fill={tone === 'gray' ? '#b5b5b5' : tone === 'white' ? 'white' : '#171717'} />);
        return;
      }
      if (shading && contactClue(shading)) {
        const tone = dotTone(shading, symbol.symbolType);
        if (tone) elements.push(<ContactDot key={symbol.id} center={center} size={cellSize} tone={tone} />);
        return;
      }
      if (shading === 'maze' && target.type === 'cell') {
        elements.push(<MazeMark key={symbol.id} center={center} size={cellSize} symbol={symbol.symbolType} />);
        return;
      }
      if (shading === 'guide' && target.type === 'cell') {
        elements.push(<GuideMark key={symbol.id} center={center} size={cellSize}
          symbol={symbol.symbolType} shared={!!shared && goal?.cellId === symbol.cellId} />);
        return;
      }
      if (shading === 'snake' && target.type === 'cell' && circleClue(symbol.symbolType)) {
        const end = circleClue(symbol.symbolType) === 'black';
        elements.push(<g key={symbol.id} data-snake-clue={end ? 'end' : 'middle'}>
          <rect x={center.x - cellSize / 2} y={center.y - cellSize / 2} width={cellSize} height={cellSize} fill="#171717" />
          <circle cx={center.x} cy={center.y} r={cellSize * .29} fill={end ? '#171717' : 'white'}
            stroke="white" strokeWidth={cellSize * .055} />
        </g>);
        return;
      }
      const hint = entry && entrySymbol(entry, symbol);
      if (target.type === 'edge' && (hint === 'white' || hint === 'black')) {
        elements.push(<circle key={symbol.id} data-edge-dot={hint} cx={center.x} cy={center.y} r={cellSize * 0.115}
          fill={hint === 'white' ? 'white' : '#171717'} stroke="#171717" strokeWidth={cellSize * 0.035} />);
        return;
      }
      if (target.type === 'cell' && hint === 'required') {
        elements.push(<text key={symbol.id} data-required-cell="" x={center.x - cellSize * 0.32}
          y={center.y - cellSize * 0.3} textAnchor="middle" dominantBaseline="central" fill="#171717"
          fontSize={cellSize * 0.3} fontWeight="bold">?</text>);
        return;
      }
      if (sites && target.type === 'cell') {
        const mark = siteMark(sites, symbol);
        if (mark === 'stone' || mark === 'circle') {
          const offset = mark === 'stone' ? cellSize * 0.31 : 0;
          elements.push(<circle key={symbol.id} data-digit-site={mark} cx={center.x - offset} cy={center.y - offset}
            r={cellSize * (mark === 'stone' ? 0.12 : 0.39)} stroke="#171717" strokeWidth={cellSize * 0.038}
            fill={mark === 'stone' ? '#171717' : 'none'} />);
          return;
        }
        if (mark === 'some-number' || mark === 'no-number') {
          const offset = mark === 'some-number' ? cellSize * 0.31 : 0;
          const half = cellSize * (mark === 'some-number' ? 0.115 : 0.17);
          elements.push(<rect key={symbol.id} data-digit-site={mark} x={center.x - offset - half}
            y={center.y - offset - half} width={half * 2} height={half * 2} stroke="#171717"
            strokeWidth={cellSize * 0.04} fill={mark === 'some-number' ? '#171717' : 'white'} />);
          return;
        }
      }

      const overlay = layer === 'problem' && currentSchemaId === null && workspaceNumbers?.problem?.overlay;
      if ((overlay === 'chain' || overlay === 'balance') &&
          target.type === 'cell' && (symbol.symbolType === 'circle' || symbol.symbolType === 'circle-filled')) {
        const dark = symbol.symbolType === 'circle-filled';
        elements.push(<circle key={symbol.id} cx={center.x} cy={center.y} r={cellSize * 0.35}
          stroke="#171717" strokeWidth={cellSize * 0.04} fill={dark ? '#171717' : '#ffffff'} />);
        return;
      }
      if (layer === 'problem' && currentSchemaId === null && workspaceNumbers?.problem?.clueFrame === 'piece' &&
          target.type === 'cell' && symbol.symbolType === 'circle') {
        elements.push(<rect key={symbol.id} x={center.x - cellSize * .35} y={center.y - cellSize * .35}
          width={cellSize * .7} height={cellSize * .7} fill="white" stroke="#171717" strokeWidth={cellSize * .04} />);
        return;
      }
      if (overlay === 'circle' && target.type === 'cell' && symbol.symbolType === 'circle') {
        elements.push(<circle key={symbol.id} cx={center.x} cy={center.y} r={cellSize * 0.326}
          stroke={textColor(symbol.cellId, symbol.color)} strokeWidth={cellSize * 0.038} fill="none" />);
        return;
      }

      if (layer === 'answer' && currentSchemaId === null && workspaceCount && lineMarker(workspaceCount) &&
          target.type === 'cell') {
        elements.push(<WallMarker key={symbol.id} count={workspaceCount}
          shape={symbol.symbolType} center={center} cellSize={cellSize} />);
        return;
      }

      if (layer === 'problem' && currentSchemaId === null && workspaceSymbolReading && target.type === 'cell') {
        const hint = placedCellHint(symbol, workspaceSymbolReading);
        if (hint && workspaceSymbolReading === 'wall-arrows') {
          elements.push(<g key={symbol.id} data-wall-arrow={hint.token}>
            <rect x={center.x - cellSize / 2} y={center.y - cellSize / 2} width={cellSize} height={cellSize} fill="#171717" />
            {hint.item.k === 'arrow' && <ArrowBSymbol x={center.x} y={center.y} size={cellSize * 0.82}
              rotation={hint.rotation} color="#ffffff" />}
          </g>);
          return;
        }
        if (hint?.item.k === 'maze') {
          elements.push(<text key={symbol.id} data-maze={hint.token}
            x={center.x} y={center.y} fontSize={cellSize * (hint.token === 'start-finish' ? .42 : .63)}
            textAnchor="middle" dominantBaseline="central" fill="#171717" fontWeight="bold">{hint.item.t}</text>);
          return;
        }
        if (hint?.item.k === 'target') {
          const shared = hint.token !== 'star';
          const right = center.x + cellSize * .23;
          elements.push(<g key={symbol.id} data-guide={hint.token}>
            <text x={center.x - cellSize * (shared ? .19 : 0)} y={center.y} textAnchor="middle"
              dominantBaseline="central" fontSize={cellSize * (shared ? .56 : .73)} fill="#171717">★</text>
            {shared && (hint.item.t ?
              <text x={right} y={center.y} fill="#171717" textAnchor="middle" dominantBaseline="central"
                fontSize={cellSize * .45}>{hint.item.t}</text> :
              <ArrowBSymbol x={right} y={center.y} size={cellSize * .48} rotation={hint.rotation} color="#171717" />)}
          </g>);
          return;
        }
        if (hint?.item.k === 'bend') {
          elements.push(<circle key={symbol.id} data-bend="" cx={center.x} cy={center.y} r={cellSize * 0.33}
            stroke="#171717" strokeWidth={cellSize * 0.034} fill="none" />);
          return;
        }
        if (symbolSet(workspaceSymbolReading).given && hint?.item.t) {
          elements.push(<CellLetter key={symbol.id} side="black" value={hint.item.t} center={center} cellSize={cellSize} given />);
          return;
        }
        if (hint?.item.k === 'sym' || hint?.item.k === 'ctext') {
          const color = textColor(symbol.cellId, '#000000');
          const { tool } = symbolSet(workspaceSymbolReading);
          if (tool === 'fish') {
            // The target must contrast with both the shading and an incoming stroke.
            const ink = color === '#ffffff' ? '#000000' : '#ffffff';
            elements.push(<g key={symbol.id} data-cell-glyph={hint.item.t}
              transform={`translate(${center.x} ${center.y}) scale(${cellSize / 40})`}>
              <path d="M-15 0 Q-5 -15 8 -3 L15 -8 V8 L8 3 Q-5 15 -15 0Z"
                fill={color} stroke={ink} strokeWidth={2.2} strokeLinejoin="round" />
              <circle cx={-7} cy={-1} r={1.7} fill={ink} />
            </g>);
            return;
          }
          const piece = tool === 'piece';
          // A path can terminate at a letter. Leave a narrow margin
          // around the stroke, including on a shaded cell.
          elements.push(<text key={symbol.id} data-cell-glyph={hint.item.t} x={center.x} y={center.y}
            textAnchor="middle" dominantBaseline="central" fontWeight={hint.item.v ? 700 : 500}
            fontSize={cellSize * (piece ? 0.8 : 0.66)} fill={color}
            fontFamily={piece ? "'Segoe UI Symbol', 'Apple Symbols', 'Noto Sans Symbols 2', sans-serif" : undefined} stroke={color === '#ffffff' ? '#000000' : '#ffffff'}
            strokeWidth={cellSize * 0.07} paintOrder="stroke">{hint.item.t}</text>);
          return;
        }
        if (hint?.directions) {
          elements.push(<g key={symbol.id} data-arrow-clue={hint.token} transform={`translate(${center.x} ${center.y})`}>
            <ArrowCrossSymbol x={0} y={0} rotation={0} size={cellSize * 0.88} color={textColor(symbol.cellId, '#000000')}
              directions={symbol.directions} />
          </g>);
          return;
        }
        if (hint?.item.k === 'arrow') {
          elements.push(<g key={symbol.id} data-arrow-clue={hint.token}>
            <ArrowBSymbol x={center.x} y={center.y} size={cellSize * 0.82} rotation={hint.rotation}
              color="#000000" fillColor={hint.item.t === 'w' ? '#ffffff' : undefined} />
          </g>);
          return;
        }
        if (hint?.item.k === 'circle') {
          const clue = hint.token === 'gray' ? 'gray' : hint.item.v === 1 ? 'black' : 'white';
          // Keep a contrasting rim even when the answer underneath is black.
          const dark = clue === 'black';
          elements.push(<circle key={symbol.id} data-circle-clue={clue} cx={center.x} cy={center.y}
            r={cellSize * 0.28} fill={dark ? '#000000' : clue === 'gray' ? '#999999' : '#ffffff'}
            stroke={dark ? '#ffffff' : '#000000'} strokeWidth={cellSize * 0.045} />);
          return;
        }
      }
      const sizeMultiplier = shading === 'camps' && symbol.symbolType === 'treePine'
        ? 0.8 : resolveSymbolSize(symbol.size);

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
  }, [puzzle, layer, grid, cellSize, isVisible, useTopology, topology, textColor, currentSchemaId, workspaceCount, workspaceSymbolReading, workspaceCircleShade, workspacePointCells, workspaceNumbers]);

  if (!isVisible) return null;

  return <g className={`symbol-layer-${layer}`}>{symbols}</g>;
};

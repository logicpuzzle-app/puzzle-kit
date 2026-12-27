import { drawsRetainedCells, retainedCell } from '../../utils/retainedCell';
import { SegmentDigit } from './SegmentDigit';
import { readSegmentGroup } from '../../constraints/helpers/segmentClues';
import { ConcentricHint } from './ConcentricHint';
import { CircleClue, WhiteDigit } from './CircleDigit';
import { usesWallDigits } from '../../constraints/helpers/wallColors';
import { digitSize, presetDigits, sharedDigitCells } from './digitSize';
import { SharedDigit } from './SharedDigit';
import { CellLetter } from './CellLetter';
import { WallDigit } from './WallDigit';
import { circledCells, hintPosition } from './ringHintLayout';
import { createTextColorResolver } from '../../utils/textContrast';
import React, { useMemo } from 'react';
import { useCanvasRenderState } from '../../hooks/useCanvasRenderState';
import { lifts, stopClue } from '../../constraints/helpers/floorMarks';
import { pipeTypes } from '../../constraints/helpers/wallPipes';
import { ArrowSite } from './ArrowSite';
import { isArrowPuzzle } from '../../constraints/schemas/arrowClues';
import { BoxDestinations } from './BoxDestinations';
import { AntRank } from './AntRank';
import { antArrivals } from '../../constraints/validators/lines';
import { resolveBoardPoint } from '../../utils/lineReferences';
import { useSolverNumbers } from './useSolverNumbers';
import { getCellCenter, getCellCorners, getCellIndexById } from '../../utils/gridUtils';
import type { NumberElement, LayerType, Point } from '../../types';
import type { TopologyVertex } from '../../utils/gridTopology';
import { isDirectionalNumber } from '../../utils/numberEntries';
import { elbowArrows, unusedSquare } from '../../constraints/helpers/divisionClues';
import { compassCounts } from '../../constraints/helpers/compassClues';
import { entryProfile, numberedLineProfile, roomLoopProfile, terrainProfile, divisionProfile, clueNumbers, usesRingClues } from '../../constraints/inputProfile';
import { lattice } from '../../constraints/helpers/lattice';
import { isWritten, type WrittenReading } from '../../constraints/helpers/writtenClues';
import { gateClue } from '../../constraints/helpers/gateMarks';
import { SlalomMark } from './SlalomMark';
import { mirrorClue } from '../../constraints/helpers/reflectClues';
import { CellSign } from './RoomSignIcon';
import { ReflectMark } from './ReflectMark';
import { DirectionHint } from './DirectionHint';
import { concentricClue, hasWallCaption, isDirectionFormat, readRingInput, wallCaptionKeys, wallHintParts } from '../../constraints/helpers/runValues';
import { storedRings } from '../../constraints/helpers/runClues';

interface NumberLayerProps {
  layer: LayerType;
}

type DominantBaseline = 'auto' | 'middle' | 'hanging' | 'ideographic';

function wallHint(text: string, center: Point, cellSize: number) {
  const { center: digits, caption } = wallHintParts(text);
  // The caption belongs to the upper left. Draw the circles as geometry
  // so fonts without enclosed numerals cannot change the clue meaning.
  const side = digits.length === 1 ? 0.48 : digits.length === 2 ? 0.38 : 0.28;
  return <>
    <g data-wall-caption={caption.join('')}>
      {caption.map((value, i) => {
        const x = center.x + (-0.317 + 0.30 * i) * cellSize;
        const y = center.y - 0.307 * cellSize;
        return <g key={i}>
          <circle cx={x} cy={y} r={cellSize * 0.138} fill="none" stroke="currentColor" strokeWidth={cellSize * 0.025} />
          <text dominantBaseline="central" x={x} y={y} fontSize={cellSize * 0.24}>{wallCaptionKeys.indexOf(value) + 1}</text>
        </g>;
      })}
    </g>
    {digits.map((digit, i) => <text key={i} dominantBaseline="central" fontSize={side * cellSize}
      x={center.x + (i - (digits.length - 1) / 2) * 0.31 * cellSize} y={center.y + 0.127 * cellSize}>{digit}</text>)}
  </>;
}

function writtenHint(text: string, format: WrittenReading, center: Point, cellSize: number) {
  if (format === 'latin-letters') {
    const runs = text.split('·');
    const longest = Math.max(...runs.map(s => s.length));
    // Keep one line per run. Wrapping a long word would turn it into
    // two clues, so fit its width separately from the letter height.
    const size = Math.min(0.55, 0.70 / runs.length, 1.78 / longest) * cellSize;
    return <>
      <rect x={center.x - cellSize * 0.47} y={center.y - cellSize * 0.47} width={cellSize * 0.94}
        height={cellSize * 0.94} fill="#e7e4dd" />
      {runs.map((s, i) => <text key={i} data-letter-run={s} dominantBaseline="central" fontWeight={600}
        textLength={Math.min(0.88 * cellSize, 0.78 * size * s.length)} lengthAdjust="spacingAndGlyphs"
        fontSize={size} x={center.x} y={center.y + (i - (runs.length - 1) / 2) * size * 1.32}>{s}</text>)}
    </>;
  }
  const pairs = format === 'ordered-colors' ? text.split('·') : [];
  const lines = pairs.length > 2 ? [pairs.slice(0, 2).join('·'), pairs.slice(2).join('·')] : [text];
  // Keep each pair and each arithmetic expression on the same line.
  const width = format === 'hint-parity' ? 0.84 : format === 'substitute-letters' ? 1.05 : 1.3;
  const size = Math.min(0.56, width / Math.max(...lines.map(line => line.length)));
  return lines.map((line, i) => <text key={i} dominantBaseline="central" fontSize={cellSize * size}
    x={center.x} y={center.y + (i - (lines.length - 1) / 2) * cellSize * 0.36}>{line}</text>);
}

export const NumberLayer: React.FC<NumberLayerProps> = ({ layer }) => {
  const state = useCanvasRenderState();
  const { grid, puzzle, showProblemLayer, showAnswerLayer, trialStage, trialStack, useTopology, topology, currentSchemaId, workspaceRing, workspaceNumbers } = state;
  const covered = useSolverNumbers(state, layer === 'answer')?.centers;
  const { cellSize } = grid;

  const textColor = useMemo(() => createTextColorResolver(puzzle, showProblemLayer, showAnswerLayer, { backgroundColor: grid.backgroundColor, trialStage, trialStack }), [puzzle, showProblemLayer, showAnswerLayer, grid.backgroundColor, trialStage, trialStack]);

  const isVisible =
    (layer === 'problem' && showProblemLayer) ||
    (layer === 'answer' && showAnswerLayer);

  const numbers = useMemo(() => {
    if (!isVisible) return null;

    const layerData = puzzle[layer];
    const elements: React.ReactElement[] = [];
    const preset = presetDigits(currentSchemaId);
    const shared = currentSchemaId === null && sharedDigitCells(workspaceNumbers, puzzle.problem);
    const sightCells = layer === 'problem' && currentSchemaId === null && workspaceNumbers?.problem?.sight
      ? new Set(Object.values(layerData.numbers).filter(n => n.position === 'corner' && n.cornerIndex === 1)
        .map(n => n.cellId)) : undefined;

    const circles = layer === 'answer' && currentSchemaId === null && workspaceRing === 'circle-lengths'
      ? circledCells(puzzle.problem) : undefined;
    const collection = layer === 'problem' && currentSchemaId === null && workspaceRing;
    const ring = collection || layer === 'problem' && usesRingClues(currentSchemaId);
    const stored = ring && layerData.tapaClues ? storedRings(layerData) : null;
    const hints: React.ReactElement[] = [];
    if (stored?.size) {
      const board = lattice({ grid, topology, puzzle, referenceMode: useTopology ? 'topology' : 'grid' });
      for (const [id, entry] of stored) {
        const cell = board?.cells.get(id);
        if (!cell) continue;
        const center = useTopology ? topology?.cells.get(id)?.center : getCellCenter(cell.row, cell.col, grid);
        if (!center) continue;
        const text = entry?.values?.join(',') ?? '!';
        const size = cellSize * Math.min(0.5, 1.45 / text.length);
        hints.push(<text key={id} dominantBaseline="central" x={center.x} y={center.y} fontSize={size}
          fill={textColor(id, '#000000')}>{text}</text>);
      }
    }
    const islands: React.ReactElement[] = [];
    if (layer === 'problem' && numberedLineProfile(currentSchemaId) === 'keywest') {
      const board = lattice({ grid, topology, puzzle, referenceMode: useTopology ? 'topology' : 'grid' });
      for (const [id, cell] of board?.cells ?? []) {
        const center = useTopology ? topology?.cells.get(id)?.center : getCellCenter(cell.row, cell.col, grid);
        if (center) islands.push(<circle key={id} cx={center.x} cy={center.y} r={cellSize * 0.34}
          fill="#fff" stroke="#171717" strokeWidth={cellSize * 0.035} />);
      }
    }
    const division = layer === 'problem' ? divisionProfile(currentSchemaId) : undefined;
    const entry = entryProfile(currentSchemaId);
    const signs = division === 'sign' || entry === 'signs' || entry === 'directions';
    const presetClues = layer === 'problem' && currentSchemaId ? preset ?? clueNumbers(currentSchemaId) : undefined;
    const showNurimisakiCircles = currentSchemaId === 'nurimisaki' && layer === 'problem';

    if (currentSchemaId === 'yajisoko' && layer === 'answer' && !covered) {
      elements.push(<BoxDestinations key="boxes" grid={grid} useTopology={useTopology} topology={topology}
        puzzle={puzzle} color="#008000" />);
    }
    if (currentSchemaId === 'armyants' && layer === 'answer' && !covered) {
      const context = { grid, useTopology, topology };
      const ends = antArrivals({ ...context, puzzle, referenceMode: useTopology ? 'topology' : 'grid' });
      if (ends?.size) {
        const written = new Set(Object.values(layerData.numbers).map(n => n.cellId));
        const starts = new Set(Object.values(puzzle.problem.numbers).map(n => n.cellId));
        elements.push(<g key="arrivals" className="ant-arrivals">{Array.from(ends, ([id, rank]) => {
          if (written.has(id) || starts.has(id)) return null;
          const point = resolveBoardPoint(id, 'cell', context)?.position;
          return point && <AntRank key={id} point={point} size={cellSize} text={rank === -1 ? '?' : String(rank)}
            color={textColor(id, '#008000')} />;
        })}</g>);
      }
    }
    const site = layer === 'problem' && isArrowPuzzle(currentSchemaId) ? currentSchemaId : null;
    Object.values(layerData.numbers).forEach((num: NumberElement) => {
      if (num.position === 'center' && (stored?.has(num.cellId) || covered?.has(num.cellId))) return;
      if (!site && isDirectionalNumber(num)) {
        return;
      }
      let center: Point;
      let corners: Point[];

      const context = { grid, useTopology, topology };
      if (drawsRetainedCells(context)) {
        const cell = retainedCell(num.cellId, context);
        if (!topology || !cell) return;

        center = cell.center;

        // Get corners from topology vertices
        corners = cell.boundaryVertices
          .map(vId => topology.vertices.get(vId))
          .filter((v): v is TopologyVertex => v !== undefined)
          .map(v => v.position);

        // Ensure we have 4 corners for corner/side positioning
        if (corners.length < 4) {
          // Fallback to center for all corners
          corners = [center, center, center, center];
        }
      } else {
        // Standard mode
        const index = getCellIndexById(num.cellId, grid);
        if (!index) return;

        center = getCellCenter(index.row, index.col, grid);
        corners = getCellCorners(index.row, index.col, grid);
      }
      if (site && num.position === 'center') {
        elements.push(<ArrowSite key={num.id} pid={site} point={center} size={cellSize}
          value={num.value} direction={num.direction} clueShade={num.clueShade} />);
        return;
      }
      if (shared && shared.has(num.cellId) && num.position === 'center') {
        elements.push(<SharedDigit key={num.id} value={num.value} hint={layer === 'problem'}
          color={textColor(num.cellId, num.color)} center={center} cellSize={cellSize} />);
        return;
      }
      if (circles && num.position === 'center') {
        elements.push(<WhiteDigit key={num.id} value={num.value} circle={circles.has(num.cellId)}
          center={center} cellSize={cellSize} />);
        return;
      }
      if (layer === 'answer' && currentSchemaId === null && num.position === 'center' && workspaceNumbers?.answer?.letters) {
        elements.push(<CellLetter key={num.id} value={num.value} side={workspaceNumbers.answer.letters}
          center={center} cellSize={cellSize} />);
        return;
      }
      if (layer === 'answer' && currentSchemaId === null && usesWallDigits(workspaceRing) && num.position === 'center') {
        elements.push(<WallDigit key={num.id} value={num.value} center={center} cellSize={cellSize} />);
        return;
      }
      if (collection && num.position === 'center') {
        const pair = collection === 'concentric-runs' && concentricClue(num.value);
        if (pair) {
          hints.push(<ConcentricHint key={num.id} center={center} cellSize={cellSize}
            inner={pair.inner} outer={pair.outer} ink={textColor(num.cellId, num.color)} />);
          return;
        }
        if (collection === 'missing-segments') {
          const masks = readSegmentGroup(num.value);
          if (masks) {
            hints.push(<g key={num.id} data-segment-clue={num.value} color={textColor(num.cellId, num.color)}>
              {masks.map((mask, i) => {
                const [dx, dy] = hintPosition(masks.length, i);
                const height = cellSize * (masks.length === 1 ? 0.64 : masks.length === 2 ? 0.37 : 0.32);
                return <SegmentDigit key={i} mask={mask} height={height}
                  x={center.x + dx * cellSize} y={center.y + dy * cellSize} />;
              })}
            </g>);
            return;
          }
        }
        const hint = readRingInput(num.value, collection) ?? ['!'];
        const paired = collection === 'paired-walls';
        const quadrant = collection === 'quadrant-hints';
        const values = quadrant && /^[OAPC]+$/.test(String(hint[0])) ? [...String(hint[0])] :
          paired || quadrant ? String(hint[0]).split(',') : hint;
        const digits = Math.max(...values.map(v => String(v).length));
        const size = values.length === 1 ? Math.min(0.56, 1.3 / digits) :
          values.length <= 4 ? Math.min(0.42, 0.57 / digits) : Math.min(0.28, 0.43 / digits);
        const ink = textColor(num.cellId, num.color);
        hints.push(<g key={num.id} aria-label={values.join(',')} fill={ink} color={ink}
          fontSize={cellSize * size}>
          {collection === 'circle-lengths' ? <CircleClue text={String(hint[0])} center={center} cellSize={cellSize} /> :
            paired && hasWallCaption(String(hint[0])) ? wallHint(String(hint[0]), center, cellSize) :
            isDirectionFormat(collection) && digits > 1 ?
            <DirectionHint text={String(values[0])} format={collection} center={center} cellSize={cellSize} /> :
            isWritten(collection) ? writtenHint(String(values[0]), collection, center, cellSize) : values.map((value, i) => {
              const [dx, dy] = hintPosition(values.length, i);
              return <text key={i} dominantBaseline="central" x={center.x + dx * cellSize} y={center.y + dy * cellSize}>{value}</text>;
            })}
        </g>);
        return;
      }
      const fontSize = digitSize(num, cellSize, currentSchemaId === null ? workspaceNumbers?.answer : preset);

      if (sightCells && num.position === 'corner' && num.cornerIndex === 1) {
        const x = center.x + cellSize * 0.26, y = center.y - cellSize * 0.26;
        const half = cellSize * 0.20;
        elements.push(<g key={num.id} data-sight-clue={num.value}>
          <rect x={x - half} y={y - half} width={half * 2} height={half * 2}
            stroke="#185582" strokeWidth={cellSize * 0.024} fill="#eff8ff" />
          <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fill="#123d5e"
            fontSize={cellSize * Math.min(0.32, 0.54 / num.value.length)} fontWeight="bold">{num.value}</text>
        </g>);
        return;
      }
      const spec = layer === 'problem' && num.position === 'center' ?
        (currentSchemaId === null ? workspaceNumbers?.problem : presetClues) : undefined;
      if (spec && currentSchemaId === 'balloon') {
        // A string begins at the center. Keep its first stroke visible
        // without running it through the area or the question mark.
        elements.push(<text key={num.id} data-balloon-area={num.value}
          x={center.x} y={center.y} textAnchor="middle" dominantBaseline="central"
          fontWeight="bold" fontSize={cellSize * Math.min(.64, 1.26 / num.value.length)}
          fill="#171717" stroke="#fff" paintOrder="stroke" strokeLinejoin="round"
          strokeWidth={cellSize * .095}>{num.value}</text>);
        return;
      }
      if (spec?.clueFrame === 'floor') {
        const mark = stopClue(num.value);
        const lift = lifts.find(key => key === num.value);
        const label = mark ? (mark.stop === 'start' ? 'S' : 'G') + mark.floor : num.value;
        // Place floor numbers above the route so turns stay visible.
        elements.push(<g key={num.id} data-floor-clue={num.value}
          transform={'translate(' + center.x + ' ' + center.y + ') scale(' + cellSize / 100 + ')'}>
          {lift ? <>
            <rect x={-47} y={-47} width={94} height={94} fill="#526477" opacity={0.21} />
            <g fill="none" stroke="#101e31" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round">
              <path d="M-26 -42V-10" />
              {lift !== 'lift-down' && <path d="M-37 -31L-26 -42L-15 -31" />}
              {lift !== 'lift-up' && <path d="M-37 -21L-26 -10L-15 -21" />}
            </g>
          </> : <text x={-43} y={-10} fill="#151923" fontWeight="bold"
            stroke="white" paintOrder="stroke" strokeWidth={3}
            fontSize={Math.min(39,132/label.length)}>{label}</text>}
        </g>);
        return;
      }
      if (spec && numberedLineProfile(currentSchemaId) === 'herugolf' && (num.value === 'water' || num.value === 'hole')) {
        elements.push(<g key={num.id} data-golf-clue={num.value}
          transform={'translate(' + center.x + ' ' + center.y + ') scale(' + cellSize / 100 + ')'}>
          {num.value === 'hole' ? <>
            <circle r={36} fill="#273648" />
            <text textAnchor="middle" dominantBaseline="central" fill="white" fontWeight="bold" fontSize={46}>H</text>
          </> : <>
            <rect x={-48} y={-48} width={96} height={96} fill="#52b3e7" opacity={0.33} />
            <path d="M-40 22q10 -8 20 0t20 0t20 0t20 0M-40 33q10 -8 20 0t20 0t20 0t20 0" fill="none" stroke="#116897" strokeWidth={4} />
          </>}
        </g>);
        return;
      }
      if (spec && numberedLineProfile(currentSchemaId) === 'loopsp') {
        const pipe = pipeTypes.find(p => p.mark === num.value);
        if (pipe) {
          // The transparent channel leaves the player's strokes visible.
          const path = {
            'pipe-cross': 'M-50 -13H-13V-50 M13 -50V-13H50 M50 13H13V50 M-13 50V13H-50',
            'pipe-lr': 'M-50 -13H50 M-50 13H50',
            'pipe-ud': 'M-13 -50V50 M13 -50V50',
            'pipe-ur': 'M-13 -50V13H50 M13 -50V-13H50',
            'pipe-lu': 'M13 -50V13H-50 M-13 -50V-13H-50',
            'pipe-dl': 'M13 50V-13H-50 M-13 50V13H-50',
            'pipe-rd': 'M-13 50V-13H50 M13 50V13H50',
          };
          elements.push(<path key={num.id} data-loop-pipe={pipe.mark} d={path[pipe.mark]}
            transform={'translate(' + center.x + ' ' + center.y + ') scale(' + cellSize / 100 + ')'}
            stroke="#474747" strokeLinejoin="round" strokeWidth={4.5} fill="none" />);
          return;
        }
      }
      if (spec?.clueFrame === 'gate') {
        const hint = gateClue(num.value);
        if (!hint) return;
        elements.push(<g key={num.id} data-slalom={num.value} color={textColor(num.cellId, num.color)}
          transform={'translate(' + center.x + ' ' + center.y + ') scale(' + cellSize / 100 + ')'}>
          <SlalomMark {...hint} />
        </g>);
        return;
      }
      if (spec?.clueFrame === 'reflect') {
        const hint = mirrorClue(num.value);
        if (!hint) return;
        elements.push(<g key={num.id} data-mirror={num.value} color={textColor(num.cellId, num.color)}
          transform={'translate(' + center.x + ' ' + center.y + ') scale(' + cellSize / 100 + ')'}>
          <ReflectMark {...hint} />
        </g>);
        return;
      }
      if (spec && terrainProfile(currentSchemaId) === 'koburin' && num.value === '?') {
        const offset = cellSize * .38;
        elements.push(<line key={num.id} data-clue-slash="" stroke={textColor(num.cellId, num.color)}
          strokeWidth={cellSize * .055} x1={center.x - offset} y1={center.y + offset}
          x2={center.x + offset} y2={center.y - offset} />);
        return;
      }
      if (spec?.overlay === 'circle') {
        // Keep both a printed number and '?' legible under a removable ring.
        elements.push(<text key={num.id} x={center.x} y={center.y} textAnchor="middle" dominantBaseline="central"
          fill={textColor(num.cellId, num.color)} fontWeight="bold"
          fontSize={cellSize * Math.min(0.52, 0.86 / num.value.length)}>{num.value}</text>);
        return;
      }
      if (spec?.lengths && currentSchemaId === 'railpool' && num.value !== unusedSquare) {
        // Keep the horizontal and vertical center tracks visible.
        const dense = num.value.length > 4;
        elements.push(<g key={num.id} data-track-lengths={num.value} textAnchor="middle"
          fill={textColor(num.cellId,num.color)} fontWeight="bold"
          fontSize={cellSize * (dense ? .21 : .36)}>
          {[...num.value].map((digit, i) => {
            const x = dense ? [-.36,-.16,.16,.36][i%4] : i%2 ? .25 : -.25;
            const y = dense ? [-.27,.15,.35][Math.floor(i/4)] : i < 2 ? -.25 : .25;
            return <text key={i} dy=".35em" x={center.x + x*cellSize} y={center.y + y*cellSize}>{digit}</text>;
          })}
        </g>);
        return;
      }
      if (spec && !spec.lengths && roomLoopProfile(currentSchemaId)) {
        // Leave the center clear for the player's line, including a turn.
        elements.push(<text key={num.id} x={center.x - 0.405 * cellSize} y={center.y - 0.255 * cellSize}
          textAnchor="start" dominantBaseline="central" fill={textColor(num.cellId, num.color)}
          fontFamily="Helvetica, Verdana, Arial, sans-serif" fontWeight="bold"
          fontSize={cellSize * Math.min(0.36, 0.65 / num.value.length)}>{num.value}</text>);
        return;
      }
      if (spec?.shadeable) {
        // Keep the number steady when a white dot is placed below it.
        elements.push(<text key={num.id} x={center.x} y={center.y - 0.075 * cellSize}
          textAnchor="middle" dominantBaseline="central" fill={textColor(num.cellId, num.color)}
          fontFamily="Helvetica, Verdana, Arial, sans-serif" fontWeight="bold"
          fontSize={cellSize * Math.min(0.55, 1.32 / num.value.length)}>{num.value}</text>);
        return;
      }
      if ((division || currentSchemaId === 'curvedata' || currentSchemaId === 'railpool') && num.position === 'center' && num.value === unusedSquare) {
        elements.push(<rect key={num.id} x={center.x - cellSize / 2} y={center.y - cellSize / 2}
          width={cellSize} height={cellSize} fill="#374151" stroke="#171717" strokeWidth={cellSize * 0.025} />);
        return;
      }
      if (entry === 'directions' && layer === 'problem' && num.position === 'center' && num.value === '?') {
        // Leave the centre for the player's (or solver-kit's) arrow.
        elements.push(<text data-room-sign="?" key={num.id} x={center.x - 0.32 * cellSize}
          y={center.y - 0.3 * cellSize} textAnchor="middle" dominantBaseline="central"
          fontWeight="bold" fontSize={cellSize * 0.3} fill={textColor(num.cellId, num.color)}>?</text>);
        return;
      }
      if (signs && num.position === 'center') {
        elements.push(<CellSign key={num.id} value={num.value} center={center} cellSize={cellSize}
          color={textColor(num.cellId, num.color)} />);
        return;
      }
      if (spec?.lengths) {
        const columns = num.value.length < 2 ? 1 : num.value.length <= 4 ? 2 : 3;
        const rows = Math.ceil(num.value.length / columns);
        const step = cellSize * 0.92 / Math.max(rows, columns);
        elements.push(<g key={num.id} data-lengths={num.value} textAnchor="middle"
          dominantBaseline="central" fill="#171717" fontWeight="bold" fontSize={step * 0.85}>
          {Array.from({ length: rows }, (_, r) => <text key={r} x={center.x}
            y={center.y + (r - (rows - 1) / 2) * step} letterSpacing={step * 0.1}>
            {num.value.slice(r * columns, (r + 1) * columns)}
          </text>)}
        </g>);
        return;
      }
      if (spec?.compass) {
        const values = compassCounts(num.value);
        elements.push(<g key={num.id} transform={`translate(${center.x} ${center.y}) scale(${cellSize / 100})`}>
          <path d="M-50 -50 L50 50 M-50 50 L50 -50" stroke="#252525" strokeWidth={2.5} />
          {values ? values.map((value, i) => value < 0 ? null :
            <text key={i} x={[0, 31, 0, -31][i]} y={[-31, 0, 31, 0][i]}
              textAnchor="middle" dominantBaseline="central" fill="#151515" fontWeight="bold"
              fontSize={Math.min(29, (i % 2 ? 45 : 68) / String(value).length)}>{value}</text>) :
            <text textAnchor="middle" dominantBaseline="central" fontSize={40} fill="#b91c1c">!</text>}
        </g>);
        return;
      }
      if (division === 'elbow' && elbowArrows.includes(num.value)) {
        elements.push(<text key={num.id} x={center.x} y={center.y}
          textAnchor="middle" dominantBaseline="central" fill="#171717"
          fontSize={cellSize * 0.78} fontWeight="bold">{num.value}</text>);
        return;
      }
      const frame = spec?.clueFrame;
      if (frame === 'dual') {
        const dark = num.clueShade === 'black';
        const ink = dark ? '#fff' : '#171717';
        elements.push(<g key={num.id} data-clue-shade={num.clueShade} data-clue-value={num.value}>
          <circle cx={center.x} cy={center.y} r={cellSize * .42} fill={dark ? '#171717' : '#fff'}
            stroke="#171717" strokeWidth={cellSize * .04} />
          {num.value !== '?' && <text x={center.x} y={center.y} textAnchor="middle" dominantBaseline="central"
            fill={ink} fontWeight="bold" fontSize={cellSize * Math.min(.55, 1.05 / num.value.length)}>{num.value}</text>}
        </g>);
        return;
      }
      if (frame === 'corner') {
        // The clue still belongs to the cell. Leave both center lines clear.
        elements.push(<text key={num.id} data-room-count={num.value}
          x={center.x - cellSize * 0.25} y={center.y - cellSize * 0.25}
          textAnchor="middle" dominantBaseline="central" fontWeight="bold"
          fill={textColor(num.cellId, num.color)}
          fontSize={cellSize * Math.min(0.39, 0.65 / num.value.length)}>{num.value}</text>);
        return;
      }
      if (currentSchemaId === 'armyants' && num.position === 'center') {
        elements.push(<AntRank key={num.id} point={center} size={cellSize} text={num.value}
          color={layer === 'problem' ? '#171717' : textColor(num.cellId, num.color)} start={layer === 'problem'} />);
        return;
      }
      if (frame && numberedLineProfile(currentSchemaId) === 'timebomb' && num.value === '0') {
        elements.push(<circle key={num.id} data-bomb-rock="true" cx={center.x} cy={center.y}
          r={cellSize * 0.4} fill="#171717" />);
        return;
      }
      if (frame) {
        const shared = sightCells?.has(num.cellId);
        const offset = shared ? cellSize * 0.17 : 0;
        const x = center.x - offset, y = center.y + offset;
        const size = shared ? cellSize * 0.68 : frame === 'bend' ? cellSize * 0.85 : cellSize;
        const circle = frame === 'circle' || frame === 'bend';
        const empty = (circle || presetClues?.clueFrame === 'black') && num.value === '?';
        elements.push(<g key={num.id} data-clue-circle={circle ? num.value : undefined}
          data-black-clue={circle ? undefined : num.value} aria-label={empty ? (circle ? '○' : '■') : num.value}>
          {circle ?
            <circle cx={x} cy={y} r={size * 0.39} stroke="#171717" strokeWidth={size * 0.038} fill="white" /> :
            <rect x={x - cellSize * 0.5} y={y - cellSize * 0.5} width={cellSize} height={cellSize} fill="#171717" />}
          {!empty && <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fill={circle ? '#171717' : 'white'}
            fontWeight="bold" fontSize={size * Math.min(circle ? 0.55 : 0.64, (circle ? 0.95 : 1.3) / num.value.length)}>{num.value}</text>}
        </g>);
        return;
      }

      let x = center.x;
      let y = center.y;
      let textAnchor: 'start' | 'middle' | 'end' = 'middle';
      let dominantBaseline: DominantBaseline = 'middle';

      if (num.position === 'candidates' && num.candidates && num.candidates.length > 0) {
        // Legacy: Render candidates from candidates array in a 3x3 grid
        const candidateFontSize = cellSize * 0.22;
        const gridSize = cellSize * 0.85;
        const cellOffset = gridSize / 3;
        const startX = center.x - gridSize / 2 + cellOffset / 2;
        const startY = center.y - gridSize / 2 + cellOffset / 2;

        num.candidates.forEach((candidate) => {
          if (candidate >= 1 && candidate <= 9) {
            const col = (candidate - 1) % 3;
            const row = Math.floor((candidate - 1) / 3);
            const candX = startX + col * cellOffset;
            const candY = startY + row * cellOffset;

            elements.push(
              <text
                key={`${num.id}-${candidate}`}
                x={candX}
                y={candY}
                fill={textColor(num.cellId, num.color)}
                fontSize={candidateFontSize}
                fontFamily="Helvetica, Verdana, Arial, sans-serif"
                fontWeight="normal"
                textAnchor="middle"
                dominantBaseline="middle"
              >
                {candidate}
              </text>
            );
          }
        });
      } else if (num.position === 'candidates' && num.value) {
        // New: Single candidate value stored as separate NumberElement
        const candidateNum = parseInt(num.value, 10);
        if (candidateNum >= 1 && candidateNum <= 9) {
          const candidateFontSize = cellSize * 0.22;
          const gridSize = cellSize * 0.85;
          const cellOffset = gridSize / 3;
          const startX = center.x - gridSize / 2 + cellOffset / 2;
          const startY = center.y - gridSize / 2 + cellOffset / 2;

          const col = (candidateNum - 1) % 3;
          const row = Math.floor((candidateNum - 1) / 3);
          const candX = startX + col * cellOffset;
          const candY = startY + row * cellOffset;

          elements.push(
            <text
              key={num.id}
              x={candX}
              y={candY}
              fill={textColor(num.cellId, num.color)}
              fontSize={candidateFontSize}
              fontFamily="Helvetica, Verdana, Arial, sans-serif"
              fontWeight="normal"
              textAnchor="middle"
              dominantBaseline="middle"
            >
              {candidateNum}
            </text>
          );
        }
      } else if (num.position === 'corner' && num.cornerIndex !== undefined) {
        const cornerOffset = cellSize * 0.2;
        switch (num.cornerIndex) {
          case 0: // top-left
            x = corners[0].x + cornerOffset;
            y = corners[0].y + cornerOffset;
            textAnchor = 'start';
            dominantBaseline = 'hanging';
            break;
          case 1: // top-right
            x = corners[1].x - cornerOffset;
            y = corners[1].y + cornerOffset;
            textAnchor = 'end';
            dominantBaseline = 'hanging';
            break;
          case 2: // bottom-left
            x = corners[3].x + cornerOffset;
            y = corners[3].y - cornerOffset;
            textAnchor = 'start';
            dominantBaseline = 'ideographic';
            break;
          case 3: // bottom-right
            x = corners[2].x - cornerOffset;
            y = corners[2].y - cornerOffset;
            textAnchor = 'end';
            dominantBaseline = 'ideographic';
            break;
        }
        elements.push(
          <text
            key={num.id}
            x={x}
            y={y}
            fill={textColor(num.cellId, num.color)}
            fontSize={fontSize}
            fontFamily="Helvetica, Verdana, Arial, sans-serif"
            fontWeight={layer === 'problem' ? 'bold' : 'normal'}
            textAnchor={textAnchor}
            dominantBaseline={dominantBaseline}
          >
            {num.value}
          </text>
        );
      } else if (num.position === 'side' && num.sideIndex !== undefined) {
        switch (num.sideIndex) {
          case 0: // top
            y = corners[0].y + cellSize * 0.15;
            dominantBaseline = 'hanging';
            break;
          case 1: // right
            x = corners[1].x - cellSize * 0.15;
            textAnchor = 'end';
            break;
          case 2: // bottom
            y = corners[2].y - cellSize * 0.15;
            dominantBaseline = 'ideographic';
            break;
          case 3: // left
            x = corners[0].x + cellSize * 0.15;
            textAnchor = 'start';
            break;
        }
        elements.push(
          <text
            key={num.id}
            x={x}
            y={y}
            fill={textColor(num.cellId, num.color)}
            fontSize={fontSize}
            fontFamily="Helvetica, Verdana, Arial, sans-serif"
            fontWeight={layer === 'problem' ? 'bold' : 'normal'}
            textAnchor={textAnchor}
            dominantBaseline={dominantBaseline}
          >
            {num.value}
          </text>
        );
      } else {
        // Center position - add small vertical offset to visually center the number
        const yOffset = fontSize * 0.05;
        if (showNurimisakiCircles && num.position === 'center') {
          const circleRadius = cellSize * 0.425;
          const strokeWidth = Math.max(1, cellSize * 0.05);
          elements.push(
            <circle
              key={`${num.id}-circle`}
              cx={x}
              cy={y}
              r={circleRadius}
              fill="none"
              stroke={textColor(num.cellId, num.color)}
              strokeWidth={strokeWidth}
            />
          );
        }
        elements.push(
          <text
            key={num.id}
            x={x}
            y={y + yOffset}
            fill={textColor(num.cellId, num.color)}
            fontSize={fontSize}
            fontFamily="Helvetica, Verdana, Arial, sans-serif"
            fontWeight={layer === 'problem' ? 'bold' : 'normal'}
            textAnchor={textAnchor}
            dominantBaseline={dominantBaseline}
          >
            {num.value}
          </text>
        );
      }
    });

    return <>
      {islands.length > 0 && <g className="bridge-islands">{islands}</g>}
      {elements}
      {hints.length > 0 && <g className="ring-hints" textAnchor="middle"
        fontFamily="Helvetica, Verdana, Arial, sans-serif" fontWeight="bold">{hints}</g>}
    </>;
  }, [puzzle, layer, grid, cellSize, isVisible, useTopology, topology, currentSchemaId, workspaceRing, workspaceNumbers, textColor, covered]);

  if (!isVisible) return null;

  return (
    <g
      className={`number-layer-${layer}`}
      style={{ userSelect: 'none', pointerEvents: 'none' }}
    >
      {numbers}
    </g>
  );
};

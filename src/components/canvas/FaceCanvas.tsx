import { Minus, Plus } from 'lucide-react';
import { useMemo, useRef, useState, type RefObject, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { faceTargets, type MeshFormat } from '../../constraints/helpers/faceMesh';
import { hexRoomTargets } from '../../constraints/helpers/hexRoomBorders';
import { HexRoomBorders } from './HexRoomBorders';
import { isPolygon, polygonForGrid } from '../../constraints/helpers/polygonBoards';
import { printedAreas } from '../../constraints/helpers/subdividedSquares';
import { lattice } from '../../constraints/helpers/lattice';
import { useCanvasRenderState } from '../../hooks/useCanvasRenderState';
import { useSurfaceToolHandler } from '../../hooks/tool-handlers/useSurfaceToolHandler';

interface Props {
  format: MeshFormat;
  svgRef: RefObject<SVGSVGElement | null>;
}

function layout(faces: NonNullable<ReturnType<typeof faceTargets>>) {
  const points = faces.flatMap(face => face.points);
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  const viewBox = [x - .11, y - .11, Math.max(...xs) - x + .22, Math.max(...ys) - y + .22].join(' ');
  const rows = [...new Set(faces.map(face => face.center[1]))].sort((a, b) => a - b);
  const columns = rows.map(y => faces.filter(face => face.center[1] === y).map(face => face.center[0]).sort((a, b) => a - b));
  const tiles = faces.map(face => {
    const row = rows.indexOf(face.center[1]);
    return { ...face, line: row + 1, position: columns[row].indexOf(face.center[0]) + 1 };
  });
  return { viewBox, tiles };
}

export function FaceCanvas({ format, svgRef }: Props) {
  const { t } = useTranslation();
  const state = useCanvasRenderState();
  const { useTopology, topology, grid, isSolverMode, puzzle, solverResult, toolSettings } = state;
  const { resetSurfaceFillModes, handleFaceSurface } = useSurfaceToolHandler();
  const [scale, setScale] = useState(100);
  const scope = useMemo(() => ({ grid, topology, useTopology, format, tool: toolSettings.currentTool,
    layer: state.activeLayer, player: state.isPlayerMode, problem: puzzle.problem, isSolverMode }),
  [grid, topology, useTopology, format, toolSettings.currentTool, state.activeLayer, state.isPlayerMode, puzzle.problem, isSolverMode]);
  const stroke = useRef<{ pointer: number; scope: typeof scope } | null>(null);
  const hits = useRef(new Map<Element, string>());
  const board = useMemo(() => {
    const current = lattice({ grid, topology, referenceMode: useTopology ? 'topology' : 'grid',
      puzzle: { problem: puzzle.problem, answer: puzzle.answer } });
    const mesh = faceTargets(format, current);
    if (!mesh) return;
    const sides = format === 'hex-rooms' ? hexRoomTargets(current, puzzle.problem.lines) : undefined;
    if (format === 'hex-rooms' && !sides) return;
    return { ...layout(mesh), sides };
  }, [format, grid, topology, useTopology, puzzle.problem, puzzle.answer]);
  const writing = state.activeLayer === 'problem' && !state.isPlayerMode;
  const dividing = writing && format === 'hex-rooms';
  const layer = isSolverMode ? solverResult : state.showAnswerLayer ? puzzle.answer : undefined;
  const shades = new Map(Object.values(layer?.surfaces ?? {}).map(s => [s.cellId, s]));
  const clues = new Map(Object.values(puzzle.problem.numbers).map(n => [n.cellId, n.value]));
  const locked = isSolverMode || state.isSolving || !!state.previewGrid;
  const tool = toolSettings.currentTool;
  const press = (id: string, right = false, erase = false) => {
    if (locked) return;
    if (writing) {
      if (tool === 'number-normal') state.setNumberSelection({ cellId: id });
    } else if (tool === 'surface-fill' || tool === 'surface-dot') {
      handleFaceSurface(id, right, erase);
    }
  };
  // Navigate by the displayed rows. A half-cell offset between rows
  // must never move the selection into storage-only padding.
  const move = (key: string, index: number) => {
    if (!board) return;
    const { cube, center: [x], line, position } = board.tiles[index];
    const horizontal = key === 'ArrowRight' || key === 'ArrowLeft';
    const vertical = key === 'ArrowUp' || key === 'ArrowDown';
    const delta = key === 'ArrowRight' || key === 'ArrowDown' || key === 'PageUp' ? 1 : -1;
    let next;
    if (cube) {
      const u = cube.x + (horizontal ? delta : 0), v = cube.y + (vertical ? delta : 0);
      const z = cube.z + (!horizontal && !vertical ? delta : 0);
      const target = board.tiles.filter(face => face.cube?.x === u && face.cube.y === v && face.cube.z === z);
      if (target.length !== 1) return;
      next = target[0];
    } else {
      next = horizontal ? board.tiles.find(face => face.line === line && face.position === position + delta) :
        board.tiles.filter(face => face.line === line + delta).sort((a, b) =>
          Math.abs(a.center[0] - x) - Math.abs(b.center[0] - x) || a.position - b.position)[0];
    }
    if (!next) return;
    for (const [el, id] of hits.current) if (id === next.cellId && el instanceof SVGElement) {
      el.focus();
      if (writing) press(id);
      return;
    }
  };
  const start = (event: PointerEvent<SVGPolygonElement>, id: string) => {
    if (!event.isPrimary || locked || dividing || ![0, 2].includes(event.button)) return;
    event.preventDefault();
    resetSurfaceFillModes();
    event.currentTarget.focus({ preventScroll: true });
    if (!writing) {
      event.currentTarget.setPointerCapture(event.pointerId);
      stroke.current = { pointer: event.pointerId, scope };
    }
    press(id, event.button === 2, event.shiftKey);
  };
  const drag = (event: PointerEvent<SVGSVGElement>) => {
    const active = stroke.current;
    if (!active || active.pointer !== event.pointerId || active.scope !== scope || !event.buttons || writing) return;
    const element = document.elementFromPoint(event.clientX, event.clientY);
    const id = element && hits.current.get(element);
    if (id !== null && id !== undefined) press(id, !!(event.buttons & 2), event.shiftKey);
  };
  if (!board) return <div role="alert">{t('grid.cannotTransfer')}</div>;
  const diagram = isPolygon(format) ? polygonForGrid(format, grid.rows, grid.cols) : undefined;
  const areas = format === 'subdivided-squares' && state.showProblemLayer
    ? printedAreas(board.tiles, i => clues.get(board.tiles[i].cellId)) : undefined;
  const cellLabel = (i: number) => {
    const { line, position, cube } = board.tiles[i];
    if (cube) return t('ruleDb.cubeSite', { level: cube.z + 1, row: cube.y + 1, col: cube.x + 1 });
    return t('ruleDb.faceSite', { row: line, col: position });
  };
  return <div className="rule-faces flex-1 flex flex-col">
    <div className="rule-face-viewport relative flex-1 min-h-0">
      <div className="rule-face-scroll">
        <svg ref={svgRef} id="puzzle-canvas" data-face-mesh={format} viewBox={board.viewBox}
          width={scale + '%'} height={scale + '%'} onContextMenu={e => e.preventDefault()}
          onPointerMove={drag} onLostPointerCapture={() => { stroke.current = null; }}>
          <g data-face-board="">
          {diagram?.bridges.map(({ ends: [from, to], path }) =>
            <polyline key={board.tiles[from].cellId} data-face-link="" role="img"
              aria-label={t('ruleDb.boardLink', { from: cellLabel(from), to: cellLabel(to) })}
              points={path.map(p => p.join(',')).join(' ')} pointerEvents="none"
              fill="none" stroke="#365b7e" strokeWidth={.13} strokeLinejoin="round" />)}
          {board.tiles.map(({ cellId, center: [x, y], points, span, cube }, i) => {
            const hint = state.showProblemLayer ? clues.get(cellId) : undefined;
            const mark = shades.get(cellId);
            const dot = mark && (mark.displayMode === 'dot' || mark.color.toLowerCase() === '#cfcfcf');
            const ink = mark && !dot;
            const stage = mark && !isSolverMode && state.trialStage > 0
              ? state.trialStack.findIndex(saved => saved.surfaces[mark.id]?.cellId === cellId) : 0;
            const opacity = stage < 0 ? .5 : stage > 0 ? .75 : 1;
            const selected = !locked && writing && state.numberSelection?.cellId === cellId;
            const status = t(ink ? 'ruleDb.faceInk' : dot ? 'ruleDb.faceDot' : 'ruleDb.faceOpen');
            const fixed = state.workspaceFixedClues === 'all' && clues.has(cellId);
            const content = hint ? t('ruleDb.faceDigit', { value: hint }) + (fixed ? '' : ' ' + status) : status;
            const site = cellLabel(i);
            const fill = ink ? (isSolverMode ? '#cbdffb' : '#171717') : selected ? '#d7f4df' : 'white';
            const digits = areas?.text.get(i)?.split(' ') ?? hint?.split(',');
            const labels = digits && (digits.length > 2
              ? [digits.slice(0, -2).join('·'), digits.slice(-2).join('·')] : [digits.join('·')]);
            const offset = dot && hint ? .08 : 0;
            return <g key={cellId} data-face="" data-mark={ink ? 'ink' : dot ? 'dot' : undefined}
              data-selected={selected || undefined}>
              <polygon ref={el => {
                if (el) {
                  const map = hits.current;
                  map.set(el, cellId);
                  return () => { map.delete(el); };
                }
              }} points={points.map(p => p.join(',')).join(' ')} role={dividing ? 'img' : 'button'} tabIndex={locked || dividing ? -1 : 0}
                aria-label={site + ' ' + content} aria-disabled={dividing ? undefined : locked || (!writing && fixed)}
                aria-keyshortcuts={cube ? 'PageUp PageDown' : undefined}
                fill={fill} fillOpacity={ink ? opacity : 1}
                stroke={board.sides && ink && !isSolverMode ? '#6b7280' : '#30343d'} strokeWidth={.024} strokeLinejoin="round"
                onPointerDown={event => start(event, cellId)}
                onKeyDown={event => {
                  if (dividing) return;
                  if (event.key.startsWith('Arrow') || cube && (event.key === 'PageUp' || event.key === 'PageDown')) {
                    event.preventDefault();
                    event.stopPropagation();
                    move(event.key, i);
                    return;
                  }
                  if (event.key !== 'Enter' && event.key !== ' ') return;
                  event.preventDefault();
                  event.stopPropagation();
                  resetSurfaceFillModes();
                  press(cellId, false, event.shiftKey);
                }} />
              {selected && <polygon className="rule-face-selection" points={points.map(p => p.join(',')).join(' ')}
                fill="none" stroke="#15803d" strokeWidth={.065} />}
              {dot && <circle cx={x} cy={hint ? y - span * .44 : y} r={.083 * span}
                fill="#334155" fillOpacity={opacity} />}
              {labels?.map((label, row) => <text key={row} x={x}
                y={y + (offset + (row - (labels.length - 1) / 2) * (.38 - offset)) * span}
                textAnchor="middle" dominantBaseline="central" fontWeight={600}
                fontSize={span * Math.min((labels.length === 1 ? .55 : .37) - offset, 1.36 / label.length)}
                fill={ink && !isSolverMode && opacity > .5 ? '#fff' : '#141820'}>{label}</text>)}
            </g>;
          })}
          {board.sides && state.showProblemLayer &&
            <HexRoomBorders sides={board.sides} state={state} label={cellLabel}
              editable={dividing && !locked && tool === 'edge-normal'} />}
          {!!diagram?.markers.length && <g data-face-grid="" role="img" aria-label={t('ruleDb.gridDots')}
            stroke="#fff" strokeWidth={.04} fill="#27303d" pointerEvents="none">
            {diagram.markers.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={.085} />)}
          </g>}
          </g>
        </svg>
      </div>
      <div className="rule-face-zoom" data-canvas-zoom="">
        <button type="button" disabled={scale <= 75} aria-label={t('view.zoomOut')}
          onClick={() => setScale(scale - 25)}><Minus size={14} /></button>
        <button type="button" aria-label={t('view.zoom100')} onClick={() => setScale(100)}>{scale}%</button>
        <button type="button" disabled={scale >= 300} aria-label={t('view.zoomIn')}
          onClick={() => setScale(scale + 25)}><Plus size={14} /></button>
      </div>
    </div>
    {!!areas?.legend.length && <ul className="rule-area-key" tabIndex={0} aria-label={t('ruleDb.areaKey')}>
      {areas.legend.map(entry => <li key={entry}>{entry}</li>)}
    </ul>}
  </div>;
}

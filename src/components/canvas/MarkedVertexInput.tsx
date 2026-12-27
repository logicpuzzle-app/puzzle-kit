import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { samePair } from '../../utils/endpointPairs';
import { markedSegment, vertexTargets } from '../../constraints/helpers/markedVertices';
import { usePuzzleStore, usePuzzleStoreApi } from '../../store/puzzleStoreContext';
import type { PuzzleStore } from '../../store/slices/types';
import type { LineElement, Point } from '../../types';
import { singleTarget } from '../../utils/topology/hit';
import { resolveBoardPoint } from '../../utils/lineReferences';

function editable(state: PuzzleStore) {
  return (state.currentSchemaId === 'kouchoku' || state.currentSchemaId === null && state.workspaceGeometry === 'marked-pairs') &&
    state.activeLayer === 'answer' && state.toolSettings.currentTool === 'edge-normal' &&
    state.showProblemLayer && state.showAnswerLayer && !state.isSolverMode && !state.isSolving &&
    !state.previewGrid && !state.canvas.panMode;
}
function sameBoard(a: PuzzleStore, b: PuzzleStore) {
  return a.currentSchemaId === b.currentSchemaId && a.workspaceGeometry === b.workspaceGeometry &&
    a.grid === b.grid && a.topology === b.topology && a.useTopology === b.useTopology &&
    a.puzzle.problem === b.puzzle.problem && a.puzzle.answer === b.puzzle.answer &&
    a.trialStage === b.trialStage && a.isPlayerMode === b.isPlayerMode;
}

type Start = { board: PuzzleStore; id: string };

/** Connect exactly two printed points, by tapping twice or dragging. A
 * pointer crossing other marks does not add any intermediate segments. */
export function MarkedVertexInput() {
  const { t } = useTranslation();
  const store = usePuzzleStoreApi();
  const state = usePuzzleStore();
  const { grid, topology, useTopology, puzzle } = state;
  const kind = state.currentSchemaId === 'kouchoku' ? 'kouchoku' : 'marked-pairs';
  const [start, setStart] = useState<Start>();
  const [preview, setPreview] = useState<Point>();
  const down = useRef<(Start & { pointer: number; selected: boolean }) | null>(null);
  useEffect(() => store.subscribe((now, previous) => {
    if (editable(now) && sameBoard(now, previous)) return;
    down.current = null;
    setStart(undefined);
    setPreview(undefined);
  }), [store]);

  const targets = useMemo(() => {
    const board = { grid, topology, useTopology, puzzle };
    const layout = vertexTargets(board, kind);
    if (!layout) return [];
    return [...layout.marked].flatMap(id => {
      const at = layout.points.get(id);
      const point = resolveBoardPoint(id, 'vertex', board);
      return at && point ? [{ id, ...at, ...point.position }] : [];
    });
  }, [grid, topology, useTopology, puzzle, kind]);
  if (!editable(state) || !targets.length) return null;
  const first = start && sameBoard(start.board, state) ? targets.find(p => p.id === start.id) : undefined;
  const radius = grid.cellSize * .46;

  const toggle = (from: string, to: string) => {
    const live = store.getState();
    if (!editable(live) || !sameBoard(live, state)) return;
    const layout = vertexTargets(live, kind);
    if (!layout) return;
    const stroke: Omit<LineElement, 'id'> = {
      layer: 'answer', from, to, fromType: 'vertex', toType: 'vertex', lineTarget: 'edge',
      style: 'solid', thickness: 'normal', color: '#1155aa',
    };
    const key = markedSegment(stroke, layout.marked);
    if (key === undefined) return;
    const matches = Object.values(live.puzzle.answer.lines).filter(line => samePair(markedSegment(line, layout.marked), key));
    if (!matches.length) live.addLine(stroke);
    else if (matches.length === 1) live.removeLine(matches[0].id);
  };
  const pick = (id: string) => {
    if (!first) setStart({ board: state, id });
    else {
      setStart(undefined);
      if (first.id !== id) toggle(first.id, id);
    }
  };
  const position = (event: PointerEvent<SVGCircleElement>) => {
    const matrix = event.currentTarget.getScreenCTM();
    if (matrix) return new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  };
  const cancel = () => {
    down.current = null;
    setPreview(undefined);
    setStart(undefined);
  };
  return <g data-marked-vertices="">
    {first && <circle cx={first.x} cy={first.y} r={radius * .9} stroke="#1155aa" strokeWidth={grid.cellSize * .05}
      fill="none" pointerEvents="none" />}
    {first && preview && <line x1={first.x} y1={first.y} x2={preview.x} y2={preview.y}
      stroke="#1155aa" strokeWidth={grid.cellSize * .065} strokeDasharray="4 3" pointerEvents="none" />}
    {targets.map(({ id, col, row, x, y }) => <circle key={id} cx={x} cy={y} r={radius}
      aria-label={t('ruleDb.vertexAt', { row: row + 1, col: col + 1 })} aria-pressed={first?.id === id}
      fill="transparent" role="button" tabIndex={0} pointerEvents="all" cursor="pointer"
      onKeyDown={e => {
        if (!['Enter', ' ', 'Escape'].includes(e.key)) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') cancel();
        else if (!e.repeat) pick(id);
      }}
      onPointerDown={e => {
        e.stopPropagation();
        if (!e.isPrimary || e.button !== 0) { cancel(); return; }
        down.current = { board: state, id, pointer: e.pointerId, selected: !!first };
        e.currentTarget.setPointerCapture(e.pointerId);
        if (!first) setStart({ board: state, id });
      }}
      onPointerMove={e => {
        e.stopPropagation();
        if (down.current?.pointer === e.pointerId) setPreview(position(e));
      }}
      onPointerUp={e => {
        e.stopPropagation();
        const pressed = down.current, end = position(e);
        down.current = null;
        setPreview(undefined);
        if (!pressed || !end || pressed.pointer !== e.pointerId || !sameBoard(pressed.board, store.getState())) {
          cancel();
          return;
        }
        const hit = singleTarget(targets, end, radius);
        const from = first?.id ?? pressed.id;
        if (!hit) { cancel(); return; }
        if (hit.id !== from) {
          setStart(undefined);
          toggle(from, hit.id);
        } else if (pressed.selected) cancel();
        else setStart({ board: state, id: from });
      }}
      onPointerCancel={e => { e.stopPropagation(); cancel(); }}
    />)}
  </g>;
}

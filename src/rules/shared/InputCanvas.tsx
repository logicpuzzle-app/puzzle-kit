import { Hand, Minus, Plus } from 'lucide-react';
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { writeGrowth, type InputView } from '../../rule-kit/shared/actions';
import { readAnswer } from '../../rule-kit/shared/answer';
import { targetSlot } from '../../rule-kit/shared/targets';
import { locationOf } from '../../rule-kit/shared/tools';
import type { CanvasProps } from '../../components/canvas/CanvasOverride';
import { useInputs, type CommonInputs } from './context';
import { clueDots, diagonalVertices, diagram, linkBoard, mirrorBoard, mixedEdges, pointLines, shadedNumbers } from './diagram';
import { neighbor, sites, type Point, type Site } from './sites';
import { useMoveInput } from './useMoveInput';
import { startStroke } from './stroke';

function position(e: PointerEvent<SVGSVGElement>): Point | undefined {
  const matrix = e.currentTarget.getScreenCTM();
  if (!matrix) return;
  const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
  if (Number.isFinite(x) && Number.isFinite(y)) return [x, y];
}

export function InputCanvas({ svgRef }: CanvasProps) {
  const inputs = useInputs();
  if (!inputs) return null;
  return inputs.view ? <Canvas inputs={inputs} view={inputs.view} svgRef={svgRef} />
    : <div role="alert">{inputs.english ? 'Cannot read this board.' : '盤面を読み取れません。'}</div>;
}

function Canvas({ inputs, view, svgRef }: CanvasProps & { view: InputView; inputs: CommonInputs }) {
  const { t } = useTranslation();
  const { problem, choice, english, erase, preview, session: { store: useBoard } } = inputs;
  const solution = useBoard(s => s.isSolverMode ? s.solverResult : null);
  const partial = useBoard(s => s.isPartialResult);
  const showAnswers = useBoard(s => s.showAnswerLayer);
  const showClues = useBoard(s => s.showProblemLayer);
  const { api, board, layout } = view;
  const selected = view.answer.layers.find(part => part.layer === inputs.layer)!;
  const field = problem ? locationOf(choice.tool, view.spec) : undefined;
  const growth = field === 'cells' && choice.tool === 'growth';
  const items = useMemo(() => sites(view, field, english, selected), [view, field, english, selected]);
  const [scale, setScale] = useState(100);
  const { grid, topology, useTopology } = view.source;
  const [focused, setFocused] = useState<{
    target: Site['target']; grid: typeof grid; topology: typeof topology; useTopology: boolean; field: typeof field; layer: typeof inputs.layer;
  }>();
  const focusTable = field ? view.mapping.panels?.nodes ?? view.mapping.problem[field] : view.mapping.mesh?.nodes ??
    (!selected.targets.pairs ? selected.targets :
    selected.targets.pairKind === 'vertex' ? view.mapping.problem.vertexClues : view.mapping.problem.cells);
  const focusedSlot = focused && focused.field === field && focused.layer === inputs.layer && focused.grid === grid &&
    focused.topology === topology && focused.useTopology === useTopology
    ? targetSlot(focusTable, focused.target)
    : undefined;
  const focusIndex = focusedSlot !== undefined && items.some(site => site.slot === focusedSlot)
    ? focusedSlot : items[0]?.slot;
  const [pan, setPan] = useState(false);
  const moving = scale > 100 && (pan || preview);
  const origin = useRef<{ pointer: number; x: number; y: number } | null>(null);
  const [trail, setTrail] = useState<Site[]>([]);
  const [path, setPath] = useState<{ items: Site[]; choice: typeof choice; steps: Site[] }>();
  const active = useRef<{ pointer: number; stroke: ReturnType<typeof startStroke>; choice: typeof choice } | null>(null);
  const drawable = !moving && !preview && (problem ? showClues : showAnswers);
  const moves = useMoveInput(inputs, view, items, drawable);
  const steps = growth && drawable && !erase && path?.items === items && path.choice === choice ? path.steps : undefined;
  const trace = steps ?? trail;
  const box = api.viewBox(board);
  const [x, y, w, h] = box.split(' ').map(Number);
  const art = useMemo(() => {
    const visible = showClues ? board : api.fresh(board.genre, board.h, board.w);
    if (!showClues && board.brickLayout !== undefined) visible.brickLayout = board.brickLayout;
    const answer = solution ? readAnswer(layout, solution, partial ? 'check' : 'judge')
      : showAnswers ? view.answer : null;
    const state = showClues
      ? answer?.state ?? Object.fromEntries(layout.layers.map(({ layer, fixed }) => [layer, fixed]))
      : answer?.values ?? {};
    const trial = !solution && showAnswers ? view.trial : undefined;
    if (view.spec.layers.includes('shade') && view.spec.layers.includes('value'))
      return diagram(shadedNumbers(api, visible, state, answer?.values, trial), box, true, visible);
    if (visible.genre === 'balloon-box' || visible.genre === 'pencils' || visible.genre === 'fire-walk')
      return diagram(mixedEdges(view, visible, state, answer?.values, trial), box, true, visible);
    if (visible.genre === 'nikuzuke')
      return diagram(linkBoard(api, visible, answer?.values, trial), box, false, visible);
    if (visible.genre === 'kin-kon-kan')
      return diagram(mirrorBoard(api, visible, state, trial), box, false, visible);
    const dots = view.spec.clueDot && answer && showClues ? clueDots(api, visible, answer.values, trial?.levels.shade) : '';
    if (view.spec.topology === 'pairs' || view.spec.vertexSegments)
      return diagram(pointLines(view, visible, answer?.values, trial), box, false, visible);
    // Keep Shape Grid's given frame visible and the centers of its cells clear.
    if (view.spec.topology === 'octovertex')
      return diagram(diagonalVertices(view, visible, state, trial), box, false, visible);
    // A barred edge or vertex is part of the puzzle. Only draw crosses
    // placed by the player, not every blocked position on the lattice.
    if (view.spec.topology === 'vertex' || selected.targets.pairKind === 'cell' || view.mapping.hex) {
      const marks = answer?.values ?? Object.fromEntries(layout.layers.map(({ layer }) => [layer, []]));
      return diagram(api.boardContent(visible, marks, undefined, undefined, trial), box, false, visible);
    }
    // A fixed zero in Bonsai only restricts the root tool. Render dots for
    // explicit "no root" entries, keeping the fixed values for validation.
    const drawing = visible.genre === 'bonsai' ? { ...state, shade: answer?.values.shade ?? [] } : state;
    return diagram(api.boardContent(visible, drawing, undefined, undefined, trial) + dots, box, layout.layers.length === 2, visible);
  }, [api, board, box, view, layout, selected.targets.pairKind, showClues, showAnswers, solution, partial]);

  function zoom(value: number) {
    cancel();
    if (value <= 100) setPan(false);
    setScale(value);
  }
  function cancel() {
    moves.cancel();
    setPath(undefined);
    origin.current = null;
    active.current = null;
    setTrail([]);
  }
  function begin(e: PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary || active.current || moves.held() || origin.current || (e.button !== 0 && e.button !== 2)) return;
    if (moving) {
      const scroller = e.currentTarget.parentElement!;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      origin.current = { pointer: e.pointerId, x: scroller.scrollLeft + e.clientX, y: scroller.scrollTop + e.clientY };
      return;
    }
    if (!drawable) return;
    const point = position(e);
    if (!point) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setPath(undefined);
    if (moves.enabled) return moves.begin(e.pointerId, point, e.button === 2);
    const stroke = startStroke(inputs, view, items, field, erase || e.button === 2);
    active.current = { pointer: e.pointerId, stroke, choice };
    stroke.move(point);
    setTrail(stroke.preview.slice());
  }
  function drag(e: PointerEvent<SVGSVGElement>, finish = false) {
    const start = origin.current;
    if (start?.pointer === e.pointerId) {
      e.currentTarget.parentElement!.scrollTo(start.x - e.clientX, start.y - e.clientY);
      if (finish) origin.current = null;
      return;
    }
    if (moves.held(e.pointerId)) return moves.move(e.pointerId, position(e), finish);
    const current = active.current;
    if (!current || current.pointer !== e.pointerId) return;
    if (current.stroke.items !== items || (problem && current.choice !== choice) || !drawable) return cancel();
    const point = position(e);
    if (!point) return cancel();
    const { stroke } = current;
    const before = stroke.preview.length;
    stroke.move(point);
    if (finish) {
      cancel();
      stroke.finish();
    } else if (stroke.preview.length !== before) setTrail(stroke.preview.slice());
  }
  function key(e: KeyboardEvent<SVGRectElement>, site: Site) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ((steps || moves.start) && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      return cancel();
    }
    const next = neighbor(items, site, e.key);
    if (next) {
      e.preventDefault();
      e.stopPropagation();
      if (steps && next !== site) {
        const back = next === steps.at(-2);
        setPath({ items, choice, steps: back ? steps.slice(0, -1) : [...steps, next] });
      }
      svgRef.current?.querySelector<SVGRectElement>(`[data-input-slot="${next.slot}"]`)?.focus();
      return;
    }
    const remove = e.key === 'Backspace' || e.key === 'Delete';
    if (!remove && e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    e.stopPropagation();
    if (!drawable || e.repeat || focusIndex !== site.slot) return;
    if (moves.enabled) return moves.tap(site, remove);
    if (growth && !remove && !erase) {
      if (!steps) {
        setPath({ items, choice, steps: [site] });
        inputs.reject(false);
      } else {
        setPath(undefined);
        if (steps.length > 1 && steps.at(-1) === site)
          inputs.reject(!writeGrowth(useBoard, view, steps.map(s => s.target)));
      }
      return;
    }
    setPath(undefined);
    const stroke = startStroke(inputs, view, items, field, erase || remove);
    stroke.mark(site);
    stroke.finish();
  }
  return <div className="rule-faces flex-1 flex flex-col">
    <div className="rule-face-viewport relative flex-1 min-h-0">
      <div className="rule-face-scroll">
        <svg id="puzzle-canvas" ref={svgRef} data-input-board={field ?? selected.layer}
          data-move-input={moves.enabled || undefined} data-moving={moving} aria-label={t('ruleDb.boardTitle')} viewBox={box} width={scale + '%'} height={scale + '%'}
          onPointerDown={begin} onPointerMove={e => drag(e)} onPointerUp={e => drag(e, true)}
          onLostPointerCapture={e => {
            if (moves.held(e.pointerId) || active.current?.pointer === e.pointerId || origin.current?.pointer === e.pointerId) cancel();
          }}
          onPointerCancel={cancel} onContextMenu={e => e.preventDefault()}>
          <image href={art} x={x} y={y} width={w} height={h} pointerEvents="none"
            onError={() => inputs.reject(true)} />
          {!preview && items.map(site => {
            const { point, slot, locked, label, radius } = site;
            const r = site.hex ? 16 : radius - 2;
            return <rect key={JSON.stringify([field ?? selected.layer, site.target.kind, site.target.id, site.target.peer, site.target.part, site.target.panel])} data-input-slot={slot} role="button" aria-label={label}
              aria-pressed={moves.enabled ? moves.start === site : undefined}
              aria-description={moves.descriptions.get(site)}
              data-move-end={moves.descriptions.has(site) || undefined}
              aria-disabled={locked || !drawable} tabIndex={slot === focusIndex ? 0 : -1}
              transform={site.diamond ? `rotate(-45 ${point[0]} ${point[1]})` : undefined}
              x={point[0] - r} y={point[1] - r} width={2 * r} height={2 * r} rx={site.ends ? r : 3}
              onFocus={() => setFocused({ target: site.target, field, layer: selected.layer, grid, topology, useTopology })}
              onKeyDown={e => key(e, site)} fill="transparent" />;
          })}
          {moves.start && <g className="kit-move-preview" pointerEvents="none">
            {moves.choices.map(site => {
              if (view.spec.topology !== 'pairs' && !view.spec.vertexSegments && !view.mapping.hex)
                return <circle key={site.slot} cx={site.point[0]} cy={site.point[1]} r="15" />;
              const value = moves.marked.get(site);
              return <g key={site.slot} transform={`translate(${site.point.join(' ')})`} data-move-value={value}>
                <circle r="15" />
                {value === 0 && <path d="M7 -15l8 8m0 -8l-8 8" />}
              </g>;
            })}
            {moves.hover && <line x1={moves.start.point[0]} y1={moves.start.point[1]}
              x2={moves.hover.point[0]} y2={moves.hover.point[1]} />}
            <circle className="kit-move-start" cx={moves.start.point[0]} cy={moves.start.point[1]} r="17" />
          </g>}
          <g className="kit-input-trail" pointerEvents="none">
            {growth && trace.length > 1 &&
              <polyline fill="none" points={trace.map(s => s.point.join(',')).join(' ')} />}
            {[...new Set(trace)].map(site => site.ends
              ? <line key={site.slot} x1={site.ends[0][0]} y1={site.ends[0][1]}
                x2={site.ends[1][0]} y2={site.ends[1][1]} />
              : <circle key={site.slot} cx={site.point[0]} cy={site.point[1]} r={site.radius * .52} />)}
          </g>
        </svg>
      </div>
      <div className="rule-face-zoom" data-canvas-zoom="">
        {scale > 100 && !preview && <button type="button" data-input-pan="" aria-pressed={pan}
          aria-label={english ? 'Pan board' : '盤面を移動'} title={english ? 'Pan board' : '盤面を移動'}
          onClick={() => { cancel(); setPan(!pan); }}><Hand size={14} /></button>}
        <button type="button" disabled={scale <= 75} aria-label={t('view.zoomOut')}
          onClick={() => zoom(scale - 25)}><Minus size={14} /></button>
        <button type="button" aria-label={t('view.zoom100')} onClick={() => zoom(100)}>{scale}%</button>
        <button type="button" disabled={scale >= 300} aria-label={t('view.zoomIn')}
          onClick={() => zoom(scale + 25)}><Plus size={14} /></button>
      </div>
    </div>
  </div>;
}

import { useContext } from 'react';
import { useCanvasRenderState } from '../../hooks/useCanvasRenderState';
import { FeedbackContext, sameFeedbackBoard } from '../../rule-kit/feedbackContext';
import { resolveBoardPoint } from '../../utils/lineReferences';

/** Keep the original clues legible and all marks transparent to pointer input.
 * A cell and a vertex can have exactly the same ID on this board. */
export function ViolationLayer() {
  const issue = useContext(FeedbackContext)?.issue;
  const state = useCanvasRenderState();
  if (!issue || !('segments' in issue) || state.currentSchemaId !== null || !state.showAnswerLayer ||
      state.activeLayer !== 'answer' || state.isSolverMode || state.isSolving || !sameFeedbackBoard(issue, state)) return null;

  const locate = (id: string, kind: 'cell' | 'vertex') => {
    const point = resolveBoardPoint(id, kind, state)?.position;
    return point && Number.isFinite(point.x) && Number.isFinite(point.y) ? point : null;
  };
  const lines = issue.segments.map(({ kind, from, to }) => ({ kind, a: locate(from, kind), b: locate(to, kind) }));
  const vertices = issue.vertices.map(id => locate(id, 'vertex'));
  // Filled clues can cover a cell tint. Outline those cells above the surface.
  const boxes = issue.reason === 'triangle-count' || issue.reason === 'arrow-maximum'
    ? issue.cells.map(id => locate(id, 'cell')) : [];
  if (!lines.length && !vertices.length && !boxes.length) return null;
  if (lines.some(({ a, b }) => !a || !b) || vertices.includes(null) || boxes.includes(null)) return null;
  const u = state.grid.cellSize;
  return <g pointerEvents="none" aria-hidden="true" fill="none" strokeLinecap="round">
    {['#fff', '#b91c1c'].map((color, layer) =>
      <g key={color} stroke={color} strokeWidth={u * (layer ? .075 : .135)}>
        {lines.map(({ kind, a, b }, i) => a && b &&
          <line key={i} data-violation-segment={layer ? kind : undefined} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />)}
        {vertices.map((p, i) => p && <circle key={i} data-violation-vertex={layer || undefined}
          cx={p.x} cy={p.y} r={.37 * u} />)}
        {boxes.map((p, i) => p && <rect key={i} data-violation-cell={layer || undefined}
          x={p.x - .41 * u} y={p.y - .41 * u} width={.82 * u} height={.82 * u} rx={.07 * u} />)}
      </g>)}
  </g>;
}

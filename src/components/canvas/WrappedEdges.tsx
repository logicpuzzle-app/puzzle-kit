import { lattice } from '../../constraints/helpers/lattice';
import { useCanvasRenderState } from '../../hooks/useCanvasRenderState';
import { kakuroCellCorners } from '../../utils/kakuroGeometry';
import type { Point } from '../../types';

// In clockwise corner order the outward normal is (dy, -dx). Keep the
// arrowheads in the margin and follow any displacement in the live geometry.
function chevron(a: Point, b: Point, padding: number) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const edge = Math.hypot(dx, dy);
  if (!Number.isFinite(edge) || edge <= 0) return;
  const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
  const extent = Math.min(7, 0.15 * edge);
  const tip = Math.min(extent + 2, Math.max(0, padding - 1.5));
  const base = tip - extent * 0.7;
  const point = (t: number, n: number) =>
    (x + (dx * t + dy * n) / edge) + ',' + (y + (dy * t - dx * n) / edge);
  return 'M' + point(-extent, base) + 'L' + point(0, tip) + 'L' + point(extent, base);
}

export function WrappedEdges() {
  const state = useCanvasRenderState();
  if (state.currentSchemaId !== null || !state.workspaceWrap || !state.showProblemLayer) return null;
  const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' });
  if (!board) return null;
  const paths = [];
  for (const [side, count] of [['top', board.w], ['right', board.h], ['bottom', board.w], ['left', board.h]] as const) {
    for (let i = 0; i < count; i++) {
      const cell = side === 'top' ? board.cell(0, i) : side === 'bottom' ? board.cell(board.h - 1, i) :
        side === 'left' ? board.cell(i, 0) : board.cell(i, board.w - 1);
      const corners = cell && kakuroCellCorners(state, cell.id);
      if (!corners) return null;
      const [nw, ne, se, sw] = corners;
      const [a, b] = side === 'top' ? [nw, ne] : side === 'right' ? [ne, se] : side === 'bottom' ? [se, sw] : [sw, nw];
      const d = chevron(a, b, state.grid.outerPadding);
      if (!d) return null;
      paths.push(<path key={side + i} data-wrap-side={side} d={d} />);
    }
  }
  return <g fill="none" stroke="#14658f" strokeWidth={2} strokeLinecap="round"
    strokeLinejoin="round" pointerEvents="none" aria-hidden="true">{paths}</g>;
}

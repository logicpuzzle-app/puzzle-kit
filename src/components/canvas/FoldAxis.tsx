import { lattice } from '../../constraints/helpers/lattice';
import { useCanvasRenderState } from '../../hooks/useCanvasRenderState';
import type { Point } from '../../types';
import { kakuroCellCorners } from '../../utils/kakuroGeometry';

const between = (a: Point, b: Point, t = 0.5) => ({
  x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t,
});
const segment = (a: Point, b: Point) => 'M' + a.x + ',' + a.y + 'L' + b.x + ',' + b.y;

export function FoldAxis() {
  const state = useCanvasRenderState();
  if (state.currentSchemaId !== null || state.workspaceCluePair !== 'horizontal' || !state.showProblemLayer) return null;
  const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' });
  if (!board) return null;
  const row = Math.floor(board.h / 2);
  const onRow = board.h % 2 === 1;
  const spans: string[] = [];
  const ends: string[] = [];
  for (let col = 0; col < board.w; col++) {
    const cell = board.cell(row, col);
    const corners = cell && kakuroCellCorners(state, cell.id);
    if (!corners) return null;
    const [nw, ne, se, sw] = corners;
    const a = onRow ? between(nw, sw) : nw, b = onRow ? between(ne, se) : ne;
    // Short ticks at the cell boundaries leave the clue positions clear.
    spans.push(segment(a, between(a, b, 0.12)), segment(between(a, b, 0.88), b));
    if (!onRow) spans.push(segment(between(a, b, 0.35), between(a, b, 0.65)));
    if (col === 0 || col === board.w - 1) {
      const [tip, inner] = col === 0 ? [a, b] : [b, a];
      const base = between(tip, inner, -Math.min(0.2, (state.grid.outerPadding - 1) / Math.hypot(b.x - a.x, b.y - a.y)));
      const x = tip.x - base.x, y = tip.y - base.y;
      ends.push(segment(tip, { x: base.x - 0.65 * y, y: base.y + 0.65 * x }) +
        'L' + (base.x + 0.65 * y) + ',' + (base.y - 0.65 * x) + 'Z');
    }
  }
  return <g aria-hidden="true" pointerEvents="none" data-fold-axis={onRow ? 'row' : 'between'}>
    <path d={spans.join('')} stroke="#fff" strokeWidth={4} />
    <path d={spans.join('')} stroke="#00769c" strokeWidth={2.5} />
    <path d={ends.join('')} fill="#00769c" stroke="#fff" strokeWidth={0.65} />
  </g>;
}

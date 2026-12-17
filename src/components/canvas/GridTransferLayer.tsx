import { isGridTransfer, transferCell } from '../../constraints/helpers/gridTransfer';
import { lattice } from '../../constraints/helpers/lattice';
import { useCanvasRenderState } from '../../hooks/useCanvasRenderState';
import { kakuroCellCorners } from '../../utils/kakuroGeometry';

export function GridTransferLayer() {
  const state = useCanvasRenderState();
  const kind = state.workspaceBackground;
  if (state.currentSchemaId !== null || !isGridTransfer(kind) || !state.showProblemLayer) return null;
  const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' });
  if (!board) return null;
  const frames = [];
  for (const mark of Object.values(state.puzzle.problem.surfaces)) {
    const next = transferCell(board, kind, mark.cellId);
    const corners = next && kakuroCellCorners(state, next.id);
    if (!corners) return null;
    const center = corners.reduce((sum, p) => ({ x: sum.x + p.x / 4, y: sum.y + p.y / 4 }), { x: 0, y: 0 });
    const points = corners.map(p => [0.82 * p.x + 0.18 * center.x, 0.82 * p.y + 0.18 * center.y].join(',')).join(' ');
    frames.push(<polygon key={mark.id} points={points} />);
  }
  return <g className="grid-transfers" pointerEvents="none" aria-hidden="true" fill="none"
    stroke="#006e87" strokeWidth={2.5} strokeLinejoin="round">{frames}</g>;
}

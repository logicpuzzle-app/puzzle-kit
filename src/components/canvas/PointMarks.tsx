import type { PuzzleElements } from '../../types';
import { lattice } from '../../constraints/helpers/lattice';
import { useCanvasRenderState } from '../../hooks/useCanvasRenderState';
import { resolveBoardPoint } from '../../utils/lineReferences';

/** For networks on cell centers, mark the point itself, leaving space
 * between consecutive points so that the absence of a line stays clear. */
export function PointMarks({ marks, color }: { marks?: PuzzleElements['surfaces']; color?: string }) {
  const view = useCanvasRenderState();
  const { grid, useTopology } = view;
  if (!marks) {
    const board = lattice({ ...view, referenceMode: useTopology ? 'topology' : 'grid' });
    return <g pointerEvents="none">{board?.rows.flat().map(id => {
      const point = resolveBoardPoint(id, 'cell', view)?.position;
      return point ? <circle key={id} data-cell-guide="" cx={point.x} cy={point.y}
        fill="#787878" r={grid.cellSize * .055} /> : null;
    })}</g>;
  }
  return <g pointerEvents="none">{Object.values(marks).map(s => {
    const point = resolveBoardPoint(s.cellId, 'cell', view)?.position;
    if (!point) return null;
    const open = s.displayMode === 'dot';
    return <circle key={s.id} data-point-mark={open ? 'open' : 'filled'}
      cx={point.x} cy={point.y} r={grid.cellSize * (open ? .125 : .19)}
      fill={open ? 'white' : color ?? s.color} stroke={open ? '#444444' : 'none'} strokeWidth={1.5} />;
  })}</g>;
}

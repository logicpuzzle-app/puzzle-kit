import type { PuzzleElements } from '../../types';
import { lattice } from '../../constraints/helpers/lattice';
import { useCanvasRenderState } from '../../hooks/useCanvasRenderState';
import { resolveBoardPoint } from '../../utils/lineReferences';

export function Boat({ x, y, size, color }: { x: number; y: number; size: number; color: string }) {
  return <g data-boat="" transform={`translate(${x} ${y}) scale(${size / 40})`} fill={color}>
    <path d="M-15 6 H15 L10 13 H-10 Z M-2 -14 V3 H-12 Z M1 -13 V3 H12 Z" />
  </g>;
}

/** For networks on cell centers, mark the point itself, leaving space
 * between consecutive points so that the absence of a line stays clear. */
export function PointMarks({ marks, color }: { marks?: PuzzleElements['surfaces']; color?: string }) {
  const view = useCanvasRenderState();
  const { grid, useTopology } = view;
  const piece = view.workspacePointCells;
  if (!marks) {
    if (piece !== true) return null;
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
    const ink = color ?? s.color;
    if (!open && piece === 'boat') return <Boat key={s.id} x={point.x} y={point.y} size={grid.cellSize} color={ink} />;
    if (!open && piece === 'tent') return <g key={s.id} data-tent=""
      transform={`translate(${point.x} ${point.y}) scale(${grid.cellSize / 40})`}>
      <path d="M0 -13 L16 12 H-16 Z" fill={ink} />
      <path d="M0 1 L5 12 H-5 Z" fill="white" />
    </g>;
    const radius = piece === 'disc' ? .32 : piece === 'ball' ? .35 : .19;
    return <circle key={s.id} data-point-mark={open ? 'open' : 'filled'}
      cx={point.x} cy={point.y} r={grid.cellSize * (open ? .125 : radius)}
      fill={open ? 'white' : ink} stroke={open ? '#444444' : 'none'} strokeWidth={1.5} />;
  })}</g>;
}

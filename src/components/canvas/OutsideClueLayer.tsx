import { useCanvasRenderState } from '../../hooks/useCanvasRenderState';
import { kakuroCellCorners } from '../../utils/kakuroGeometry';
import { perimeterSides, sideAxis } from '../../constraints/helpers/perimeter';
import { outsideClues } from '../../constraints/helpers/runClues';
import { outsideKind } from '../../constraints/inputProfile';
import { lattice } from '../../constraints/helpers/lattice';

export function OutsideClueLayer() {
  const state = useCanvasRenderState();
  const { puzzle, showProblemLayer, grid, currentSchemaId, useTopology } = state;
  if (!showProblemLayer || (!puzzle.problem.rowClues && !puzzle.problem.colClues)) return null;
  const b = lattice({ ...state, referenceMode: useTopology ? 'topology' : 'grid' });
  if (!b) return null;
  const kind = currentSchemaId === null ? state.workspaceOutside : outsideKind(currentSchemaId);
  const clues = outsideClues(puzzle.problem, kind ?? 'outside-runs', b.h, b.w);
  if (!clues) return null;
  return <g className="outside-clue-layer" pointerEvents="none" fill="#1a2637" fontFamily="Arial,sans-serif"
    textAnchor="middle">
    {perimeterSides.flatMap(side => Array.from(clues.sides[side], ([index, values]) => {
      const horizontal = sideAxis(side) === 'row';
      const far = side === 'right' || side === 'bottom';
      const cell = horizontal ? b.cell(index, far ? b.w - 1 : 0) : b.cell(far ? b.h - 1 : 0, index);
      if (!cell) return null;
      const corners = kakuroCellCorners(state, cell.id);
      if (!corners) return null;
      const [nw, ne, se, sw] = corners;
      const [start, end] = horizontal ? (far ? [ne, se] : [nw, sw]) : (far ? [sw, se] : [nw, ne]);
      const x = (start.x + end.x) / 2, y = (start.y + end.y) / 2;
      const margin = horizontal ? (far ? grid.marginRight : b.left) : (far ? grid.marginBottom : b.top);
      const space = Math.max(10, grid.outerPadding + grid.cellSize * (margin ?? 0) - 4);
      const parts = horizontal ? [values.join(' ')] : values.map(String);
      const size = Math.min(grid.cellSize * 0.38, horizontal ? space / (0.64 * parts[0].length) : space / (1.12 * parts.length));
      const width = horizontal ? Math.min(space, (0.64 * parts[0].length) * size) : Math.min(space, parts.length * size * 1.12);
      const offset = (far ? 1 : -1) * (3 + width/2);
      return <g key={side + index} data-clue-axis={horizontal ? 'row' : 'column'} data-clue-side={side} data-clue-index={index}>
        {parts.map((part, i) => <text key={i} dominantBaseline="central" x={horizontal ? x + offset : x}
          y={horizontal ? y : y + offset - width/2 + (i + 0.5) * size * 1.12} fontSize={size}>{part}</text>)}
      </g>;
    }))}
  </g>;
}

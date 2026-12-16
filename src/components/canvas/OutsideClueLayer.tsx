import { useCanvasRenderState } from '../../hooks/useCanvasRenderState';
import { kakuroCellCorners } from '../../utils/kakuroGeometry';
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
    textAnchor="middle" dominantBaseline="central">
    {(['row', 'column'] as const).flatMap(axis => Array.from(clues[axis], ([index, values]) => {
      const horizontal = axis === 'row';
      const leading = horizontal ? b.cell(index, 0) : b.cell(0, index);
      if (!leading) return null;
      const corners = kakuroCellCorners(state, leading.id);
      if (!corners) return null;
      const [a, c, , d] = corners;
      const other = horizontal ? d : c;
      const x = (a.x + other.x) / 2, y = (a.y + other.y) / 2;
      const space = Math.max(10, grid.outerPadding + grid.cellSize * (horizontal ? b.left : b.top) - 4);
      const parts = horizontal ? [values.join(' ')] : values.map(String);
      const size = Math.min(grid.cellSize * 0.38, horizontal ? space / (0.64 * parts[0].length) : space / (1.12 * parts.length));
      const width = horizontal ? Math.min(space, (0.64 * parts[0].length) * size) : Math.min(space, parts.length * size * 1.12);
      return <g key={axis + index} data-clue-axis={axis} data-clue-index={index}>
        {parts.map((part, i) => <text key={i} x={horizontal ? x - 3 - width/2 : x}
          y={horizontal ? y : y - 3 - width + (i + 0.5) * size * 1.12} fontSize={size}>{part}</text>)}
      </g>;
    }))}
  </g>;
}

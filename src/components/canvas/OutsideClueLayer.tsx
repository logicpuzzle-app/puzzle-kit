import { useCanvasRenderState } from '../../hooks/useCanvasRenderState';
import { kakuroCellCorners } from '../../utils/kakuroGeometry';
import { hintPosition } from './ringHintLayout';
import { usesOutsideList, isOutsideSymbol, orderedRuns, perimeterSides, sideAxis } from '../../constraints/helpers/perimeter';
import { outsideClues } from '../../constraints/helpers/runClues';
import { fillProfile, outsideKind } from '../../constraints/inputProfile';
import { lattice } from '../../constraints/helpers/lattice';

export function OutsideClueLayer() {
  const state = useCanvasRenderState();
  const { puzzle, showProblemLayer, grid, currentSchemaId, useTopology } = state;
  const kind = currentSchemaId === null ? state.workspaceOutside : outsideKind(currentSchemaId);
  const weights = kind === 'position-sum';
  if (!showProblemLayer || (!puzzle.problem.rowClues && !puzzle.problem.colClues && kind !== 'balanced-counts' && !weights)) return null;
  const b = lattice({ ...state, referenceMode: useTopology ? 'topology' : 'grid' });
  if (!b) return null;
  const clues = outsideClues(puzzle.problem, kind ?? 'outside-runs', b.h, b.w);
  if (!clues) return null;
  // Only the leading sums are editable and saved. On the opposite sides
  // show the position weights. Empty sums mean zero in this vocabulary.
  if (weights) {
    for (const [near, far, size] of [['left', 'right', b.h], ['top', 'bottom', b.w]] as const) {
      for (let i = 0; i < size; i++) {
        if (!clues.sides[near].has(i)) clues.sides[near].set(i, [0]);
        clues.sides[far].set(i, [i + 1]);
      }
    }
  }
  const coral = fillProfile(currentSchemaId)?.clue === 'coral';
  // A missing pivot is the midpoint in the solver, including the boundary
  // between the two central columns on an even-width board. Only draw it.
  const midpoint = kind === 'balanced-counts' && clues.sides.bottom.size === 0;
  if (midpoint) clues.sides.bottom.set(Math.floor((b.w - 1) / 2), ['▲']);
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
      const joint = kind === 'line-comparison' || (midpoint && b.w % 2 === 0);
      const x = joint ? end.x : (start.x + end.x) / 2, y = joint ? end.y : (start.y + end.y) / 2;
      const margin = horizontal ? (far ? grid.marginRight : b.left) : (far ? grid.marginBottom : b.top);
      const inset = kind === 'stream-runs' ? (horizontal ? grid.exportPaddingLeft : grid.exportPaddingTop) : 0;
      const space = Math.max(10, grid.outerPadding + grid.cellSize * (margin ?? 0) + (inset ?? 0) - 4);
      if (weights && far) {
        const r = Math.min(space * .43, grid.cellSize * .25), offset = r + 3;
        const cx = horizontal ? x + offset : x, cy = horizontal ? y : y + offset;
        return <g key={side + index} data-position-weight={side}>
          <circle cx={cx} cy={cy} r={r} stroke="#52606f" strokeWidth={1} fill="white" />
          <text x={cx} y={cy} dominantBaseline="central" fontSize={r * (index < 9 ? 1.28 : 1.03)}>{values[0]}</text>
        </g>;
      }
      const group = usesOutsideList(kind);
      const label = group ? String(values[0]) : undefined;
      const digits = label?.split(',');
      if (digits && !orderedRuns(kind, side)) {
        const unit = Math.min(space, grid.cellSize);
        const offset = (far ? 1 : -1) * (3 + unit / 2);
        return <g key={side + index} data-clue-axis={horizontal ? 'row' : 'column'}
          data-clue-side={side} data-clue-index={index} aria-label={label}>
          {digits.map((digit, i) => {
            const [dx, dy] = hintPosition(digits.length, i);
            return <text key={i} dominantBaseline="central" x={x + (horizontal ? offset : 0) + dx * unit}
              y={y + (horizontal ? 0 : offset) + dy * unit} fontSize={unit * (digits.length === 1 ? 0.4 : 0.35)}>{digit}</text>;
          })}
        </g>;
      }
      if (!group && isOutsideSymbol(kind)) {
        const label = String(values[0]);
        const rotate = horizontal && kind === 'line-comparison' && label !== '=';
        // Turning an inequality for a row makes its height the horizontal extent.
        const extent = horizontal && !rotate ? 0.65 * label.length : 1.16;
        const alongEdge = horizontal ? 1.16 : 0.65 * label.length;
        const size = Math.min(grid.cellSize * 0.4, space / extent, (grid.cellSize - 3) / alongEdge);
        const offset = (far ? 1 : -1) * (3 + extent * size / 2);
        const tx = horizontal ? x + offset : x;
        const ty = horizontal ? y : y + offset;
        return <g key={side + index} data-clue-axis={horizontal ? 'row' : 'column'}
          data-clue-side={side} data-clue-index={index} data-midpoint={midpoint || undefined}>
          <text dominantBaseline="central" x={tx} y={ty} fontSize={size}
            transform={rotate ? `rotate(90 ${tx} ${ty})` : undefined}>{label}</text>
        </g>;
      }
      const runs = digits ?? values.map(String);
      // Coral clues have no order. Use the long axis of the margin when
      // a single printed line would make the individual digits too small.
      if (coral && runs.length > 1) {
        const step = grid.cellSize * 0.86 / runs.length;
        const widest = Math.max(...runs.map(run => run.length)) * 0.62;
        const font = Math.min(grid.cellSize * 0.36, (horizontal ? space : step) / widest, (horizontal ? step : space) * 0.91);
        const offset = 3 + space / 2;
        return <g key={side + index} data-clue-axis={horizontal ? 'row' : 'column'}
          data-clue-side={side} data-clue-index={index} aria-label={runs.join(', ')}>
          {runs.map((run, i) => {
            const along = (i - (runs.length - 1) / 2) * step;
            return <text key={i} dominantBaseline="central" x={x + (horizontal ? -offset : along)}
              y={y + (horizontal ? along : -offset)} fontSize={font}>{run}</text>;
          })}
        </g>;
      }
      const parts = horizontal ? [runs.join(' ')] : runs;
      const size = Math.min(grid.cellSize * 0.38, horizontal ? space / (0.64 * parts[0].length) : space / (1.12 * parts.length));
      const width = horizontal ? Math.min(space, (0.64 * parts[0].length) * size) : Math.min(space, parts.length * size * 1.12);
      const offset = (far ? 1 : -1) * (3 + width/2);
      return <g key={side + index} data-clue-axis={horizontal ? 'row' : 'column'} data-clue-side={side} data-clue-index={index} aria-label={label}>
        {parts.map((part, i) => <text key={i} dominantBaseline="central" x={horizontal ? x + offset : x}
          y={horizontal ? y : y + offset - width/2 + (i + 0.5) * size * 1.12} fontSize={size}>{part}</text>)}
      </g>;
    }))}
  </g>;
}

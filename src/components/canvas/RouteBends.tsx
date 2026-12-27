import { useMemo } from 'react';
import { terrainColors } from '../../constraints/helpers/terrainClues';
import { diagonalBends } from '../../constraints/validators/roomLoop';
import { fireBends } from '../../constraints/validators/terrain';
import type { FireBend } from '../../constraints/validators/projection';
import type { PuzzleElements } from '../../types';
import { resolveBoardPoint } from '../../utils/lineReferences';
import { getStrokeWidth } from '../../utils/lineRender';
import type { ResolveContext } from '../../utils/pointResolver';

const ul = 'M 0 -1 A 1 1 0 0 1 -1 0';
const ur = 'M 0 -1 A 1 1 0 0 0 1 0';
const dl = 'M 0 1 A 1 1 0 0 0 -1 0';
const dr = 'M 0 1 A 1 1 0 0 1 1 0';
const corners: Record<FireBend, string> = { ul, ur, dl, dr, ulDr: ul + dr, urDl: ur + dl };

// Keep the original hit targets and history. Paint only the small disc
// where the ordinary center-to-center strokes meet, below corner clues.
export function RouteBends({ diagonal, grid, useTopology, topology, problem, answer, color }: ResolveContext & {
  diagonal: boolean; problem: PuzzleElements; answer: PuzzleElements; color?: string;
}) {
  return useMemo(() => {
    const context = { grid, useTopology, topology };
    if (useTopology && !topology) return null;
    const bends = (diagonal ? diagonalBends : fireBends)({ ...context, puzzle: { problem, answer } });
    if (!bends?.size) return null;
    const radius = grid.cellSize * (diagonal ? 0.37 : 0.29);
    const strokes = Object.values(answer.lines);
    const byCell = new Map<string, typeof strokes[number]>();
    for (const line of strokes) {
      if (line.from !== undefined) byCell.set(line.from, line);
      if (line.to !== undefined) byCell.set(line.to, line);
    }
    return <g pointerEvents="none" className={diagonal ? 'diagonal-bends' : 'fire-bends'}>
      {Array.from(bends, ([id, bend]) => {
        const center = resolveBoardPoint(id, 'cell', context)?.position;
        // A long stroke may pass through a center without ending there.
        const stroke = byCell.get(id) ?? strokes[0];
        if (!center || !stroke) return null;
        return <g key={id} data-fire-bend={diagonal ? undefined : bend} data-diagonal-bend={diagonal ? bend : undefined}
          transform={`translate(${center.x} ${center.y}) scale(${radius})`}>
          <circle r={1} fill={diagonal ? 'white' : terrainColors.fire} />
          <path d={corners[bend]} stroke={color ?? stroke.color} strokeWidth={getStrokeWidth(stroke.thickness) / radius}
            strokeLinecap="round" fill="none" />
        </g>;
      })}
    </g>;
  }, [diagonal, grid, useTopology, topology, problem, answer, color]);
}

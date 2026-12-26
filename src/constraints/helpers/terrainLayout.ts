import type { Lattice } from './lattice';
import { isBlackSurface } from './lattice';
import type { LitsContext } from './litsBorders';
import { mirrorClue, type Mirror } from './reflectClues';
import { gridDigitMax, inDomain, numberDomain } from './numberSpec';
import { onlyLoopFields, loopWalls } from './roomLoopLayout';
import { terrainNumbers, colorForTerrain } from './terrainClues';
import type { TerrainKind } from '../types';

export function terrainLayout(ctx: LitsContext, kind: TerrainKind, b: Lattice) {
  const { problem } = ctx.puzzle;
  const fields = kind === 'barns' ? ['surfaces', 'lines', 'roomMap'] : ['surfaces', 'numbers'];
  if (b.cells.size !== b.h * b.w || !onlyLoopFields(problem, fields)) return null;
  const sides = kind === 'barns' ? loopWalls(ctx)?.sides : [];
  if (!sides) return null;
  const labels = new Map<string, number>();
  const marks = new Set<string>();
  const mirrors = new Map<string, Mirror>();
  const spec = terrainNumbers(kind);
  const domain = spec && numberDomain(spec, gridDigitMax(spec, b.h, b.w));
  for (const [id, n] of Object.entries(problem.numbers)) {
    if (!domain || n.id !== id || n.layer !== 'problem' || !b.cells.has(n.cellId) ||
        n.position !== 'center' || n.direction !== undefined || n.angle !== undefined ||
        n.clueShade !== undefined || n.sightOrder !== undefined || n.candidates ||
        labels.has(n.cellId) || mirrors.has(n.cellId) || !inDomain(domain, n.value)) return null;
    if (kind === 'reflect') {
      const clue = mirrorClue(n.value);
      if (!clue) return null;
      mirrors.set(n.cellId, clue.mark);
      if (clue.length !== undefined) labels.set(n.cellId, clue.length);
      continue;
    }
    const unknown = n.value === '?' || (kind === 'geradeweg' && n.value === '0');
    labels.set(n.cellId, unknown ? -1 : Number(n.value));
  }
  const color = colorForTerrain(kind);
  for (const [id, s] of Object.entries(problem.surfaces)) {
    if (s.id !== id || s.layer !== 'problem' || !b.cells.has(s.cellId) || marks.has(s.cellId) ||
        s.displayMode && s.displayMode !== 'fill' || typeof s.color !== 'string') return null;
    if (kind === 'ringring' ? !isBlackSurface(s) : s.color.toUpperCase() !== color) return null;
    marks.add(s.cellId);
  }
  return { marks, labels, sides, mirrors };
}

import type { PuzzleElements } from '../../types';
import { circleClue } from '../../utils/circleClues';
import { dotSymbol } from './fillMarks';
import { cellLabels, plainCellNumbers, type Lattice } from './lattice';
import { onlyLoopFields } from './roomLoopLayout';

export type CirclePath = 'coffeemilk' | 'mintonette' | 'timebomb' | 'armyants';

export function hasCirclePaths(pid: unknown): pid is CirclePath {
  return pid === 'coffeemilk' || pid === 'mintonette' || pid === 'timebomb' || pid === 'armyants';
}

export const coffeeCircles = ['circle', 'circle-empty', 'circle-unshade', 'circle-filled', 'circle-shade', dotSymbol.gray];
export function coffeeTone(symbol: string) {
  return symbol === dotSymbol.gray ? 'gray' : circleClue(symbol);
}

export function circleClues(pid: CirclePath, b: Lattice, problem: PuzzleElements) {
  if (b.cells.size !== b.h * b.w) return null;
  const labels = new Map<string, number>();
  if (pid === 'coffeemilk') {
    if (!onlyLoopFields(problem, ['symbols'])) return null;
    for (const [id, s] of Object.entries(problem.symbols)) {
      const tone = coffeeTone(s.symbolType);
      if (id !== s.id || s.layer !== 'problem' || s.pointType !== 'cell' || !b.cells.has(s.cellId) ||
          labels.has(s.cellId) || !tone || s.rotation !== 0) return null;
      labels.set(s.cellId, tone === 'white' ? 1 : tone === 'black' ? 2 : 3);
    }
  } else {
    if (!onlyLoopFields(problem, pid === 'armyants' ? ['numbers', 'lines', 'roomMap'] : ['numbers']) || !plainCellNumbers(problem, 'problem')) return null;
    const counts = cellLabels(b, problem);
    if (!counts || counts.size !== Object.keys(problem.numbers).length) return null;
    for (const [id, v] of counts) {
      if (v !== '?' && (!/^(?:0|[1-9]\d{0,3})$/.test(v) || Number(v) > 4095)) return null;
      if (pid === 'armyants' && v === '0') return null;
      labels.set(id, v === '?' ? -1 : Number(v));
    }
  }
  return labels;
}

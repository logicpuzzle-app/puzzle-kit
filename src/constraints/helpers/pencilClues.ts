import type { PuzzleElements } from '../../types';
import { cellLabels, plainCellNumbers, type Lattice } from './lattice.js';
import { onlyLoopFields } from './roomLoopLayout.js';
import { pencilTips } from './pencilMarks.js';

export function pencilClues(b: Lattice, problem: PuzzleElements, answer?: PuzzleElements) {
  if (b.cells.size !== b.h*b.w || !onlyLoopFields(problem, ['numbers', 'symbols']) ||
      !plainCellNumbers(problem, 'problem') ||
      Object.values(problem.numbers).some(n => n.clueShade !== undefined || n.sightOrder !== undefined)) return null;
  const values = cellLabels(b, problem);
  if (!values || values.size !== Object.keys(problem.numbers).length) return null;
  const labels = new Map<string, number>(), tips = new Map<string, number>();
  for (const [id, n] of values) {
    if (n === '?') labels.set(id, -1);
    else if (/^(?:0|[1-9]\d{0,3})$/.test(n) && Number(n) <= 4095) labels.set(id, Number(n));
    else return null;
  }
  for (const layer of ['problem', 'answer'] as const) {
    const elements = layer === 'problem' ? problem : answer;
    if (!elements) continue;
    for (const [id, s] of Object.entries(elements.symbols)) {
      const dir = pencilTips.findIndex(t => t.symbol === s.symbolType) + 1;
      if (!dir || s.id !== id || s.layer !== layer || s.pointType !== 'cell' ||
          s.rotation !== 0 || s.directions || s.directionAngles || !b.cells.has(s.cellId) ||
          labels.has(s.cellId) || tips.has(s.cellId)) return null;
      tips.set(s.cellId, dir);
    }
  }
  return { labels, tips };
}

import type { PuzzleElements } from '../../types';
import { grayClueColor } from './cellBackground.js';
import { cellLabels, plainCellNumbers, type Lattice } from './lattice.js';
import { onlyLoopFields } from './roomLoopLayout.js';

export function balloonClues(b: Lattice, problem: PuzzleElements) {
  if (b.cells.size !== b.h * b.w || !onlyLoopFields(problem, ['numbers', 'surfaces', 'ruleParameters']) ||
      !plainCellNumbers(problem, 'problem') ||
      Object.values(problem.numbers).some(n => n.clueShade !== undefined || n.sightOrder !== undefined)) return null;
  const settings = problem.ruleParameters;
  if (settings !== undefined && (!settings || typeof settings !== 'object' || Array.isArray(settings) ||
      Object.keys(settings).some(k => k !== 'separateString') ||
      settings.separateString !== undefined && typeof settings.separateString !== 'boolean')) return null;
  const values = cellLabels(b, problem);
  if (!values || values.size !== Object.keys(problem.numbers).length) return null;
  const labels = new Map<string, number>();
  for (const [id, v] of values) {
    if (v === '?') labels.set(id, -1);
    else if (/^[1-9]\d{0,3}$/.test(v) && Number(v) <= 4095) labels.set(id, Number(v));
    else return null;
  }
  const gray = new Set<string>();
  for (const [id, s] of Object.entries(problem.surfaces)) {
    if (id !== s.id || s.layer !== 'problem' || !b.cells.has(s.cellId) || gray.has(s.cellId) ||
        labels.has(s.cellId) || typeof s.color !== 'string' || s.color.toLowerCase() !== grayClueColor ||
        s.displayMode !== undefined && s.displayMode !== 'fill') return null;
    gray.add(s.cellId);
  }
  return { gray, labels, separate: settings?.separateString ?? false };
}

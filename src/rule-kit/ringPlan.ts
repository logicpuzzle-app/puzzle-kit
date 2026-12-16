import { readRuns, type Run } from '../constraints/helpers/runValues.js';
import type { RulePredicate } from './sets.js';

// These predicates don't introduce another editable layer. Their actual
// meaning stays with the installed solver, which receives the complete set.
const shading = new Set(['connected', 'noSquare', 'atLeastOne', 'runLimit', 'touchBoundary', 'placement']);

export function ringFormat(tools: string[], rules: RulePredicate[]) {
  if (tools.length !== 1 || tools[0] !== 'ring-runs') return;
  const boards = rules.filter(r => r.type === 'tapaBoard');
  if (boards.length !== 1 || boards[0].grid !== 'square' || Object.keys(boards[0]).length !== 2) return;
  const readings = rules.filter(r => r.type !== 'tapaBoard' && !shading.has(r.type));
  if (readings.length === 2 && readings.every(r => Object.keys(r).length === 1) &&
      readings.some(r => r.type === 'whiteClues') && readings.some(r => r.type === 'ringRuns')) return 'runs' as const;
}

export type RingFormat = NonNullable<ReturnType<typeof ringFormat>>;

/** The comma-separated token is a format for exchange with ProgramBoard,
 * not an input shortcut. A multi-digit item must never turn into two runs. */
export function ringValues(mark: unknown): Run[] | undefined {
  if (typeof mark !== 'string' || !mark.startsWith('seq:')) return;
  const text = mark.slice(4);
  const values = readRuns(text, 'ring-runs', 8);
  if (values?.join(',') === text) return values;
}

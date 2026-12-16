import { readRingInput, type RingFormat } from '../constraints/helpers/runValues.js';
import type { RulePredicate } from './sets.js';

// These predicates don't introduce another editable layer. Their actual
// meaning stays with the installed solver, which receives the complete set.
const shading = new Set(['connected', 'noSquare', 'atLeastOne', 'runLimit', 'touchBoundary', 'placement']);

export const ringRoomTool = 'tapa:region';
const roomOperators = new Set(['matching-regions', 'inverted-regions', 'two-visits', 'dual-region-hints']);

// Only predicates that consume the complete, editable partition belong
// here. Fixed quadrants and optional membership have different semantics.
function readsPartition(rule: RulePredicate) {
  if (rule.type === 'quota') return Object.keys(rule).length === 3 && Array.isArray(rule.groups) &&
    rule.groups.length === 1 && rule.groups[0] === 'room' && typeof rule.count === 'number' &&
    Number.isSafeInteger(rule.count) && rule.count >= 0;
  return rule.type === 'placement' && Object.keys(rule).length === 2 &&
    typeof rule.operator === 'string' && roomOperators.has(rule.operator);
}

export function ringFormat(tools: string[], rules: RulePredicate[]): RingFormat | undefined {
  const region = tools.includes(ringRoomTool);
  if (!tools.includes('ring-runs') || tools.length !== (region ? 2 : 1)) return;
  const partitions = rules.filter(r => r.type === 'quota' || (r.type === 'placement' &&
    (region || (typeof r.operator === 'string' && roomOperators.has(r.operator)))));
  if (partitions.length !== Number(region) || !partitions.every(readsPartition)) return;
  const boards = rules.filter(r => r.type === 'tapaBoard');
  if (boards.length !== 1 || boards[0].grid !== 'square' || Object.keys(boards[0]).length !== 2) return;
  const white = rules.filter(r => r.type === 'whiteClues');
  if (white.length > 1 || white.some(r => Object.keys(r).length !== 1)) return;
  const readings = rules.filter(r => r.type !== 'tapaBoard' && r.type !== 'whiteClues' &&
    !shading.has(r.type) && !partitions.includes(r));
  if (readings.length !== 1) return;
  const [reading] = readings;
  if (white.length && reading.type === 'ringRuns' && Object.keys(reading).length === 1) return 'runs';
  if (!region && reading.type === 'readClue' && Object.keys(reading).length === 2 &&
      typeof reading.operator === 'string' && reading.operator.trim()) return 'digits';
}

/** The comma-separated token is a format for exchange with ProgramBoard,
 * not an input shortcut. A multi-digit item must never turn into two runs. */
export function ringValues(mark: unknown, format: RingFormat) {
  if (typeof mark !== 'string' || !mark.startsWith('seq:')) return;
  const text = mark.slice(4);
  const values = readRingInput(text, format);
  if (values?.join(',') === text) return values;
}

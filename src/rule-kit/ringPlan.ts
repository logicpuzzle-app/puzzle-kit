import type { FixedPartition } from '../constraints/helpers/fixedPartition.js';
import { readRingInput, type RingFormat } from '../constraints/helpers/runValues.js';
import type { RulePredicate } from './sets.js';

// These predicates don't introduce another editable layer. Their actual
// meaning stays with the installed solver, which receives the complete set.
const shading = new Set(['connected', 'noSquare', 'atLeastOne', 'runLimit', 'touchBoundary', 'placement']);

export const ringRoomTool = 'tapa:region';
const outlined = new Set(['distinct-regions']);
const roomOperators = new Set(['matching-regions', 'inverted-regions', 'two-visits', 'dual-region-hints']);

// This placement compares corresponding cells in four congruent quadrants.
// Its solver derives the regions from the dimensions, ignoring free strokes.
const fixed = new Map<string, FixedPartition>([
  ['incremental-regions', Object.freeze({ down: 2, across: 2 })],
]);

interface RingPlan { ring: RingFormat; region: boolean; outlines?: boolean; partition?: FixedPartition }

function usesRooms(operator: unknown) {
  return typeof operator === 'string' && (roomOperators.has(operator) || outlined.has(operator) || fixed.has(operator));
}

function readsPartition(rule: RulePredicate) {
  if (rule.type === 'quota') return Object.keys(rule).length === 3 && Array.isArray(rule.groups) &&
    rule.groups.length === 1 && rule.groups[0] === 'room' && typeof rule.count === 'number' &&
    Number.isSafeInteger(rule.count) && rule.count >= 0;
  return rule.type === 'placement' && Object.keys(rule).length === 2 && usesRooms(rule.operator);
}

export function ringPlan(tools: string[], rules: RulePredicate[]): RingPlan | undefined {
  const region = tools.includes(ringRoomTool);
  if (!tools.includes('ring-runs') || tools.length !== (region ? 2 : 1)) return;
  const partitions = rules.filter(r => r.type === 'quota' ||
    (r.type === 'placement' && (region || usesRooms(r.operator))));
  if (partitions.length !== Number(region) || !partitions.every(readsPartition)) return;
  const operator = partitions[0]?.operator;
  const outlines = typeof operator === 'string' && outlined.has(operator);
  const partition = typeof operator === 'string' ? fixed.get(operator) : undefined;
  const boards = rules.filter(r => r.type === 'tapaBoard');
  if (boards.length !== 1 || boards[0].grid !== 'square' || Object.keys(boards[0]).length !== 2) return;
  const white = rules.filter(r => r.type === 'whiteClues');
  if (white.length > 1 || white.some(r => Object.keys(r).length !== 1)) return;
  const readings = rules.filter(r => r.type !== 'tapaBoard' && r.type !== 'whiteClues' &&
    !shading.has(r.type) && !partitions.includes(r));
  if (readings.length !== 1) return;
  const [reading] = readings;
  if (white.length && reading.type === 'ringRuns' && Object.keys(reading).length === 1)
    return { ring: 'runs', region: region && !partition && !outlines, outlines, partition };
  if (!region && reading.type === 'readClue' && Object.keys(reading).length === 2 &&
      typeof reading.operator === 'string' && reading.operator.trim()) return { ring: 'digits', region: false };
}

/** The comma-separated token is a format for exchange with ProgramBoard,
 * not an input shortcut. A multi-digit item must never turn into two runs. */
export function ringValues(mark: unknown, format: RingFormat) {
  if (typeof mark !== 'string' || !mark.startsWith('seq:')) return;
  const text = mark.slice(4);
  const values = readRingInput(text, format);
  if (values?.join(',') === text) return values;
}

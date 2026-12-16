import { isPairMode, type PairMode } from '../types/boundaryClue.js';
import { isCircleReading, circleTool, type CircleReading } from '../constraints/helpers/circleHints.js';
import type { Background } from '../constraints/helpers/cellBackground.js';
import { backgroundMode, usesBackground, backgroundTool } from './background.js';
import { isOutsideSymbol, isPerimeterReading, type PerimeterPlan } from '../constraints/helpers/perimeter.js';
import { isWritten, writtenReadings } from '../constraints/helpers/writtenClues.js';
import type { FixedPartition } from '../constraints/helpers/fixedPartition.js';
import { readRingInput, type RingFormat } from '../constraints/helpers/runValues.js';
import type { RulePredicate } from './sets.js';

// These predicates don't introduce another editable layer. Their actual
// meaning stays with the installed solver, which receives the complete set.
const shading = new Set(['connected', 'noSquare', 'atLeastOne', 'runLimit', 'touchBoundary', 'placement']);

export const ringRoomTool = 'tapa:region';
export const pairTool = 'tapa:edge';
export const perimeterTool = 'tapa:out';
export const writtenTool = 'tapa:ctext';
const outlined = new Set(['distinct-regions']);
const roomOperators = new Set(['matching-regions', 'inverted-regions', 'two-visits', 'dual-region-hints']);

// This placement compares corresponding cells in four congruent quadrants.
// Its solver derives the regions from the dimensions, ignoring free strokes.
const fixed = new Map<string, FixedPartition>([
  ['incremental-regions', Object.freeze({ down: 2, across: 2 })],
]);

type RingPlan = PerimeterPlan & { ring: RingFormat; region: boolean; pairMode?: PairMode; background?: Background; circles?: CircleReading; outlines?: boolean; partition?: FixedPartition }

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
  if (tools.length === 1 && tools[0] === writtenTool) {
    const boards = rules.filter(r => r.type === 'tapaBoard');
    const readings = rules.filter(r => r.type === 'placement');
    const op = readings[0]?.operator;
    if (!isWritten(op) || readings.length !== 1 || Object.keys(readings[0]).length !== 2 ||
        boards.length !== 1 || boards[0].grid !== 'square' ||
        boards[0].style !== writtenReadings[op].style ||
        Object.keys(boards[0]).length !== (boards[0].style ? 3 : 2) ||
        rules.some(r => r.type !== 'tapaBoard' && !shading.has(r.type))) return;
    return { ring: op, region: false };
  }
  if (rules.some(r => r.type === 'placement' && isWritten(r.operator))) return;
  const region = tools.includes(ringRoomTool);
  const outside = tools.includes(perimeterTool);
  const layered = tools.includes(backgroundTool);
  const marked = tools.includes(circleTool);
  const paired = tools.includes(pairTool);
  if (!tools.includes('ring-runs') || tools.length !== (region || outside || layered || marked || paired ? 2 : 1)) return;
  const backgrounds = rules.filter(usesBackground);
  if (backgrounds.length !== Number(layered)) return;
  const background = layered ? backgroundMode(backgrounds[0]) : undefined;
  if (layered && !background) return;
  const placements = rules.filter(r => r.type === 'placement');
  const placement = placements.length === 1 && Object.keys(placements[0]).length === 2
    ? placements[0].operator : undefined;
  // Both a matching tool and a single reading are required. A missing
  // tool must not fall back to a plain run puzzle without its clues.
  if (paired ? !isPairMode(placement) : placements.some(r => isPairMode(r.operator))) return;
  if (marked ? !isCircleReading(placement) : placements.some(r => isCircleReading(r.operator))) return;
  if (outside ? !isPerimeterReading(placement) : placements.some(r => isPerimeterReading(r.operator))) return;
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
    !shading.has(r.type) && !partitions.includes(r) && r.type !== 'equalColors');
  if (readings.length !== 1) return;
  const [reading] = readings;
  if (background) {
    if (!white.length || placements.some(r => !usesBackground(r))) return;
    if (background === 'candidate-count' && reading === backgrounds[0])
      return { ring: 'candidates', region: false, background };
    if (background === 'fixed-white' && reading.type === 'ringRuns' && Object.keys(reading).length === 1)
      return { ring: 'runs', region: false, background };
    return;
  }
  if (white.length && reading.type === 'ringRuns' && Object.keys(reading).length === 1) {
    if (paired && isPairMode(placement)) return { ring: 'runs', region: false, pairMode: placement };
    if (marked && isCircleReading(placement)) return { ring: 'runs', region: false, circles: placement };
    if (outside && isPerimeterReading(placement)) {
      const edge = isOutsideSymbol(placement) ? { outsideSymbol: placement } : { runCount: placement };
      return { ring: 'runs', region: false, ...edge };
    }
    return { ring: 'runs', region: region && !partition && !outlines, outlines, partition };
  }
  if (outside || marked || paired) return;
  if (!region && reading.type === 'readClue' && Object.keys(reading).length === 2 &&
      typeof reading.operator === 'string' && reading.operator.trim()) return { ring: 'digits', region: false };
}

/** Check the canonical exchange format. A multi-digit item must never
 * turn into two runs or lose its leading zero. */
export function ringValues(mark: unknown, format: RingFormat) {
  const prefix = isWritten(format) ? 'text:' : 'seq:';
  if (typeof mark !== 'string' || !mark.startsWith(prefix)) return;
  const text = mark.slice(prefix.length);
  const values = readRingInput(text, format);
  if (values?.join(',') === text) return values;
}

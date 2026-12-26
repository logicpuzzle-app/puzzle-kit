import { upperBound } from '../../algorithms/bounds.js';

// The exchange format numbers the sides clockwise. Indexes within a
// side are always left-to-right or top-to-bottom, even on the far sides.
export const perimeterSides = ['top', 'right', 'bottom', 'left'] as const;
export type PerimeterSide = typeof perimeterSides[number];
export type PerimeterAxis = 'row' | 'col';
const leading = ['top', 'left'] as const;
// The same outside entry can describe a whole line or a group of
// surrounding runs. Style is an exchange field, never a puzzle identifier.
export const hintGroups = {
  'first-hint': { sides: perimeterSides, style: 'easyas', inside: undefined },
  'outside-hints': { sides: perimeterSides, style: 'taca', inside: 'wall-and-runs' },
} as const;
export type HintGroup = keyof typeof hintGroups;
export const isHintGroup = (kind: unknown): kind is HintGroup =>
  typeof kind === 'string' && Object.hasOwn(hintGroups, kind);

export function orderedRuns(kind: unknown, side: PerimeterSide) {
  return (kind === 'white-run-sums' || kind === 'outside-hints' || kind === 'stream-runs') && (side === 'left' || side === 'top');
}

export function usesOutsideList(kind: unknown) {
  return isHintGroup(kind) || kind === 'white-run-sums' || kind === 'stream-runs';
}

export function poleSign(side: PerimeterSide) {
  return side === 'top' || side === 'left' ? '+' : '−';
}

const symbols = {
  'first-letter': { sides: perimeterSides },
  'pole-counts': { sides: perimeterSides },
  'white-run-sums': { sides: leading },
  'stream-runs': { sides: leading },
  ...hintGroups,
  'line-comparison': { sides: ['right', 'bottom'] },
  'balanced-counts': { sides: ['bottom'] },
  'run-arithmetic': { sides: perimeterSides },
} as const;

export type OutsideSymbol = keyof typeof symbols;
export type PerimeterReading = RunCount | OutsideSymbol;
export const isOutsideSymbol = (kind: unknown): kind is OutsideSymbol =>
  typeof kind === 'string' && Object.hasOwn(symbols, kind);
export const isPerimeterReading = (kind: unknown): kind is PerimeterReading =>
  (isRunCount(kind) && kind !== 'position-sum' && kind !== 'question-count') || isOutsideSymbol(kind);

const readings = {
  'first-run': { sides: perimeterSides, min: 1 },
  'paired-rows': { sides: ['right', 'left'], min: 0 },
  'path-length': { sides: perimeterSides, min: 1 },
  'shortest-run': { sides: leading, min: 1 },
  'run-sums': { sides: leading, min: 0 },
  'position-sum': { sides: leading, min: 0 },
  'question-count': { sides: perimeterSides, min: 0 },
  'visible-runs': { sides: perimeterSides, min: 0 },
  'line-count': { sides: perimeterSides, min: 0 },
  'heights': { sides: perimeterSides, min: 1 },
  'block-sum': { sides: leading, min: 0 },
  'sandwich': { sides: perimeterSides, min: 0 },
} as const;
export type RunCount = keyof typeof readings;
export type OutsideCount = RunCount | 'outside-number-zero';
export const isRunCount = (kind: unknown): kind is RunCount =>
  typeof kind === 'string' && Object.hasOwn(readings, kind);
export const isOutsideCount = (kind: unknown): kind is OutsideCount =>
  kind === 'outside-number-zero' || isRunCount(kind);

export function allowedSides(kind: unknown): readonly PerimeterSide[] {
  if (isOutsideSymbol(kind)) return symbols[kind].sides;
  return isRunCount(kind) ? readings[kind].sides : leading;
}

export function outsidePositions(kind: unknown, count: number) {
  return kind === 'line-comparison' ? Math.max(0, count - 1) : count;
}

export function outsideLimit(kind: unknown, length: number, count: number) {
  if (kind === 'paired-rows') return upperBound('halfSide', count, length);
  // A shaded cell contributes its one-based position in the row or column.
  if (kind === 'position-sum') return upperBound('positionSum', count, length);
  if (kind === 'block-sum') return upperBound('blockSum', count, length);
  if (kind === 'sandwich') return upperBound('sandwich', count, length);
  // A path entering the board may turn and visit any cell once.
  return kind === 'path-length' ? upperBound('area', count, length) : length;
}

export function outsideMinimum(kind: OutsideCount | OutsideSymbol) {
  return isRunCount(kind) ? readings[kind].min : 0;
}

export const leadingSide = (axis: PerimeterAxis) => axis === 'row' ? 'left' : 'top';
export const sideAxis = (side: PerimeterSide) => side === 'top' || side === 'bottom' ? 'col' : 'row';

export function edgeRange(h: number, w: number, side: PerimeterSide) {
  const row = sideAxis(side) === 'row';
  const start = side === 'top' ? 0 : side === 'right' ? w : side === 'bottom' ? w + h : 2*w + h;
  return { start, count: row ? h : w, length: row ? w : h };
}

export function outsideSlot(h: number, w: number, side: PerimeterSide, index: number) {
  if (!perimeterSides.includes(side)) return;
  const { start, count } = edgeRange(h, w, side);
  if (Number.isInteger(index) && index >= 0 && index < count) return start + index;
}

export function readOutsideSlot(h: number, w: number, slot: number) {
  if (!Number.isInteger(slot)) return;
  for (const side of perimeterSides) {
    const { start, count, length } = edgeRange(h, w, side);
    if (slot >= start && slot < start + count) return { side, index: slot - start, length, count };
  }
}

// Numeric and symbolic constraints share coordinates but never the payload.
// Preserve the existing runCount field for consumers of numeric plans.
export type PerimeterPlan =
  | { runCount?: RunCount; outsideSymbol?: never }
  | { outsideSymbol: OutsideSymbol; runCount?: never };

export function perimeterReading(plan: PerimeterPlan) {
  return plan.outsideSymbol ?? plan.runCount;
}

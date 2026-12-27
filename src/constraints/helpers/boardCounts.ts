import { upperBound } from '../../algorithms/bounds.js';
import { lineAlphabet } from './cellLetters.js';

/** Integer clues that apply to the whole board. The exchange key also
 * determines the allowed range, initial value and how to label the input. */
export const boardCounts = {
  clusterSize: {
    initial: 1, min: 1, max: () => 144,
    input: 'ruleDb.starSize', summary: 'ruleDb.starQuota',
  },
  lineStars: {
    initial: 1, min: 1, max: (area: number) => upperBound('lineStars', 1, area),
    sizes: Object.freeze([4, 6, 8]),
    input: 'ruleDb.starCount', summary: 'ruleDb.starLines',
  },
  lineHoles: {
    initial: 1, min: 1, max: (area: number) => upperBound('lineHoles', 1, area),
    sizes: Object.freeze([4, 5, 6]), related: ['holeWeight'],
    input: 'ruleDb.holeCount', summary: 'ruleDb.holeLines',
  },
  holeWeight: {
    initial: 3, min: 1, max: () => 32,
    input: 'ruleDb.holeWeight', summary: 'ruleDb.holeUnit',
  },
  whiteDigits: {
    initial: 3, min: 1, max: () => 5,
    sizes: Object.freeze([7, 8, 10]),
    input: 'ruleDb.whiteMax', summary: 'ruleDb.whiteRange',
  },
  distinctDigits: {
    initial: 5, min: 1, max: () => 5,
    sizes: Object.freeze([4, 5, 6]),
    input: 'ruleDb.whiteMax', summary: 'ruleDb.distinctRange',
  },
  sumDigits: {
    initial: 3, min: 1, max: () => 9,
    input: 'ruleDb.whiteMax', summary: 'ruleDb.distinctRange',
  },
  abcSize: {
    initial: 3, min: 1, max: (area: number) => upperBound('alphabetLimit', 1, area),
    input: 'ruleDb.letterSet', summary: 'ruleDb.letterLines',
  },
  lineLetters: {
    initial: 3, min: 1, max: () => lineAlphabet.length,
    sizes: Object.freeze([4, 6, 8]),
    input: 'ruleDb.letterSet', summary: 'ruleDb.letterLines',
  },
  lineDigits: {
    initial: 3, min: 1, max: (area: number) => upperBound('lineDigits', 1, area),
    sizes: Object.freeze([4, 6, 7]),
    input: 'ruleDb.lineMax', summary: 'ruleDb.lineRange',
  },
  wallEndpoints: {
    initial: 0, min: 0, max: (area: number) => area,
    sizes: Object.freeze([6, 8, 10]),
    input: 'ruleDb.endCount', summary: 'ruleDb.endQuota',
  },
} as const;

export interface CurveFigure {
  h: number;
  w: number;
  edges: number[];
}

export type BoardCount = keyof typeof boardCounts;
export type RuleParameters = Partial<Record<BoardCount, number>> & {
  list?: string[];
  sheets?: import('./clueSheets.js').ClueSheet[];
  shapeBank?: string[];
  curves?: CurveFigure[];
  separateString?: boolean;
  unlimitedFloors?: boolean;
  shape?: 'sashigane' | 'l-route';
};

/** A single tool can expose several related numeric settings. Their
 * order here also gives their positions in the exchange format. */
export function countKeys(key?: BoardCount): BoardCount[] {
  if (!key) return [];
  const spec = boardCounts[key];
  return 'related' in spec ? [key, ...spec.related] : [key];
}

export function validCount(key: BoardCount, value: unknown, area: number): value is number {
  const range = boardCounts[key];
  return typeof value === 'number' && Number.isInteger(value) &&
    value >= range.min && value <= range.max(area);
}

/** A missing star count was encoded as one before editable quotas.
 * Never substitute a default for a malformed or missing required clue. */
export function readCount(key: BoardCount, value: unknown, area: number) {
  if (key === 'clusterSize' && value === undefined) return boardCounts.clusterSize.initial;
  return validCount(key, value, area) ? value : undefined;
}

export function validParameters(key: BoardCount, params: RuleParameters | undefined, area: number) {
  if (params === undefined) return readCount(key, undefined, area) !== undefined;
  const keys = countKeys(key);
  return !!params && typeof params === 'object' && !Array.isArray(params) &&
    Object.keys(params).length === keys.length &&
    keys.every(k => Object.hasOwn(params, k) && validCount(k, params[k], area));
}

export function countFits(key: BoardCount | undefined, parameters: RuleParameters | undefined,
  { rows, cols }: { rows: number; cols: number }) {
  return countKeys(key).every(k => readCount(k, parameters?.[k], rows * cols) !== undefined);
}

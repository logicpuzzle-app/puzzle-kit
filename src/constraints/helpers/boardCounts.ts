/** Integer clues that apply to the whole board. The exchange key also
 * determines the allowed range, initial value and how to label the input. */
export const boardCounts = {
  clusterSize: {
    initial: 1, min: 1, max: () => 144,
    input: 'ruleDb.starSize', summary: 'ruleDb.starQuota',
  },
  lineDigits: {
    initial: 3, min: 1, max: (area: number) => Math.min(5, Math.floor(Math.sqrt(area))),
    sizes: Object.freeze([4, 6, 7]),
    input: 'ruleDb.lineMax', summary: 'ruleDb.lineRange',
  },
  wallEndpoints: {
    initial: 0, min: 0, max: (area: number) => area,
    sizes: Object.freeze([6, 8, 10]),
    input: 'ruleDb.endCount', summary: 'ruleDb.endQuota',
  },
} as const;

export type BoardCount = keyof typeof boardCounts;
export type RuleParameters = Partial<Record<BoardCount, number>>;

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
  return !!params && typeof params === 'object' && !Array.isArray(params) &&
    Object.keys(params).length === 1 && Object.hasOwn(params, key) && validCount(key, params[key], area);
}

export function countFits(key: BoardCount | undefined, parameters: RuleParameters | undefined,
  { rows, cols }: { rows: number; cols: number }) {
  return !key || readCount(key, parameters?.[key], rows * cols) !== undefined;
}

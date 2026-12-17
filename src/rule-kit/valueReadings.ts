import type { RulePredicate } from './sets.js';

// The annotation gives the meaning of each value, including its relationship
// to shading. A value layer alone does not imply either ink or a number pad.
export const valueReadings = {
  'two-independent-walls': {
    mode: 'shade,grey', clue: 'one-of-two-colors',
  },
} as const;
export type ValueReading = keyof typeof valueReadings;

export function isValueReading(key: unknown): key is ValueReading {
  return typeof key === 'string' && Object.hasOwn(valueReadings, key);
}

export function valuePlan(tools: string[], rules: RulePredicate[], key: ValueReading) {
  const { clue } = valueReadings[key];
  const predicates = rules.filter(r => r.type === 'readClue');
  const white = rules.filter(r => r.type === 'whiteClues');
  const boards = rules.filter(r => r.type === 'tapaBoard');
  const annotations = rules.filter(r => r.type === 'annotation');
  if (tools.length !== 1 || tools[0] !== 'ring-runs' || rules.length !== 4 ||
      boards.length !== 1 || boards[0].grid !== 'square' || Object.keys(boards[0]).length !== 2 ||
      white.length !== 1 || Object.keys(white[0]).length !== 1 ||
      predicates.length !== 1 || predicates[0].operator !== clue || Object.keys(predicates[0]).length !== 2 ||
      annotations.length !== 1 || annotations[0].operator !== key || Object.keys(annotations[0]).length !== 2) return;
  return { ring: 'runs' as const, clueOperator: clue, valueReading: key, region: false };
}

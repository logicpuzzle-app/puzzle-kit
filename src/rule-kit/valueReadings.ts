import { backgroundTool } from './background.js';
import type { RulePredicate } from './sets.js';

// The annotation gives the meaning of each value, including its relationship
// to shading. A value layer alone does not imply either ink or a number pad.
export const valueReadings = {
  'two-independent-walls': {
    mode: 'shade,grey', clue: 'one-of-two-colors', ring: 'runs', marks: 'surfaces',
    tools: ['ring-runs'], background: undefined, predicates: [],
  },
  'disjoint-walls': {
    mode: 'shade,grey', clue: 'paired-walls', ring: 'paired-walls', marks: 'surfaces',
    tools: ['ring-runs', backgroundTool, 'tapa:region'], background: 'wall-color', predicates: ['noSquare'],
  },
  'latin-on-wall': {
    mode: 'shade,num:1-5', clue: 'line-digits', ring: 'line-digits', marks: 'numbers',
    tools: ['ring-runs', 'tapa:label', 'param:digits'],
    background: undefined, predicates: ['connected', 'noSquare'], count: 'lineDigits',
  },
  'weighted-values': {
    mode: 'shade,num:1-8', clue: 'weighted-shades', ring: 'weighted-shades', marks: 'numbers',
    tools: ['ring-runs'], background: undefined, predicates: ['connected', 'noSquare'],
  },
  'black-or-white': {
    mode: 'shade,grey', clue: 'circle-counts', ring: 'circle-counts', marks: 'symbols',
    tools: ['ring-runs', backgroundTool], background: 'clue-color', predicates: ['connected', 'noSquare'],
  },
} as const;
export type ValueReading = keyof typeof valueReadings;

export function isValueReading(key: unknown): key is ValueReading {
  return typeof key === 'string' && Object.hasOwn(valueReadings, key);
}

export function valuePlan(tools: string[], rules: RulePredicate[], key: ValueReading) {
  const { clue, ring, background, tools: required, predicates: conditions } = valueReadings[key];
  const extras = rules.filter(r => conditions.some(type => r.type === type));
  if (new Set(extras.map(r => r.type)).size !== extras.length ||
      extras.some(r => r.color !== 'black' || Object.keys(r).length !== 2)) return;
  const predicates = rules.filter(r => r.type === 'readClue');
  const white = rules.filter(r => r.type === 'whiteClues');
  const boards = rules.filter(r => r.type === 'tapaBoard');
  const annotations = rules.filter(r => r.type === 'annotation');
  if (tools.length !== required.length || !required.every(t => tools.includes(t)) ||
      rules.length !== 4 + extras.length ||
      boards.length !== 1 || boards[0].grid !== 'square' || Object.keys(boards[0]).length !== 2 ||
      white.length !== 1 || Object.keys(white[0]).length !== 1 ||
      predicates.length !== 1 || predicates[0].operator !== clue || Object.keys(predicates[0]).length !== 2 ||
      annotations.length !== 1 || annotations[0].operator !== key || Object.keys(annotations[0]).length !== 2) return;
  const info = valueReadings[key];
  return { ring, clueOperator: clue, valueReading: key, region: false, background,
    ...('count' in info && { count: info.count }) };
}

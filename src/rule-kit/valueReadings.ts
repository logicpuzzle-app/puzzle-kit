import { whiteSymbols, usesWhiteDigits } from '../constraints/helpers/whiteDigits.js';
import type { RuleParameters } from '../constraints/helpers/boardCounts.js';
import { alphabet, letterSet, lineAlphabet, type LetterSide } from '../constraints/helpers/cellLetters.js';
import { glyphTool } from '../constraints/helpers/cellHints.js';
import { backgroundTool } from './background.js';
import type { RulePredicate } from './sets.js';

const words = {
  mode: 'shade,letter:' + alphabet, clue: 'ringRuns', ring: 'runs', marks: 'numbers',
  background: undefined, predicates: ['connected', 'noSquare'], list: 'words', letters: 'black',
  tools: ['ring-runs', 'tapa:label'],
} as const;

const circles = {
  mode: 'shade,num:1-5', clue: 'panel', ring: 'circle-lengths', marks: 'numbers',
  background: undefined, predicates: ['connected', 'noSquare'],
  tools: ['tapa:circle', 'tapa:panel', 'param:digits'],
} as const;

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
  'orthogonal-stars': {
    mode: 'shade,letter:S', clue: 'ringRuns', ring: 'runs', marks: 'symbols',
    tools: ['ring-runs', 'param:stars'],
    background: undefined, predicates: ['connected', 'noSquare'], count: 'lineStars',
  },
  'weighted-markers': {
    mode: 'shade,letter:H', clue: 'weighted-holes', ring: 'weighted-holes', marks: 'symbols',
    tools: ['ring-runs', 'tapa:label', 'param:holes'],
    background: undefined, predicates: ['connected', 'noSquare'], count: 'lineHoles',
  },
  'latin-letters': {
    mode: 'shade,letter:' + lineAlphabet, clue: 'text', ring: 'latin-letters', marks: 'numbers',
    tools: ['tapa:ctext', 'tapa:label', 'param:letters'], background: undefined,
    predicates: ['connected', 'noSquare'], count: 'lineLetters', letters: 'black',
  },
  'crosswords': words,
  'spell-paths': { ...words, tools: [...words.tools, glyphTool], symbolReading: 'spell-paths' },
  'white-letters': { ...words, letters: 'white', tools: [...words.tools, backgroundTool], background: 'fixed-white' },
  'domino-labels': {
    mode: 'shade,num:1-3', clue: 'domino-values', ring: 'domino-values', marks: 'numbers',
    tools: ['ring-runs', 'tapa:label', 'param:dominoes'],
    background: undefined, predicates: ['connected', 'noSquare'], list: 'dominoes',
  },
  poles: {
    mode: 'shade,letter:+-', clue: 'region', ring: 'printed-runs', marks: 'numbers',
    placement: 'dominoes-poles', pairSymbols: '+−', letters: 'white', outsideSymbol: 'pole-counts',
    tools: ['tapa:region', 'tapa:out'], background: undefined, predicates: ['connected', 'noSquare'],
  },
  'latin-in-white': { ...circles, count: 'whiteDigits' },
  'white-run-sums': {
    ...circles, count: 'distinctDigits', tools: [...circles.tools, 'tapa:out'], outsideSymbol: 'white-run-sums',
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

export function letterSide(reading?: ValueReading) {
  const entry = reading && valueReadings[reading];
  return entry && 'letters' in entry ? entry.letters : undefined;
}

export function pairSymbols(reading?: ValueReading) {
  const entry = reading && valueReadings[reading];
  return entry && 'pairSymbols' in entry ? entry.pairSymbols : undefined;
}

export type CellAlphabet = { symbols: string; side: LetterSide; onClue: boolean; active?: ReadonlySet<number> };

/** The value layer stores one-based symbol numbers, including when the
 * board displays ordinary digits. Zero means the opposite cell color. */
export function cellAlphabet(reading: ValueReading | undefined, settings: RuleParameters & { outlines?: number[][] }): CellAlphabet | undefined {
  const entry = reading && valueReadings[reading];
  if (entry && 'count' in entry && usesWhiteDigits(entry.count))
    return { symbols: whiteSymbols(settings[entry.count] ?? 0), side: 'white', onClue: true };
  const side = letterSide(reading);
  const paired = pairSymbols(reading);
  if (paired && side) return { symbols: paired, side, onClue: false, active: new Set(settings.outlines?.flat()) };
  if (side) return { symbols: letterSet(settings.lineLetters), side, onClue: false };
}

export function isValueReading(key: unknown): key is ValueReading {
  return typeof key === 'string' && Object.hasOwn(valueReadings, key);
}

export function valuePlan(tools: string[], rules: RulePredicate[], key: ValueReading) {
  const { clue, ring, background, tools: required, predicates: conditions } = valueReadings[key];
  const extras = rules.filter(r => conditions.some(type => r.type === type));
  if (new Set(extras.map(r => r.type)).size !== extras.length ||
      extras.some(r => r.color !== 'black' || Object.keys(r).length !== 2)) return;
  const simple = clue === 'ringRuns';
  // A written ring or a separate clue panel already defines which
  // cells stay white. Neither adds a numeric ring predicate.
  const written = clue === 'text';
  const info = valueReadings[key];
  const pair = 'placement' in info;
  const annotationOnly = written || clue === 'panel' || pair;
  if (pair) {
    const layouts = rules.filter(r => r.type === 'placement');
    if (layouts.length !== 1 || layouts[0].operator !== info.placement || Object.keys(layouts[0]).length !== 2) return;
  }
  const predicates = rules.filter(r => simple ? r.type === 'ringRuns' && Object.keys(r).length === 1 :
    r.type === 'readClue' && r.operator === clue && Object.keys(r).length === 2);
  const white = rules.filter(r => r.type === 'whiteClues');
  const boards = rules.filter(r => r.type === 'tapaBoard');
  const annotations = rules.filter(r => r.type === 'annotation');
  if (tools.length !== required.length || !required.every(t => tools.includes(t)) ||
      rules.length !== (annotationOnly ? 2 : 4) + extras.length + Number(pair) ||
      boards.length !== 1 || boards[0].grid !== 'square' || boards[0].style !== (written ? 'latin' : undefined) ||
      Object.keys(boards[0]).length !== (written ? 3 : 2) ||
      white.length !== Number(!annotationOnly) || white.some(r => Object.keys(r).length !== 1) ||
      predicates.length !== Number(!annotationOnly) ||
      annotations.length !== 1 || annotations[0].operator !== key || Object.keys(annotations[0]).length !== 2) return;
  return { ring, clueOperator: simple || annotationOnly ? undefined : clue, valueReading: key, region: false, background,
    ...(pair && { outlines: true }),
    ...('symbolReading' in info && { symbolReading: info.symbolReading }),
    ...('outsideSymbol' in info && { outsideSymbol: info.outsideSymbol }),
    ...('count' in info && { count: info.count }), ...('list' in info && { list: info.list }) };
}

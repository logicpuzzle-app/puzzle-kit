import { expect, it } from 'vitest';
import { ja } from '../i18n/locales/ja';
import { en } from '../i18n/locales/en';
import { clueLabel, clueMeaning } from '../rule-kit/answerControls';
import { boardPlan } from '../rule-kit/boardPlan';
import type { Constraint } from '../rule-kit/sets';

const base: Constraint[] = [
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'tool', tool: 'ring-runs' },
  { type: 'output', layer: 'shade' },
  { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'action', action: 'shade' },
];

it('binds a numeric tool to its actual reading even with reordered rules and no title', () => {
  for (const operator of [
    'offset-one', 'inside-count-sides', 'white-runs',
    'remove-digit', 'wildcard', 'half-turn', 'hidden-runs',
    'window-clues', 'missing-digit', 'opposite-pairs', 'two-run-difference', 'all-false',
    'halve-or-split', 'opposite-color-runs', 'loop-contacts', 'wall-clues', 'english-length',
    'count-self', 'identical-gaps', 'brick-lengths', 'one-or-many', 'diagonal-count',
  ]) {
    const constraints: Constraint[] = [...base, { type: 'rule', rule: { type: 'readClue', operator } }];
    if (operator === 'loop-contacts') {
      constraints.push({ type: 'rule', rule: { type: 'annotation', operator: 'single-cycle' } },
        { type: 'output', layer: 'line' }, { type: 'action', action: 'cellLine' });
    }
    const plan = boardPlan(constraints.reverse());
    const key = 'ruleDb.reading.' + operator;
    expect(clueLabel('ring-runs', plan), operator).toBe(key);
    expect(clueMeaning('ring-runs', plan)).toEqual({ type: 'readClue', operator, label: key });
    expect(Object.hasOwn(ja, key) && Object.hasOwn(en, key)).toBe(true);
    expect(clueMeaning('tapa:grey', plan)).toBeUndefined();
  }
});

it('keeps future operators generic and distinguishes an ordinary run without a custom reading', () => {
  for (const operator of ['new-reading', 'constructor', 'toString', '__proto__']) {
    const plan = boardPlan([...base, { type: 'rule', rule: { type: 'readClue', operator } }]);
    expect(clueLabel('ring-runs', plan)).toBe('ruleDb.clueEntries');
    expect(clueMeaning('ring-runs', plan)?.operator).toBe(operator);
  }
  const standard = boardPlan([...base, { type: 'rule', rule: { type: 'ringRuns' } }]);
  expect(clueLabel('ring-runs', standard)).toBe('ruleDb.tool.ring-runs');
  expect(clueMeaning('ring-runs', standard)).toBeUndefined();
});

it('preserves region names on editable partitions while identifying a printed square', () => {
  const rooms: Constraint[] = [...base, { type: 'tool', tool: 'tapa:region' }, { type: 'rule', rule: { type: 'ringRuns' } }];
  const placement = (operator: string): Constraint => ({ type: 'rule', rule: { type: 'placement', operator } });
  const normal = boardPlan([...rooms, placement('matching-regions')]);
  const printed = boardPlan([...rooms, placement('inner-and-outer'), { type: 'tool', tool: 'tapa:grey' }]);
  expect(normal?.region).toBe(true);
  expect(clueLabel('tapa:region', normal)).toBe('ruleDb.tool.region');
  expect(clueLabel('tapa:region', printed)).toBe('ruleDb.grayNumber');
  expect(clueMeaning('tapa:region', printed)?.operator).toBe('inner-and-outer');
  expect(clueLabel('tapa:grey', printed)).toBe('ruleDb.background');
});

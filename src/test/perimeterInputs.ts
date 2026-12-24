import type { Constraint } from '../rule-kit/sets';

export const perimeterSet = (operator: string): Constraint[] => [
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'ring-runs' }, { type: 'tool', tool: 'tapa:out' },
  { type: 'rule', rule: { type: 'whiteClues' } }, { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'rule', rule: { type: 'placement', operator } },
];

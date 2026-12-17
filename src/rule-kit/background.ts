import type { Background } from '../constraints/helpers/cellBackground.js';
import type { RulePredicate } from './sets.js';

export const backgroundTool = 'tapa:grey';

const whiteSites = new Set(['row-hint-total', 'maximize-wall']);
export function usesBackground(rule: RulePredicate) {
  return rule.type === 'equalColors' ||
    (rule.type === 'readClue' && rule.operator === 'candidate-digits') ||
    (rule.type === 'placement' && typeof rule.operator === 'string' && whiteSites.has(rule.operator));
}

// A gray cell may mark a fixed white site or change how its numbers are
// interpreted. Without a number the latter does not constrain the answer.
export function backgroundMode(rule: RulePredicate): Background | undefined {
  if (!usesBackground(rule) || Object.keys(rule).length !== 2) return;
  if (rule.type === 'equalColors' && rule.except !== 'clues') return;
  return rule.type === 'readClue' ? 'candidate-count' : 'fixed-white';
}

// The external format groups sites in any order. They form one mask,
// independent of the numbers at the same row-major sample slots.
export function readBackground(items: unknown[], area: number) {
  const mask = Array<boolean>(area).fill(false);
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') throw Error('Invalid background');
    const { k, v, c } = raw as Record<string, unknown>;
    if (Object.keys(raw).length !== 3 || k !== 'grey' || v !== 0 || !Array.isArray(c) || !c.length)
      throw Error('Invalid background group');
    for (const slot of c) {
      if (!Number.isInteger(slot) || mask[slot] !== false) throw Error('Invalid or repeated background site');
      mask[slot] = true;
    }
  }
  return mask;
}

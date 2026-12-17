import { hasWallCaption, parseRuns, validStoredRing, wallHintParts } from '../constraints/helpers/runValues.js';
import type { Background } from '../constraints/helpers/cellBackground.js';
import type { RulePredicate } from './sets.js';

export const backgroundTool = 'tapa:grey';

const whiteSites = new Set(['row-hint-total', 'maximize-wall', 'inner-and-outer']);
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
  if (rule.operator === 'inner-and-outer') return 'enclosed';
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

// Some collections store a number on a colored square as the text of a
// single-cell region. It has no boundary tool and is still a cell clue.
export function readPrintedClues(items: unknown[], cells: (string | null)[]) {
  const valid = items.map(raw => {
    if (!raw || typeof raw !== 'object') throw Error('Invalid background item');
    return raw as Record<string, unknown>;
  });
  const mask = readBackground(valid.filter(item => item.k !== 'region'), cells.length);
  for (const raw of valid) {
    const { k, v, c, t } = raw;
    if (k !== 'region') continue;
    if (Object.keys(raw).length !== 4 || !Array.isArray(c) || c.length !== 1 ||
        !Number.isInteger(c[0]) || !mask[c[0]] || cells[c[0]] !== null || v !== 0 ||
        typeof t !== 'string' || !/^[0-8](?:·[1-8]){0,3}$/.test(t)) throw Error('Invalid printed number');
    const numbers = parseRuns(t.split('·'), 'ring-runs', 8);
    if (!numbers) throw Error('Invalid printed runs');
    cells[c[0]] = 'seq:' + numbers.join(',');
  }
  return mask;
}

export function printedClues(mask: boolean[], clues: [number, number[]][]) {
  const items: { k: string; c: number[]; v: number; t?: string }[] = [];
  const plain: typeof clues = [];
  for (const [i, marked] of mask.entries()) {
    if (marked) items.push({ k: 'grey', c: [i], v: 0 });
  }
  for (const [slot, numbers] of clues) {
    // Wildcards use the normal numeric clue encoding, even on gray.
    if (mask[slot] && numbers.every(n => n >= 0))
      items.push({ k: 'region', c: [slot], v: 0, t: numbers.join('·') });
    else plain.push([slot, numbers]);
  }
  return { clues: plain, items };
}

// The wire format stores a second set of lengths in a single-site
// caption. The board has one editable number per cell, with no room edges.
export function readWallHints(items: unknown[], cells: (string | null)[]) {
  const valid = items.map(raw => {
    if (!raw || typeof raw !== 'object') throw Error('Invalid wall clue');
    return raw as Record<string, unknown>;
  });
  const mask = readBackground(valid.filter(item => item.k !== 'region'), cells.length);
  for (const { k, c, v, t, ...extra } of valid) {
    if (k !== 'region') continue;
    if (Object.keys(extra).length || !Array.isArray(c) || c.length !== 1 ||
        !Number.isInteger(c[0]) || mask[c[0]] !== false || v !== 0 ||
        typeof t !== 'string' || !/^[①-⑤]{1,3}$/u.test(t)) throw Error('Invalid wall caption');
    const mark = cells[c[0]];
    if (!mark || hasWallCaption(mark)) throw Error('Missing or repeated wall clue');
    const text = [mark.slice('text:'.length), ...t].join(',');
    if (!validStoredRing(text, 'paired-walls')) throw Error('Incompatible wall lengths');
    cells[c[0]] = 'text:' + text;
  }
  if (mask.some((on, slot) => on && !cells[slot])) throw Error('Missing wall clue');
  return mask;
}

export function wallHints(cells: (string | number | null)[], background: boolean[]) {
  const items: { k: string; c: number[]; v: number; t?: string }[] = [];
  const clues: [number, number[]][] = [];
  for (const [slot, mark] of cells.entries()) {
    if (mark === null) continue;
    if (typeof mark !== 'string' || !mark.startsWith('text:')) throw Error('Invalid wall clue');
    const { center, caption } = wallHintParts(mark.slice('text:'.length));
    clues.push([slot, center.map(Number)]);
    if (caption.length) items.push({ k: 'region', c: [slot], v: 0, t: caption.join('') });
    else if (background[slot]) items.push({ k: 'grey', c: [slot], v: 0 });
  }
  return { clues, items };
}

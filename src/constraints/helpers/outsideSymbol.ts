import { fitsReading, fitsStream } from '../../algorithms/clues.js';
import { alphabet } from './cellLetters.js';
import { readWhiteSums } from './whiteDigits.js';
import { readExpression } from './lineExpressions.js';
import { isHintGroup, orderedRuns, perimeterSides, poleSign, type OutsideSymbol, type PerimeterSide } from './perimeter.js';
import { parseRuns } from './runValues.js';

// Clue text is a canonical comma-separated list. The two markers have
// different meanings in the SDK and the checker.
export function streamTokens(text: string) {
  return text.split(',').map(v => v === '*' ? -2 : v === '?' ? -1 : Number(v));
}

export function readOutsideSymbol(kind: OutsideSymbol, raw: unknown, length: number, side?: PerimeterSide): string | null {
  if (typeof raw !== 'string') return null;
  if (kind === 'white-run-sums') return side === 'left' || side === 'top' ? readWhiteSums(raw, length) : null;
  if (kind === 'run-arithmetic') return readExpression(raw, length);
  const text = raw.normalize('NFKC').trim();
  if (kind === 'sum-runs') {
    if (side !== 'left' && side !== 'top' || !/^(?:[1-9]\d?|\?)(?:(?:\s*[,、]\s*|\s+)(?:[1-9]\d?|\?))*$/u.test(text)) return null;
    const value = text.split(/[,、\s]+/u).join(',');
    return fitsReading({ sumRuns: { length, values: streamTokens(value) } }) ? value : null;
  }
  if (kind === 'stream-runs') {
    if (side !== 'left' && side !== 'top') return null;
    const parts = text.split(/[,、]/u).flatMap(v => v.trim().split(/\s+/u));
    if (!parts.every(v => /^(?:[1-9]\d{0,3}|[?*])$/.test(v))) return null;
    const value = parts.join(',');
    return fitsStream(length, streamTokens(value)) ? value : null;
  }
  if (kind === 'first-letter') {
    const letter = text.toUpperCase();
    return /^[A-Z]$/.test(letter) && alphabet.indexOf(letter) < length ? letter : null;
  }
  if (kind === 'pole-counts') {
    if (!side || !perimeterSides.includes(side)) return null;
    const signed = text.replace('-', '−');
    if (!/^[+−](0|[1-9]\d*)$/.test(signed) || signed[0] !== poleSign(side)) return null;
    // Equal poles cannot touch even across two different pairs.
    return Number(signed.slice(1)) <= Math.ceil(length / 2) ? signed : null;
  }
  if (isHintGroup(kind)) {
    if (!side || !perimeterSides.includes(side) || !/^\d+(?:(?:\s*[,、]\s*|\s+)\d+)*$/u.test(text)) return null;
    const parts = text.split(/[,、\s]+/u);
    const runs = orderedRuns(kind, side) ? parseRuns(parts, 'outside-runs', length) : parseRuns(parts, 'ring-runs', 8);
    return runs?.join(',') ?? null;
  }
  if (kind === 'balanced-counts') return text === '▲' ? text : null;
  return ['<', '=', '>'].includes(text) ? text : null;
}

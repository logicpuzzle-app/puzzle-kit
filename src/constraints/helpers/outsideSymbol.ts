import { alphabet } from './cellLetters.js';
import { readWhiteSums } from './whiteDigits.js';
import { readExpression } from './lineExpressions.js';
import { isHintGroup, orderedRuns, perimeterSides, poleSign, type OutsideSymbol, type PerimeterSide } from './perimeter.js';
import { parseRuns } from './runValues.js';

export function readOutsideSymbol(kind: OutsideSymbol, raw: unknown, length: number, side?: PerimeterSide): string | null {
  if (typeof raw !== 'string') return null;
  if (kind === 'white-run-sums') return side === 'left' || side === 'top' ? readWhiteSums(raw, length) : null;
  if (kind === 'run-arithmetic') return readExpression(raw, length);
  const text = raw.normalize('NFKC').trim();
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

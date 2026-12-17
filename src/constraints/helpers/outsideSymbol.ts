import { readWhiteSums } from './whiteDigits.js';
import { readExpression } from './lineExpressions.js';
import { isHintGroup, orderedRuns, perimeterSides, type OutsideSymbol, type PerimeterSide } from './perimeter.js';
import { parseRuns } from './runValues.js';

export function readOutsideSymbol(kind: OutsideSymbol, raw: unknown, length: number, side?: PerimeterSide): string | null {
  if (typeof raw !== 'string') return null;
  if (kind === 'white-run-sums') return side === 'left' || side === 'top' ? readWhiteSums(raw, length) : null;
  if (kind === 'run-arithmetic') return readExpression(raw, length);
  const text = raw.normalize('NFKC').trim();
  if (isHintGroup(kind)) {
    if (!side || !perimeterSides.includes(side) || !/^\d+(?:(?:\s*[,、]\s*|\s+)\d+)*$/u.test(text)) return null;
    const parts = text.split(/[,、\s]+/u);
    const runs = orderedRuns(kind, side) ? parseRuns(parts, 'outside-runs', length) : parseRuns(parts, 'ring-runs', 8);
    return runs?.join(',') ?? null;
  }
  if (kind === 'balanced-counts') return text === '▲' ? text : null;
  return ['<', '=', '>'].includes(text) ? text : null;
}

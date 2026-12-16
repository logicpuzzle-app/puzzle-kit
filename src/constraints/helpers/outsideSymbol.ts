import { readExpression } from './lineExpressions.js';
import type { OutsideSymbol } from './perimeter.js';

export function readOutsideSymbol(kind: OutsideSymbol, raw: unknown, length: number): string | null {
  if (typeof raw !== 'string') return null;
  if (kind === 'run-arithmetic') return readExpression(raw, length);
  const text = raw.normalize('NFKC').trim();
  if (kind === 'balanced-counts') return text === '▲' ? text : null;
  return ['<', '=', '>'].includes(text) ? text : null;
}

import { isOutsideCount, outsideMinimum, type OutsideCount } from './perimeter.js';
import { isWritten, readWritten, type WrittenReading } from './writtenClues.js';

export type Run = number | '?';
export type RingFormat = 'runs' | 'optional-runs' | 'digits' | 'candidates' | WrittenReading;
export type RingValue = Run | '+';

/** A custom reading transforms each entry. It may represent a whole brick
 * length, a letter count or a symbol, so the ordinary run budget is invalid.
 * The provider accepts one to eight signed bytes with -1 and -2 reserved. */
export function readRingInput(raw: string, format: RingFormat = 'runs'): RingValue[] | [string] | null {
  if (isWritten(format)) {
    const text = readWritten(raw, format);
    return text ? [text] : null;
  }
  if (format === 'runs' || format === 'optional-runs') {
    const runs = readRuns(format === 'optional-runs' ? raw.replaceAll('·', ',') : raw, 'ring-runs', 8);
    return format === 'optional-runs' && runs?.includes('?') ? null : runs;
  }
  const parts = raw.normalize('NFKC').trim().split(/[,、\s]+/u);
  if (parts.length > 8) return null;
  if (format === 'candidates') return parts.every(p => /^[0-8]$/.test(p)) ? parts.map(Number) : null;
  const values: RingValue[] = [];
  for (const part of parts) {
    if (part === '?' || part === '+') values.push(part);
    else if (/^\d{1,3}$/.test(part) && Number(part) <= 127) values.push(Number(part));
    else return null;
  }
  return values;
}

export type OutsideKind = 'outside-runs' | 'outside-sum' | OutsideCount;

export function readRuns(raw: string, kind: OutsideKind | 'ring-runs', length: number): Run[] | null {
  const s = raw.normalize('NFKC').trim();
  if (!s) return null;
  const ring = kind === 'ring-runs';
  const parts = ring ? s.replace(/[,、\s]+/gu, '').split('') : s.split(/[,、\s]+/u);
  return parseRuns(parts, kind, length);
}

export function parseRuns(parts: string[], kind: OutsideKind | 'ring-runs', length: number): Run[] | null {
  const ring = kind === 'ring-runs';
  if (!parts.length || !parts.every(v => v === '?' || /^(0|[1-9]\d*)$/.test(v))) return null;
  const values = parts.map((v): Run => v === '?' ? v : Number(v));
  if (isOutsideCount(kind)) return values.length === 1 && values[0] !== '?' &&
    values[0] >= outsideMinimum(kind) && values[0] <= length ? values : null;
  if (kind === 'outside-sum') return values.length === 1 && values[0] !== '?' && values[0] > 0 && values[0] <= 45 ? values : null;
  if (!ring && values.includes('?')) return null;
  if (values.includes(0)) return values.length === 1 ? values : null;
  const spaces = values.length > 1 ? values.length - (ring ? 0 : 1) : 0;
  return values.reduce<number>((sum, n) => sum + (n === '?' ? 1 : n), spaces) <= length ? values : null;
}

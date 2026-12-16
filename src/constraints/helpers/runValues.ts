export type Run = number | '?';
export type OutsideKind = 'outside-runs' | 'outside-sum' | 'outside-number-zero';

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
  if (kind === 'outside-number-zero') return values.length === 1 && values[0] !== '?' && values[0] <= length ? values : null;
  if (kind === 'outside-sum') return values.length === 1 && values[0] !== '?' && values[0] > 0 && values[0] <= 45 ? values : null;
  if (!ring && values.includes('?')) return null;
  if (values.includes(0)) return values.length === 1 ? values : null;
  const spaces = values.length > 1 ? values.length - (ring ? 0 : 1) : 0;
  return values.reduce<number>((sum, n) => sum + (n === '?' ? 1 : n), spaces) <= length ? values : null;
}

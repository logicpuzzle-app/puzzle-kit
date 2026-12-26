import { algorithm } from '../../algorithms/runtime.js';
import { isPolygon, polygonRuns, type PolygonFormat } from './polygonBoards.js';
import { readQuadrantText } from './quadrantHints.js';
import { readSegmentGroup } from './segmentClues.js';
import { isOutsideCount, outsideMinimum, type OutsideCount } from './perimeter.js';
import { wallDigitMax } from './wallColors.js';
import { isWritten, readWritten, type WrittenReading } from './writtenClues.js';

export type Run = number | '?';
export type RingFormat = PolygonFormat | 'hex-runs' | 'sheet-runs' | 'assigned-runs' | 'listed-runs' | 'concentric-runs' | 'runs' | 'printed-runs' | 'circle-lengths' | 'weighted-holes' | 'line-digits' | 'domino-values' | 'weighted-shades' | 'paired-walls' | 'circle-counts' | 'perimeter-only' | 'node-only' | 'boundary-runs' | 'missing-segments' | 'quadrant-hints' | 'one-more-hint' | 'inner-board-runs' | 'optional-runs' | 'digits' | 'candidates' | DirectionFormat | WrittenReading;
export type RingValue = Run | '+';

export const hasCellClues = (format?: RingFormat) => !!format && format !== 'sheet-runs' && format !== 'assigned-runs' && format !== 'listed-runs' && format !== 'perimeter-only' && format !== 'node-only' && format !== 'boundary-runs' && format !== 'one-more-hint';

const arrows = '↑→↓←';

// Both formats are editable numbers. Only the provider decides whether an
// arrow counts the whole ray or selects a side of the surrounding ring.
export const directionFormats = {
  'visible-wall': {
    arrowFirst: true, tool: 'tapa:label', rule: 'readClue', style: undefined,
    keys: arrows, example: '↓1 →2', sizes: Object.freeze([5, 6, 7]),
  },
  'directional-runs': {
    arrowFirst: false, tool: 'tapa:ctext', rule: 'placement', style: 'radar',
    keys: arrows, example: '2← 1', sizes: Object.freeze([6, 8, 10]),
  },
} as const;
export type DirectionFormat = keyof typeof directionFormats;

export const isDirectionFormat = (value: unknown): value is DirectionFormat =>
  typeof value === 'string' && Object.hasOwn(directionFormats, value);

export const isTextRing = (format: RingFormat) => format === 'quadrant-hints' || format === 'concentric-runs' || format === 'circle-lengths' || isWritten(format) || isDirectionFormat(format) || format === 'paired-walls';

// Normalize only the ordinary digits. NFKC would turn e.g. ① into 1
// and change which wall the author asked the solver to count.
export const wallCaptionKeys = '①②③④⑤';
export const hasWallCaption = (text: string) => /[①-⑤]/u.test(text);

export function wallHintParts(text: string) {
  const parts = text.split(',');
  const center = parts.filter(p => !hasWallCaption(p));
  const caption = parts.slice(center.length);
  return { center, caption };
}

function readWallHint(raw: string) {
  const text = raw.trim().replace(/[０-９，]/gu, c => c.normalize('NFKC'));
  if (!/^[0-8](?:\s*[,、]?\s*[1-8①-⑤]){0,3}$/u.test(text)) return null;
  const tokens = [...text.replace(/[\s,、]/gu, '')];
  const caption = tokens.findIndex(hasWallCaption);
  if (caption >= 0 && !tokens.slice(caption).every(hasWallCaption)) return null;
  const lengths = tokens.map(t => hasWallCaption(t) ? String(1 + wallCaptionKeys.indexOf(t)) : t);
  return parseRuns(lengths, 'ring-runs', 8) ? tokens.join(',') : null;
}

function readDirections(raw: string, format: DirectionFormat): string | null {
  const text = raw.normalize('NFKC').trim();
  if (/^[0-8]$/.test(text)) return text;
  // A whole-ray count uses one distinct direction for every number.
  if (directionFormats[format].arrowFirst) {
    if (!/^[↑→↓←][1-8](?:\s*(?:[,、]\s*)?[↑→↓←][1-8]){1,3}$/u.test(text)) return null;
    const pairs = text.match(/[↑→↓←][1-8]/gu)!;
    if (new Set(pairs.map(p => p[0])).size !== pairs.length ||
        !parseRuns(pairs.map(p => p[1]), 'ring-runs', 8)) return null;
    return pairs.join(' ');
  }
  // A side may have a single marked run, or a mixture of marked and
  // unmarked runs. A pair of different runs can touch the same side.
  if (!/^[1-8][↑→↓←]?(?:\s*(?:[,、]\s*)?[1-8][↑→↓←]?){0,3}$/u.test(text)) return null;
  const tokens = text.match(/[1-8][↑→↓←]?/gu)!;
  return parseRuns(tokens.map(t => t[0]), 'ring-runs', 8) ? tokens.join(' ') : null;
}

/** A custom reading transforms each entry. It may represent a whole brick
 * length, a letter count or a symbol, so the ordinary run budget is invalid.
 * The provider accepts one to eight signed bytes with -1 and -2 reserved. */
export function readRingInput(raw: string, format: RingFormat = 'runs'): RingValue[] | [string] | null {
  if (!hasCellClues(format)) return null;
  if (isPolygon(format)) return polygonRuns(format, raw);
  if (format === 'missing-segments') return readSegmentGroup(raw);
  if (format === 'quadrant-hints') return readQuadrantText(raw);
  if (format === 'concentric-runs') {
    const pair = concentricClue(raw);
    return pair && [pair.text];
  }
  if (format === 'circle-lengths') {
    const text = raw.normalize('NFKC').trim();
    if (text === '○') return [text];
    if (!/^[1-5](?:(?:\s*[,、]\s*|\s+)[1-5]){0,3}$/u.test(text)) return null;
    const parts = text.split(/[,、\s]+/u);
    return parseRuns(parts, 'ring-runs', 8) ? [parts.join(',')] : null;
  }
  if (format === 'line-digits' || format === 'weighted-holes' || format === 'domino-values') {
    // A sum is one integer, including multi-digit totals. Use the largest
    // possible contribution here so authors can enter clues before they
    // adjust the settings. The solver checks the chosen weight or range.
    const unit = format === 'weighted-holes' ? 32 : wallDigitMax(format);
    const parts = raw.normalize('NFKC').trim().split(/[,、\s]+/u);
    if (parts.length === 1 && parts[0] === '0') return [0];
    if (parts.length > 4 || !parts.every(p => /^[1-9][0-9]{0,2}$/.test(p) && Number(p) <= 127)) return null;
    const sums = parts.map(Number);
    const gaps = sums.length > 1 ? sums.length : 0;
    return sums.reduce((total, sum) => total + Math.ceil(sum / unit), gaps) <= 8 ? sums : null;
  }
  if (format === 'weighted-shades') {
    // Each group of d copies uses d slots. Unequal groups can touch.
    // After alternating the most common digit with every other group,
    // each remaining pair of equal neighbors needs one empty slot.
    const parts = raw.normalize('NFKC').trim().split(/[,、\s]+/u);
    if (parts.length === 1 && parts[0] === '0') return [0];
    if (parts.length > 8 || !parts.every(d => /^[1-8]$/.test(d))) return null;
    const digits = parts.map(Number);
    const largest = Math.max(...digits.map(d => digits.filter(n => n === d).length));
    const spaces = digits.length === 1 ? 0 : Math.max(0, 2 * largest - digits.length);
    return digits.reduce((sum, n) => sum + n, spaces) <= 8 ? digits : null;
  }
  if (format === 'paired-walls') {
    const text = readWallHint(raw);
    return text ? [text] : null;
  }
  if (isDirectionFormat(format)) {
    const text = readDirections(raw, format);
    return text ? [text] : null;
  }
  if (isWritten(format)) {
    const text = readWritten(raw, format);
    return text ? [text] : null;
  }
  if (format === 'hex-runs' || format === 'runs' || format === 'inner-board-runs' || format === 'printed-runs' || format === 'optional-runs') {
    // Compatibility normalization would split e.g. ⑫ into two printed groups.
    if ((format === 'hex-runs' || format === 'inner-board-runs') && /[^0-9０-９,，、·\s]/u.test(raw)) return null;
    const runs = readRuns(format !== 'runs' ? raw.replaceAll('·', ',') : raw, 'ring-runs', format === 'hex-runs' ? 6 : 8);
    return format !== 'runs' && runs?.includes('?') ? null : runs;
  }
  const parts = raw.normalize('NFKC').trim().split(/[,、\s]+/u);
  if (parts.length > 8) return null;
  if (format === 'circle-counts') {
    if (!parts.every(n => /^[0-4]$/.test(n)) || parts.length > 4) return null;
    // A run with n counted circles needs at least 2n-1 positions plus
    // a gap. A zero still occupies one position plus a gap. Mixing the
    // two parities needs two more positions around the closed ring.
    const counts = parts.map(Number);
    const mixed = counts.includes(0) && counts.some(Boolean);
    const pairs = counts.reduce((sum, n) => sum + (n || 1), Number(mixed));
    return pairs <= 4 ? counts : null;
  }
  if (format === 'candidates') return parts.every(p => /^[0-8]$/.test(p)) ? parts.map(Number) : null;
  const values: RingValue[] = [];
  for (const part of parts) {
    if (part === '?' || part === '+') values.push(part);
    else if (/^\d{1,3}$/.test(part) && Number(part) <= 127) values.push(Number(part));
    else return null;
  }
  return values;
}

// Input controls may normalize a typed expression. Stored text has to
// be canonical so that exports and subsequent edits agree with the display.
export function validStoredRing(value: string, format: RingFormat) {
  const values = readRingInput(value, format);
  if (isPolygon(format)) return values?.join(',') === value;
  return !!values && (!isTextRing(format) || values[0] === value);
}

// Each half is a separate list. An empty half imposes no constraint.
// For the outer ring, "12" is a single length and "1,2" is two lengths.
export function concentricClue(raw: string) {
  const parts = raw.normalize('NFKC').split('/');
  if (parts.length !== 2) return null;
  const read = (text: string, limit: number) => {
    const list = text.trim();
    return list ? parseRuns(list.split(/\s*[,、·]\s*|\s+/u), 'ring-runs', limit) : [];
  };
  const inner = read(parts[0], 8), outer = read(parts[1], 16);
  if (!inner || !outer || !inner.length && !outer.length) return null;
  return { inner, outer, text: inner.join(',') + '/' + outer.join(',') };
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
  if (kind === 'question-count' && values.length === 1 && values[0] === '?') return values;
  if (isOutsideCount(kind)) return values.length === 1 && values[0] !== '?' &&
    values[0] >= outsideMinimum(kind) && values[0] <= length ? values : null;
  if (kind === 'outside-sum') return values.length === 1 && values[0] !== '?' && values[0] > 0 && values[0] <= 45 ? values : null;
  if (!Number.isSafeInteger(length) || length < 0 ||
      values.some(v => v !== '?' && !Number.isSafeInteger(v))) return null;
  const runs = { length, ring, values: values.map(v => v === '?' ? null : v) };
  return algorithm<boolean>({ runs }) ? values : null;
}

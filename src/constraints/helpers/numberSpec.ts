import { gateClue } from './gateMarks.js';
import { stopClue } from './floorMarks.js';
import { mirrorClue } from './reflectClues.js';
import { compassCounts } from './compassClues.js';
import { upperBound, type Measure } from '../../algorithms/bounds.js';
import { algorithm } from '../../algorithms/runtime.js';

// A set declares the vocabulary. Re-evaluate a board-sized upper bound
// after resize instead of capturing the dimensions of its first example.
export interface NumberSpec {
  compass?: true;
  /** Each digit or question mark describes a different run length. */
  lengths?: true;
  clueFrame?: 'circle' | 'black' | 'corner' | 'bend' | 'dual' | 'reflect' | 'floor' | 'gate';
  /** A separately editable mark below a number or a question mark. */
  overlay?: 'gray' | 'circle';
  /** Small hints leave the center available for a player digit. */
  sharedClue?: 'question' | 'room' | 'product';
  /** Problem marks that forbid a player number on the same cell. */
  blockedBy?: 'cross' | 'wall';
  /** The printed marks determine which cells accept answers. */
  sites?: import('./digitSites.js').DigitSites;
  /** Protocol value reserved for an intentionally blank answer cell. */
  blank?: 0 | 23;
  /** A room clue may carry either answer mark, including a white dot. */
  shadeable?: true;
  /** Independently editable, positive upper-right visibility clue. */
  sight?: true;
  pairSymbols?: string;
  letters?: import('./cellLetters.js').LetterSide;
  min: number;
  max?: number;
  limit?: 'activeCells' | 'pathDistance' | 'visibleCells' | 'cornerSpan' | 'distance' | 'halfSide' | 'roomSize' | 'activeRoomSize' | 'districtRank' | 'sectionLength' | 'longSide' | 'lineDigits' | 'lineLetters' |
    import('./whiteDigits.js').WhiteCount;
  marks: readonly string[];
}
export interface NumberDomain extends NumberSpec { max: number }

/** k districts of distinct positive areas require at least 1 + … + k cells. */
export function districtRankLimit(area: number) {
  return algorithm<number>({ districtRank: area }) ?? 0;
}

export function sharesDigit(spec: NumberSpec | undefined, text: string) {
  return spec?.sharedClue === 'room' || spec?.sharedClue === 'product' ||
    spec?.sharedClue === 'question' && text === '?';
}

/** A bare answer range defaults to the longer side. An unrestricted
 * problem clue can represent any number up to the area of the board. */
export function digitMeasure(spec: NumberSpec, fallback: 'area' | 'longSide' = 'area'): Measure {
  switch (spec.limit) {
    case 'halfSide':
    case 'pathDistance':
    case 'distance':
    case 'cornerSpan':
    case 'visibleCells':
    case 'longSide':
      return spec.limit;
    default:
      return spec.max === undefined ? fallback : { fixed: spec.max };
  }
}

export function gridDigitMax(spec: NumberSpec, rows: number, cols: number) {
  return upperBound(digitMeasure(spec), rows, cols);
}

export function numberDomain(spec: NumberSpec, area: number): NumberDomain {
  return { ...spec, max: spec.max ?? area };
}

export function inDomain(domain: NumberDomain, value: string) {
  if (typeof value !== 'string') return false;
  if (domain.clueFrame === 'gate') {
    const hint = gateClue(value);
    return !!hint && (hint.order === undefined || hint.order <= domain.max);
  }
  if (domain.clueFrame === 'floor' && stopClue(value)) return true;
  if (domain.clueFrame === 'reflect') {
    const clue = mirrorClue(value);
    return !!clue && (clue.length === undefined || clue.length <= domain.max);
  }
  if (domain.lengths) return domain.marks.includes(value) || /^[1-9?]{1,9}$/.test(value);
  if (domain.compass) return !!compassCounts(value);
  if (domain.marks.includes(value)) return true;
  if (domain.letters) return false;
  const n = Number(value);
  return Number.isSafeInteger(n) && String(n) === value && n >= domain.min && n <= domain.max;
}

export function nextDigit(domain: NumberDomain, previous: string | undefined | null, digit: string) {
  if (domain.lengths) {
    const next = (previous && previous !== '?' && domain.marks.includes(previous) ? '' : previous ?? '') + digit;
    return digit.length === 1 && inDomain(domain, next) ? next : undefined;
  }
  if (!/^[0-9]$/.test(digit)) return;
  if (domain.clueFrame === 'gate') {
    const hint = gateClue(previous);
    if (!hint || hint.mark === 'start' || hint.mark === 'wall') return;
    if (hint.order && inDomain(domain, previous + digit)) return previous + digit;
    const next = hint.mark + '/' + digit;
    return inDomain(domain, next) ? next : undefined;
  }
  if (domain.clueFrame === 'floor') {
    const mark = stopClue(previous);
    if (mark) {
      if (mark.floor && inDomain(domain, previous + digit)) return previous + digit;
      return digit === '0' ? undefined : mark.stop + '/' + digit;
    }
  }
  if (domain.clueFrame === 'reflect') {
    const clue = mirrorClue(previous);
    if (!clue || clue.mark === 'junction') return;
    const prefix = clue.mark + '/';
    if (clue.length && inDomain(domain, previous + digit)) return previous + digit;
    return inDomain(domain, prefix + digit) ? prefix + digit : undefined;
  }
  if (previous && /^[1-9]\d*$/.test(previous) && inDomain(domain, previous + digit)) return previous + digit;
  return inDomain(domain, digit) ? digit : undefined;
}

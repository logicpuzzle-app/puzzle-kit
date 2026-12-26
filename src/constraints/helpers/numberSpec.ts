// A set declares the vocabulary. Re-evaluate a board-sized upper bound
// after resize instead of capturing the dimensions of its first example.
export interface NumberSpec {
  clueFrame?: 'circle' | 'black' | 'corner' | 'bend';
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
  limit?: 'activeCells' | 'pathDistance' | 'visibleCells' | 'distance' | 'halfSide' | 'roomSize' | 'activeRoomSize' | 'districtRank' | 'sectionLength' | 'longSide' | 'lineDigits' | 'lineLetters' |
    import('./whiteDigits.js').WhiteCount;
  marks: readonly string[];
}
export interface NumberDomain extends NumberSpec { max: number }

/** k districts of distinct positive areas require at least 1 + … + k cells. */
export function districtRankLimit(area: number) {
  return Math.floor((Math.sqrt(8 * area + 1) - 1) / 2);
}

export function sharesDigit(spec: NumberSpec | undefined, text: string) {
  return spec?.sharedClue === 'room' || spec?.sharedClue === 'product' ||
    spec?.sharedClue === 'question' && text === '?';
}

export function sharedDigitCells(spec: NumberSpec | undefined, numbers: import('../../types').PuzzleElements['numbers']) {
  if (!spec?.sharedClue) return;
  return new Set(Object.values(numbers).filter(n => n.layer === 'problem' && n.position === 'center' &&
    sharesDigit(spec, n.value)).map(n => n.cellId));
}

/** Input vocabulary of rectangular provider formats. */
export function gridDigitMax(spec: NumberSpec, rows: number, cols: number) {
  if (spec.limit === 'halfSide') return Math.floor(cols / 2);
  if (spec.limit === 'pathDistance') return rows * cols - 1;
  if (spec.limit === 'distance') return Math.max(0, Math.max(rows, cols) - 2);
  if (spec.limit === 'visibleCells') return rows + cols - 2;
  if (spec.limit === 'longSide') return Math.max(rows, cols);
  return spec.max ?? rows * cols;
}

export function numberDomain(spec: NumberSpec, area: number): NumberDomain {
  return { ...spec, max: spec.max ?? area };
}

export function inDomain(domain: NumberDomain, value: string) {
  if (typeof value !== 'string') return false;
  if (domain.marks.includes(value)) return true;
  if (domain.letters) return false;
  const n = Number(value);
  return Number.isSafeInteger(n) && String(n) === value && n >= domain.min && n <= domain.max;
}

export function nextDigit(domain: NumberDomain, previous: string | undefined | null, digit: string) {
  if (!/^[0-9]$/.test(digit)) return;
  if (previous && /^[1-9]\d*$/.test(previous) && inDomain(domain, previous + digit)) return previous + digit;
  return inDomain(domain, digit) ? digit : undefined;
}

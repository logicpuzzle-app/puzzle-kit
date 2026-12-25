import { isSegmentMask, maxSegmentPatterns, segmentDigits } from './segmentClues.js';
import { distanceCityCount, isDistance, parseDistance } from './stationDistances.js';
import { dotNames, dotSizes, isDotName } from './dotPatterns.js';
import { readRuns } from './runValues.js';
import { isShipLength } from './illustratedLists.js';
import { isPentomino, isWhitePiece } from './pentominoes.js';

const pieceNames = {
  input: 'ruleDb.pieceList', summary: 'ruleDb.pieceLabel',
  parse: (s: string) => s.toUpperCase(),
  accepts: isPentomino,
} as const;

/** An ordered list is one board clue. Duplicate entries can represent
 * distinct pieces, so neither the editor nor the wire format deduplicates. */
export const boardLists = {
  stationDistances: {
    sizes: Object.freeze([5, 6, 7]),
    initial: [] as string[],
    input: 'ruleDb.stationList', summary: 'ruleDb.stationLabel',
    error: 'ruleDb.stationFormat', hint: 'ruleDb.stationHint',
    parse: parseDistance, accepts: isDistance,
  },
  segmentMasks: {
    sizes: Object.freeze([5, 6, 8]),
    initial: segmentDigits.map(String),
    input: 'ruleDb.remainingSegments', summary: 'ruleDb.originalDigits',
    error: 'ruleDb.invalidClue', hint: 'ruleDb.segmentHint',
    parse: (s: string) => s, accepts: isSegmentMask,
  },
  dotPatterns: {
    sizes: Object.freeze(dotSizes.map(size => size.cols)),
    initial: ['L', 'R'],
    input: 'ruleDb.dotList', summary: 'ruleDb.dotLabel',
    error: 'ruleDb.dotFormat', hint: 'ruleDb.dotHint',
    parse: (s: string) => /^[a-z]$/u.test(s) ? s.toUpperCase() : s,
    accepts: isDotName,
  },
  surrounding: {
    sizes: Object.freeze([4, 6]),
    initial: ['1'],
    input: 'ruleDb.listedHints', summary: 'ruleDb.hintFrequency',
    error: 'ruleDb.listedFormat', hint: 'ruleDb.shadeMaskHint',
    parse: (s: string) => s.split('').sort().join(''),
    accepts: (s: string) => /^[0-8]{1,4}$/u.test(s) && readRuns(s, 'ring-runs', 8)?.sort().join('') === s,
  },
  fleet: {
    sizes: Object.freeze([6, 8, 10]),
    initial: ['4', '3', '2', '1'],
    input: 'ruleDb.fleetList', summary: 'ruleDb.fleetLabel',
    error: 'ruleDb.fleetFormat', hint: 'ruleDb.fleetHint',
    parse: (s: string) => s,
    accepts: isShipLength,
  },
  pentominoes: {
    sizes: Object.freeze([5, 6]),
    initial: ['F'],
    ...pieceNames,
    error: 'ruleDb.pieceFormat', hint: 'ruleDb.pieceHint',
  },
  pairedPieces: {
    ...pieceNames,
    sizes: Object.freeze([5, 7, 9]),
    initial: ['F', 'T'], accepts: isWhitePiece,
    error: 'ruleDb.pairedPieceFormat', hint: 'ruleDb.pairedPieceHint',
  },
  words: {
    sizes: Object.freeze([4, 5, 6]),
    initial: ['CAT'],
    input: 'ruleDb.wordList', summary: 'ruleDb.wordLabel',
    error: 'ruleDb.wordFormat', hint: 'ruleDb.blackLetterHint',
    parse: (s: string) => /^[a-zA-Z]+$/u.test(s) ? s.toUpperCase() : s,
    accepts: (s: string, area: number) => s.length <= area && /^[A-Z]{2,}$/u.test(s),
  },
  dominoes: {
    sizes: Object.freeze([4, 5]),
    initial: ['1–2'],
    input: 'ruleDb.dominoList', summary: 'ruleDb.dominoLabel',
    error: 'ruleDb.dominoFormat', hint: 'ruleDb.dominoHint',
    parse: (s: string) => s.replace(/\s*[-−－–ー]\s*/gu, '–'),
    accepts: (s: string) => /^[1-3]–[1-3]$/u.test(s),
  },
} as const;

export type BoardList = keyof typeof boardLists;

export function listIssue(key: BoardList, entries: unknown, area: number) {
  if (!Array.isArray(entries) || (!entries.length && key !== 'stationDistances') || !Number.isInteger(area) || area < 1)
    return { message: 'grid.invalidList' } as const;
  // Each side takes half the pieces and needs at least one black cell.
  if (key === 'pairedPieces' && (entries.length % 2 || area % 2)) return { message: 'grid.invalidList' } as const;
  // A pattern is available for every block. Repeating its name adds no choices.
  if (key === 'dotPatterns' && new Set(entries).size !== entries.length) return { message: 'grid.invalidList' } as const;
  const max = key === 'segmentMasks' ? maxSegmentPatterns : key === 'stationDistances' ? area * (area - 1) / 2 : key === 'dotPatterns' ? dotNames.length : key === 'pairedPieces' ? 2 * Math.floor((area / 2 - 1) / 5) :
    key === 'pentominoes' ? Math.floor(area / 5) : key === 'surrounding' ? area - 1 : area;
  if (entries.length > max) return { message: 'grid.listCount', actual: entries.length, max } as const;
  let occupied = 0;
  for (const [index, entry] of entries.entries()) {
    if (key === 'words' && typeof entry === 'string' && entry.length > area)
      return { message: 'grid.wordLength', position: index + 1, actual: entry.length, max: area } as const;
    if (typeof entry !== 'string' || !boardLists[key].accepts(entry, area))
      return { message: 'grid.invalidList' } as const;
    if (key === 'fleet') occupied += Number(entry);
  }
  if (key === 'stationDistances') {
    const cities = distanceCityCount(entries);
    if (cities === undefined || cities > area) return { message: 'grid.invalidList' } as const;
  }
  if (occupied > area) return { message: 'grid.fleetArea', actual: occupied, max: area } as const;
}

export function validList(key: BoardList, entries: unknown, area: number): entries is string[] {
  return !listIssue(key, entries, area);
}

export function readListInput(key: BoardList, text: string, area: number) {
  const spec = boardLists[key];
  const entries = key === 'stationDistances'
    ? text.trim() ? text.trim().split(/[,，、\n]/u).map(s => spec.parse(s.trim())) : []
    : text.normalize('NFKC').split(/[,、\n]/u).map(s => spec.parse(s.trim()));
  return validList(key, entries, area) ? entries : undefined;
}

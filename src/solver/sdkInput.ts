import { curveClues } from '../constraints/helpers/curves';
import { balloonClues } from '../constraints/helpers/balloonClues';
import { pencilClues } from '../constraints/helpers/pencilClues';
import { pencilTips } from '../constraints/helpers/pencilMarks';
import { encodeSudokuData, inspectSudokuLayout } from '../algorithms/sudoku';
import { algorithm } from '../algorithms/runtime';
import { slalomCourse } from '../constraints/helpers/slalom';
import { countdown } from '../algorithms/countdown';
import { buildingClues, golfClues } from '../constraints/helpers/routeClues';
import { castleClues, pipeClues, pipeTypes } from '../constraints/helpers/wallPipes';
import { boxClues, directedClues } from '../constraints/helpers/directedClues';
import { arrowPuzzles } from '../constraints/schemas/arrowClues';
import { circleClues, hasCirclePaths } from '../constraints/helpers/circlePaths';
import { jointLayout } from '../constraints/helpers/kouchoku';
import { jointLabels } from '../utils/vertexClueSymbols';
import { tileById } from '../constraints/schemas/tilePuzzles';
import { tileClues } from '../constraints/helpers/tileClues';
import { numberedLineById } from '../constraints/schemas/numberedLines';
import { terrainById, type TerrainLoop } from '../constraints/schemas/terrainLoops';
import { mirrorCodes } from '../constraints/helpers/reflectClues';
import { terrainLayout } from '../constraints/helpers/terrainLayout';
import { roomLoopById, type RoomLoop } from '../constraints/schemas/roomLoops';
import { loopWalls, roomLoopLayout } from '../constraints/helpers/roomLoopLayout';
import { divisionById, hasHoles, isPiece, type Division } from '../constraints/schemas/divisions';
import { divisionLayout } from '../constraints/helpers/divisionLayout';
import { circleClue } from '../utils/circleClues';
import { entryClues } from '../constraints/helpers/entryClues';
import { entryById, type NumberEntryPreset } from '../constraints/schemas/numberEntries';
import { validGrowth } from '../constraints/helpers/growth';
import { coloringClues } from '../constraints/helpers/coloringClues';
import { coloringById, type Coloring } from '../constraints/schemas/coloring';
import { encode4CellData, encodeBordersFromWalls, encodeCircleClues, encodeRoomTotals } from '../utils/puzzlinkExporter';
import { blackCells, cellLabels, isBlackSurface, lattice, type Lattice, plainCellNumbers } from '../constraints/helpers/lattice';
import { numberRooms } from '../constraints/helpers/numberRooms';
import { outsideClues, ringClues, type Run } from '../constraints/helpers/runClues';
import { gridRooms } from '../constraints/helpers/roomPartition';
import { createEmptyElements } from '../store/slices/elements/state';
import type { GridConfig, KakuroClueElement, PuzzleElements } from '../types';
import { isKakuroSum } from '../utils/kakuro';
import { mergeDirectionalCluesIntoNumbersForLayer } from '../utils/legacyDirectionalClues';
import { encodeBlanks, encodeNumber16, generatePuzzlinkUrl, type PuzzlinkType } from '../utils/puzzlinkExporter';

// Only expose formats for which we can round-trip both the clues and answers.
// The URL is solver-kit's wire format. It never leaves the local SDK.
const existing = new Map<string, PuzzlinkType>([
  ['nurikabe', 'nurikabe'], ['slither', 'slither'], ['mashu', 'masyu'],
  ['yajilin', 'yajilin'], ['heyawake', 'heyawake'], ['lightup', 'akari'],
  ['ayeheya', 'ayeheya'], ['akichi', 'akichi'], ['lits', 'lits'],
  ['norinori', 'norinori'], ['cbanana', 'cbanana'], ['nurimisaki', 'nurimisaki'],
  ['simpleloop', 'simpleloop'], ['nanro', 'nanro'],
]);
const additional = ['sudoku', 'kakuro', 'hitori', 'hashikake', 'shikaku',
  'fillomino', 'numlin', 'simplegako', 'tapa', 'nonogram', 'kouchoku'];
export const sdkProviders = new Set([...existing.keys(), ...additional, ...arrowPuzzles.map(p => p.pid), ...numberedLineById.keys(), ...coloringById.keys(), ...entryById.keys(), ...divisionById.keys(), ...roomLoopById.keys(), ...terrainById.keys(), ...tileById.keys()]);
const roomProviders = new Set(['heyawake', 'ayeheya', 'akichi', 'lits', 'norinori', 'nanro']);
const noNumbers = new Set(['mashu', 'lits', 'norinori', 'simpleloop', 'kakuro', 'nonogram']);
const allowZero = new Set(['litherslink', 'keywest', 'yajilin', 'slither', 'lightup', 'heyawake', 'akichi', 'ayeheya', 'hashikake']);
const allowUnknown = new Set(['litherslink', 'nuriloop', 'nurikabe', 'nurimisaki', 'heyawake', 'akichi', 'ayeheya', 'nanro',
  'slither', 'lightup', 'cbanana', 'shikaku', 'fillomino', 'hashikake']);

export class UnsupportedSolverInput extends Error {
  readonly reason: 'unsupportedInput' | 'manualSign' | 'manualBomb' | 'manualMaze' | 'manualRegions' | 'manualSlalom' | 'manualPencil' | 'manualFloors' | 'manualGolf' | 'manualCastle' | 'missingBank' | 'manualKurarin' | 'manualJoints' | 'manualBoxes' | 'manualFirefly' | 'manualHebi';
  constructor(reason: UnsupportedSolverInput['reason'] = 'unsupportedInput') {
    super(reason === 'manualRegions' ? 'Draw a diagonal or separate the board into regions for automatic solving.' :
      reason === 'manualPencil' ? 'Pencils with a printed zero require manual checking.' :
      reason === 'manualFloors' ? 'Automatic solving needs a printed upper floor limit.' :
      reason === 'manualSlalom' ? 'The gate orders cannot be placed on separate black posts.' :
      reason === 'manualGolf' ? 'Automatic solving needs a number on every ball.' :
      reason === 'manualCastle' ? 'Add a white wall or a positive segment count for automatic solving.' :
      reason === 'missingBank' ? 'Add at least one piece before solving.' :
      reason === 'manualKurarin' ? 'Add a white or gray dot to rule out an empty loop before solving.' :
      reason === 'manualJoints' ? 'Add a dot or a letter for automatic solving.' :
      reason === 'manualBoxes' ? 'The SDK cannot encode forbidden squares on a box route.' :
      reason === 'manualFirefly' ? 'Automatic solving requires a dot on every firefly.' :
      reason === 'manualHebi' ? 'Automatic solving requires a printed number on at least one wall.' :
      reason === 'manualMaze' ? 'Automatic solving needs one start and one goal in distinct cells.' :
      reason === 'manualBomb' ? 'Automatic solving requires numbered bombs with no adjacent starts.' :
      reason === 'manualSign' ? 'Remove question marks to use automatic solving.' :
      'This board cannot be represented by solver-kit.');
    this.reason = reason;
  }
}
function requireInput(valid: unknown): asserts valid {
  if (!valid) throw new UnsupportedSolverInput();
}

function encodeArrow([d, n]: readonly [number, number]) {
  return String(d + (n >= 16 ? 5 : 0)) + (n === -1 ? '.' : n.toString(16));
}

function sequence(values: (string | undefined)[], blanksFrom: '4' | '5' | '6' | 'a' | 'g' | 'i' | 'k' | 'n' = 'g') {
  let body = '', blanks = 0;
  const flush = () => {
    if (blanksFrom !== 'g') {
      const start = parseInt(blanksFrom, 36);
      while (blanks) {
        const n = Math.min(blanks, 36 - start);
        body += (start + n - 1).toString(36);
        blanks -= n;
      }
    } else body += encodeBlanks(blanks);
    blanks = 0;
  };
  for (const value of values) {
    if (value === undefined) blanks++;
    else { flush(); body += value; }
  }
  flush();
  return body;
}

function tapaToken(runs: Run[]) {
  if (runs.length === 1) return runs[0] === '?' ? '.' : String(runs[0]);
  const [a, b, c, d] = runs.map(value => value === '?' ? 0 : value);
  if (runs.length === 2) return (360 + 6*a + b).toString(36);
  if (runs.length === 3) return (396 + 16*a + 4*b + c).toString(36);
  requireInput(runs.length === 4);
  return runs.every(n => n === 1) ? '9' : (460 + 8*a + 4*b + 2*c + d).toString(36);
}

function nonogram(b: Lattice, problem: PuzzleElements) {
  const outside = outsideClues(problem, 'outside-runs', b.h, b.w);
  requireInput(outside);
  const data: (string | undefined)[] = [];
  for (const [lines, count, size] of [[outside.column, b.w, b.h], [outside.row, b.h, b.w]] as const) {
    const length = Math.ceil(size / 2);
    for (let index = 0; index < count; index++) {
      // solver-kit treats a completely blank slot as an empty line.
      // A literal zero would encode an impossible run of length zero.
      const runs = lines.get(index) ?? [];
      requireInput(runs.length <= length);
      for (let i = 0; i < length; i++) {
        const run = runs[runs.length - i - 1];
        requireInput(run === undefined || typeof run === 'number' && run <= 4095);
        data.push(run ? encodeNumber16(run) : undefined);
      }
    }
  }
  return sequence(data);
}

function kakuroSum(value: unknown) {
  requireInput(isKakuroSum(value));
  return !value ? '-' : value < 20 ? value.toString(36) : String.fromCharCode(65 + value - 20);
}

function kakuro(b: Lattice, problem: PuzzleElements) {
  const outside = outsideClues(problem, 'outside-sum', b.h, b.w);
  requireInput(outside);
  const clues = new Map<string, KakuroClueElement>();
  for (const clue of Object.values(problem.clueCells ?? {})) {
    requireInput(b.cells.has(clue.cellId) && !clues.has(clue.cellId));
    clues.set(clue.cellId, clue);
  }
  const data = b.rows.flat().map(id => {
    const clue = clues.get(id);
    if (!clue) return undefined;
    const sums = kakuroSum(clue.vertical) + kakuroSum(clue.horizontal);
    return sums === '--' ? '.' : sums;
  });
  let extra = '';
  for (const [lines, entries] of [[b.columns, outside.column], [b.rows, outside.row]] as const) {
    for (const [index, line] of lines.entries()) {
      if (clues.has(line[0])) requireInput(!entries.has(index));
      else extra += kakuroSum(entries.get(index)?.[0] ?? null);
    }
  }
  return sequence(data, 'k') + extra;
}

function regularSudoku(grid: GridConfig, problem: PuzzleElements, b: Lattice) {
  requireInput(b.h === b.w && b.rows.every(row => row.length === b.w));
  const layout = numberRooms({ grid, puzzle: { problem, answer: createEmptyElements() },
    topology: null, referenceMode: 'grid' }, b, new Set());
  requireInput(layout);
  // Resolve every owner in this lattice before passing the external matrix.
  const ordinal = new Map(layout.rooms.map((room, i) => [room, i]));
  const labels = b.rows.flat().map(id => {
    const room = layout.owner.get(id);
    const n = room && ordinal.get(room);
    requireInput(n !== undefined);
    return n;
  });
  requireInput(inspectSudokuLayout(b.w * b.h, labels)?.sdk);
}

function checkLabels(pid: string, labels: Map<string, string>, b: Lattice) {
  if (pid === 'tapa') return;
  const limit = pid === 'sudoku' ? b.w : pid === 'simplegako' ? b.w + b.h - 1 :
    pid === 'hashikake' ? 8 : pid === 'hitori' ? 35 : pid === 'slither' || pid === 'lightup' || pid === 'keywest' || pid === 'litherslink' ? 4 :
    pid === 'yajilin' ? 255 : 4095;
  requireInput(!noNumbers.has(pid) || labels.size === 0);
  const pairs = new Map<string, number>();
  for (const text of labels.values()) {
    if (text === '?' && allowUnknown.has(pid) || text === '○' && (pid === 'hashikake' || pid === 'shikaku')) continue;
    requireInput(/^(?:0|[1-9]\d*)$/.test(text) && (text !== '0' || allowZero.has(pid)) && Number(text) <= limit);
    if (pid === 'numlin') pairs.set(text, (pairs.get(text) ?? 0) + 1);
  }
  if (pid === 'numlin') requireInput(pairs.size && [...pairs.values()].every(n => n === 2));
}

function checkLayers(pid: string, b: Lattice, grid: GridConfig, problem: PuzzleElements) {
  const allowed = new Set(['numbers']);
  if (roomProviders.has(pid) || pid === 'sudoku') {
    for (const field of ['roomMap', 'lines', 'walls', 'edges']) allowed.add(field);
  }
  if (pid === 'tapa') allowed.add('tapaClues');
  if (pid === 'kakuro') allowed.add('clueCells');
  if (pid === 'nonogram' || pid === 'kakuro') { allowed.add('rowClues'); allowed.add('colClues'); }
  if (pid === 'lightup' || pid === 'simpleloop') allowed.add('surfaces');
  if (pid === 'mashu') allowed.add('symbols');
  for (const [field, value] of Object.entries(problem)) {
    requireInput(allowed.has(field) || !value || Object.keys(value).length === 0);
  }
  const symbols = new Set<string>();
  for (const s of Object.values(problem.symbols)) {
    requireInput((s.pointType === undefined || s.pointType === 'cell') &&
      circleClue(s.symbolType) &&
      b.cells.has(s.cellId) && !symbols.has(s.cellId));
    symbols.add(s.cellId);
  }
  for (const s of Object.values(problem.surfaces)) {
    requireInput(b.cells.has(s.cellId) && (isBlackSurface(s) || pid === 'simpleloop' && s.displayMode === 'dot'));
  }
  for (const n of Object.values(problem.numbers)) {
    requireInput(n.position === 'center' && b.cells.has(n.cellId) && (pid === 'yajilin'
      ? [1, 2, 3, 4].includes(n.direction ?? 0) : !n.direction));
  }
  if (pid === 'sudoku') regularSudoku(grid, problem, b);
  if (['heyawake', 'ayeheya', 'akichi'].includes(pid)) {
    const rooms = gridRooms(grid, { problem, answer: createEmptyElements() });
    requireInput(rooms);
    const owners = Object.values(problem.numbers).map(n => rooms.roomMap[n.cellId]);
    requireInput(owners.every(owner => owner !== undefined) && new Set(owners).size === owners.length);
  }
}

// For single-digit formats the blank run uses the whole alphabet a–z.
function shortSequence(values: (number | undefined)[]) {
  let body = '';
  for (let i = 0; i < values.length;) {
    const n = values[i++];
    if (n === undefined) {
      let size = 1;
      while (size < 26 && i < values.length && values[i] === undefined) { size++; i++; }
      body += (9 + size).toString(36);
    } else body += n === -1 ? '.' : String(n);
  }
  return body;
}

// solver-kit packs the first slot in the most significant place. Each
// section is padded independently, including the last, incomplete group.
function multiDigit(digits: number[], radix: 2 | 3 | 4) {
  const length = radix === 2 ? 5 : radix === 3 ? 3 : 2;
  let body = '';
  for (let i = 0; i < digits.length; i += length) {
    let n = 0;
    for (let j = 0; j < length; j++) n = n * radix + (digits[i + j] ?? 0);
    body += n.toString(36);
  }
  return body;
}

function terrainUrl({ pid }: TerrainLoop, b: Lattice, grid: GridConfig, problem: PuzzleElements) {
  const ctx = { grid, puzzle: { problem, answer: createEmptyElements() }, topology: null, referenceMode: 'grid' as const };
  const hints = terrainLayout(ctx, pid, b);
  requireInput(hints);
  const prefix = 'https://puzz.link/p?' + pid + '/' + b.w + '/' + b.h + '/';
  const cells = b.rows.flat();
  if (pid === 'reflect') {
    return prefix + sequence(cells.map(id => {
      const mark = hints.mirrors.get(id);
      if (!mark) return undefined;
      const n = hints.labels.get(id) ?? 0;
      requireInput(n <= 4095);
      return mirrorCodes[mark] + (mark === 'junction' ? '' : encodeNumber16(n));
    }), 'a');
  }
  if (pid === 'ringring') {
    let skip = 0, body = '';
    for (const id of cells) {
      if (hints.marks.has(id)) { body += skip.toString(36); skip = 0; }
      else if (++skip === 36) { body += '.'; skip = 0; }
    }
    return prefix + body;
  }
  const marks = multiDigit(cells.map(id => Number(hints.marks.has(id))), 2);
  if (pid === 'barns') return prefix + marks + encodeBordersFromWalls(grid, problem).borderData;
  const levels = cells.map(id => {
    const n = hints.labels.get(id);
    requireInput(n === undefined || n <= 4095);
    return n === undefined ? -1 : n === -1 ? -2 : n;
  });
  if (pid === 'koburin') return prefix + encode4CellData(levels);
  const digits = sequence(levels.map(n => n === -1 ? undefined : encodeNumber16(n)));
  return prefix + (pid === 'geradeweg' ? '' : marks) + digits;
}

// A separator advances the cursor one square, even for adjacent lists.
// Lohkous starts its skips at 'a', Rail Pool at 'k'.
function lengthLists(b: Lattice, lists: ReadonlyMap<string, readonly number[]>, start: 'a' | 'k') {
  const parts: (string | undefined)[] = [];
  let remaining = lists.size;
  for (const id of b.rows.flat()) {
    const list = lists.get(id);
    if (list) {
      parts.push(list.map(n => n === -1 ? 0 : n).join(''));
      if (--remaining === 0) break;
    }
    parts.push(undefined);
  }
  return sequence(parts, start);
}

function roomLoopUrl({ pid, clue }: RoomLoop, b: Lattice, grid: GridConfig, problem: PuzzleElements) {
  const ctx = { grid, puzzle: { problem, answer: createEmptyElements() }, topology: null, referenceMode: 'grid' as const };
  const hints = roomLoopLayout(ctx, clue, b);
  requireInput(hints);
  const prefix = 'https://puzz.link/p?' + pid + '/' + b.w + '/' + b.h + '/';
  if (clue === 'rail') {
    const walls = encodeBordersFromWalls(grid, problem).borderData;
    const holes = multiDigit(b.rows.flat().map(id => Number(hints.unused.has(id))), 2);
    return prefix + lengthLists(b, hints.lengths, 'k') + '/' + walls + holes;
  }
  // With no diagonal and just one region the SDK can accept an empty drawing.
  if (clue === 'diagonal' && !hints.labels.size && new Set(hints.roomOf.values()).size < 2)
    throw new UnsupportedSolverInput('manualRegions');
  if (clue === 'diagonal' || clue === 'symbols' || clue === 'unused' || clue === 'all') {
    const walls = encodeBordersFromWalls(grid, problem).borderData;
    if (clue === 'all') return prefix + walls;
    const cells = b.rows.flat();
    return prefix + walls + (clue === 'symbols' || clue === 'diagonal' ? multiDigit(cells.map(id => hints.labels.get(id) ?? 0), 3)
      : multiDigit(cells.map(id => Number(hints.unused.has(id))), 2));
  }
  for (const n of hints.labels.values()) requireInput(n <= 4095);
  // SDK 1.15 takes a literal 0 as a quota in every format. A Country Road
  // zero leaves the count free. Preserve the editor record and serialize '?'.
  const numbers = Object.fromEntries(Object.entries(problem.numbers).map(([id, n]) =>
    [id, hints.labels.get(n.cellId) === -1 ? { ...n, value: '?' } : n]));
  return prefix + encodeRoomTotals(grid, { ...problem, numbers });
}

function divisionUrl({ pid, clue }: Division, b: Lattice, grid: GridConfig, problem: PuzzleElements) {
  const ctx = { grid, puzzle: { problem, answer: createEmptyElements() }, topology: null, referenceMode: 'grid' as const };
  const layout = divisionLayout(ctx, clue, b);
  requireInput(layout);
  const { hints } = layout;
  const name = pid === 'narrowfence' ? 'narrow' : pid;
  const prefix = 'https://puzz.link/p?' + name + '/' + b.w + '/' + b.h + '/';
  if (clue === 'cities') {
    const provinces = gridRooms(grid, ctx.puzzle);
    requireInput(provinces);
    const owners = Array.from(hints.labels.keys(), id => provinces.roomMap[id]);
    requireInput(owners.every(n => n !== undefined) && new Set(owners).size === owners.length);
    requireInput(layout.givens.flat().every(({ cells: [a, c] }) => provinces.roomMap[a] !== provinces.roomMap[c]));
    return prefix + encodeRoomTotals(grid, problem);
  }
  if (clue === 'sign') {
    const cells = b.rows.flat();
    // SDK 1.15 parses a period here but does not implement the
    // shape and 2×2 exemptions of the unspecified sign.
    const marks = cells.map(id => {
      const n = hints.labels.get(id);
      if (n === -1) throw new UnsupportedSolverInput('manualSign');
      return n === undefined ? undefined : encodeNumber16(n);
    });
    return prefix + sequence(marks) + multiDigit(cells.map(id => Number(hints.unused.has(id))), 2);
  }
  if (clue === 'lengths') return prefix + lengthLists(b, hints.lengths, 'a');
  const pieces = isPiece(clue);
  const short = hasHoles(clue) && !pieces || clue === 'mat';
  const digit = (n: number) => n === -1 ? '.' : encodeNumber16(n);
  const body = sequence(b.rows.flat().map(id => {
    if (hints.unused.has(id)) return pieces ? 'c' : '7';
    const directions = hints.compass.get(id);
    if (directions) {
      // Kit stores the sides clockwise. The SDK expects U, D, L, R.
      const [up, right, down, left] = directions;
      return [up, down, left, right].map(digit).join('');
    }
    const arrow = hints.arrows.get(id);
    if (arrow) return 'ghij'[arrow - 1];
    const n = hints.labels.get(id);
    return n === undefined ? undefined : digit(n);
  }), short ? 'a' : clue === 'elbow' ? 'k' : 'g');
  if (clue === 'chocolate') return prefix + multiDigit(b.rows.flat().map(id => Number(hints.gray.has(id))), 2) + body;
  const fixed = layout.fixed.size ? encodeBordersFromWalls(grid, problem).borderData : '';
  return prefix + body + fixed;
}

function entryUrl({ pid, clue }: NumberEntryPreset, b: Lattice, grid: GridConfig, problem: PuzzleElements) {
  const ctx = { grid, puzzle: { problem, answer: createEmptyElements() }, topology: null, referenceMode: 'grid' as const };
  const hints = entryClues(clue, ctx, b);
  requireInput(hints && [...hints.given.values()].every(n => n <= 4095));
  const prefix = 'https://puzz.link/p?' + pid + '/' + b.w + '/' + b.h + '/';
  if (hints.dots) return prefix + multiDigit(hints.dots, 3);
  const cells = b.rows.flat();
  if (clue === 'directions') {
    // In Roma every non-goal needs a direction. A printed question
    // has the same domain as an empty square. The SDK's "." would
    // instead make a solvable board unsatisfiable.
    const marks = sequence(cells.map(id => {
      const n = hints.given.get(id);
      return n === -1 ? undefined : n?.toString();
    }), 'a');
    return prefix + encodeBordersFromWalls(grid, problem).borderData + marks;
  }
  if (clue === 'signs') {
    if ([...hints.given.values()].includes(-1)) throw new UnsupportedSolverInput('manualSign');
    const marks = sequence(cells.map(id => hints.given.get(id)?.toString()), 'a');
    return prefix + encodeBordersFromWalls(grid, problem).borderData + marks;
  }
  if (clue === 'degree') return prefix + shortSequence(cells.map(id => hints.given.get(id)));
  const numbers = sequence(cells.map(id => {
    if (clue === 'spot' && hints.blocked.has(id)) return '.';
    const n = hints.given.get(id);
    return n === undefined ? undefined : encodeNumber16(n);
  }));
  if (hints.sums) {
    // Each SDK slot starts at the frame and proceeds outwards. The Kit
    // displays and checks runs in reading order (top to bottom, left to right).
    const side = (lists: (number[] | null)[], span: number) => lists.flatMap(list =>
      Array.from({ length: Math.ceil(span / 2) }, (_, index) => {
        const n = list?.at(-1 - index);
        return n === undefined ? undefined : n === -1 ? '.' : encodeNumber16(n);
      }));
    const { top, left, max } = hints.sums;
    return prefix + max + '/' + sequence([...side(top, b.h), ...side(left, b.w)]) + (hints.given.size ? numbers : '');
  }
  if (hints.sides) {
    const [top, right, bottom, left] = hints.sides;
    const rim = clue === 'blocks' ? [...top, ...left] : [...top, ...bottom, ...left, ...right];
    const outside = sequence(rim.map(n => n === null ? undefined : encodeNumber16(n)));
    const size = hints.letters ? hints.letters.length + '/' : '';
    return prefix + size + outside + (hints.given.size ? numbers : '');
  }
  if (clue === 'circles') return prefix + multiDigit(cells.map(id => Number(hints.blocked.has(id))), 2) + numbers;
  const rooms = encodeBordersFromWalls(grid, problem).borderData;
  return prefix + (clue === 'district' ? numbers + rooms : rooms + numbers);
}

function encodeTrees(occupied: boolean[]) {
  let body = '';
  for (let i = 0; i < occupied.length;) {
    const tree = occupied[i];
    let span = 1;
    while (span < 18 && i + span < occupied.length && !occupied[i + span]) span++;
    body += ((tree ? 0 : 18) + span - 1).toString(36);
    i += span;
  }
  return body;
}

function outsideTotals(totals: (number | null)[], height: number) {
  return sequence([...totals.slice(height), ...totals.slice(0, height)].map(n => {
    if (n === null) return;
    requireInput(n <= 4095);
    return encodeNumber16(n);
  }));
}

function coloringUrl(profile: Coloring, b: Lattice, grid: GridConfig, problem: PuzzleElements) {
  const ctx = { grid, puzzle: { problem, answer: createEmptyElements() }, topology: null, referenceMode: 'grid' as const };
  const hints = coloringClues(profile, ctx, b);
  requireInput(hints && [...hints.labels.values()].every(n => n <= 4095));
  const { pid, clue } = profile;
  const name = pid === 'canalview' ? 'canal' : pid === 'minesweeper' ? 'mines' : pid;
  const prefix = 'https://puzz.link/p?' + name + '/' + b.w + '/' + b.h + '/';
  if (hints.pieces) {
    if (!hints.pieces.length) throw new UnsupportedSolverInput('missingBank');
    const cells = b.rows.flat();
    const body = clue === 'fleet' ? outsideTotals(hints.boundary.totals!, b.h) + sequence(cells.map(id => {
      const part = hints.labels.get(id);
      return part === undefined ? undefined : part === -1 ? '.' : encodeNumber16(part);
    })) : multiDigit(cells.map(id => (hints.labels.get(id) ?? -1) + 1), 3);
    return prefix + body + '/' + hints.pieces.length + '/' + hints.pieces.map(p => p.code).join('/');
  }
  if (hints.growth) {
    requireInput(validGrowth(ctx, hints.growth));
    // Puzzlink uses two independent streams of sides, up/left first.
    // 35 skips 35 empty positions without writing a segment.
    const sites = b.h * (b.w - 1) + b.w * (b.h - 1);
    const directions = [new Uint8Array(sites), new Uint8Array(sites)];
    for (const [a, z] of hints.growth.arrows) {
      const first = b.cells.get(a)!, last = b.cells.get(z)!;
      const y = Math.min(first.row, last.row) - b.top, x = Math.min(first.col, last.col) - b.left;
      const slot = first.row === last.row ? y * (b.w - 1) + x : b.h * (b.w - 1) + y * b.w + x;
      directions[Number(first.row < last.row || first.col < last.col)][slot] = 1;
    }
    const cells = multiDigit(b.rows.flat().map(id => hints.labels.get(id) ?? 0), 3);
    return prefix + cells + directions.map(bits => {
      let gap = 0, text = '';
      for (const used of bits) {
        if (!used && ++gap < 35) continue;
        text += gap.toString(36);
        gap = 0;
      }
      return text + (gap ? gap.toString(36) : '');
    }).join('');
  }
  if (hints.dots) {
    // An all-black assignment with no cycle is accepted by SDK 1.15.
    if (clue === 'loopMajority' && !hints.dots.some(([, , t]) => t === 'white' || t === 'gray'))
      throw new UnsupportedSolverInput('manualKurarin');
    const width = 2*b.w - 1;
    const marks = Array<number>(width * (2*b.h - 1)).fill(0);
    for (const [y, x, tone] of hints.dots) {
      marks[y*width + x] = ({ one: 1, black: 1, gray: 2, white: 3 })[tone];
    }
    if (clue === 'roadMajority') {
      for (const [y, row] of b.rows.entries()) for (const [x, id] of row.entries()) {
        if (hints.labels.has(id)) marks[(2*y)*width + 2*x] = 1;
      }
    }
    return prefix + (clue === 'contact' ? sequence(marks.map(n => n ? '0' : undefined)) : multiDigit(marks, 4));
  }
  if (hints.directions) {
    const { star, entries } = hints.directions;
    if (star !== undefined) {
      const goal = b.cells.get(star);
      requireInput(goal && goal.col < 4095 && goal.row < 4095);
      const target = encodeNumber16(goal.col + 1) + encodeNumber16(goal.row + 1);
      return prefix + target + sequence(b.rows.flat().map(id => {
        const arrow = entries.get(id);
        return arrow && (arrow[0] ? String(arrow[0]) : '.');
      }));
    }
    return prefix + sequence(b.rows.flat().map(id => {
      const arrow = entries.get(id);
      return arrow && encodeArrow(arrow);
    }), 'a');
  }
  if (hints.vertices) return prefix + encode4CellData(hints.vertices.map(n => n ?? -1));
  if (clue === 'dots') return prefix + encodeCircleClues(grid, problem);
  if (clue === 'total') {
    const rooms = gridRooms(grid, ctx.puzzle);
    requireInput(rooms);
    const owners = Array.from(hints.labels.keys(), id => rooms.roomMap[id]);
    requireInput(owners.every(owner => owner !== undefined) && owners.length === new Set(owners).size);
    return prefix + encodeRoomTotals(grid, problem);
  }
  const { quota, totals, runs } = hints.boundary;
  if (clue === 'stars') return prefix + quota + '/' + encodeBordersFromWalls(grid, problem).borderData;
  if (clue === 'shoals') return prefix + quota + '/' + encodeCircleClues(grid, problem);
  if (clue === 'streams') {
    requireInput(runs && runs.length === b.h + b.w);
    // SDK order is columns first, then rows. Within each slot the run
    // nearest the board comes first. A missing slot stays unrestricted.
    const data: (string | undefined)[] = [];
    for (const [lines, size] of [[runs.slice(b.h), b.h], [runs.slice(0, b.h), b.w]] as const) {
      for (const line of lines) {
        for (let i = 0; i < Math.ceil(size / 2); i++) {
          const n = line?.at(-i - 1);
          data.push(n === undefined ? undefined : n === -2 ? '0' : n === -1 ? '.' : encodeNumber16(n));
        }
      }
    }
    return prefix + sequence(data);
  }
  if (clue === 'coral') {
    // An absent Coral clue is unrestricted. Nonogram's empty-line token
    // cannot be used to request an explicit zero here.
    requireInput(runs && !runs.some(line => line?.includes(0)));
    return prefix + nonogram(b, problem);
  }
  if (totals) {
    const exterior = outsideTotals(totals,b.h);
    if (clue === 'snake') return prefix + encodeCircleClues(grid, problem) + exterior;
    if (clue === 'camps') return prefix + exterior + encodeTrees(b.rows.flat().map(id => hints.labels.has(id)));
    requireInput(clue === 'water');
    return prefix + encodeBordersFromWalls(grid, problem).borderData + '/' + exterior;
  }
  const values = b.rows.flat().map(id => hints.labels.get(id));
  if (clue === 'pillars') {
    requireInput(hints.labels.size < b.w * b.h);
    return prefix + sequence(values.map(v => v === undefined ? undefined : v === -1 ? '5' : String(v)), '6');
  }
  if (clue === 'maze') {
    if (values.includes(5) || values.filter(v => v === 1).length !== 1 || values.filter(v => v === 2).length !== 1)
      throw new UnsupportedSolverInput('manualMaze');
    return prefix + encodeBordersFromWalls(grid, problem).borderData + sequence(values.map(n => n?.toString()), '5');
  }
  if (clue === 'bareRooms') return prefix + encodeBordersFromWalls(grid, problem).borderData;
  if (clue === 'sides' || clue === 'tiles') {
    requireInput(values.every(n => n === undefined || n < 10));
    return prefix + encodeBordersFromWalls(grid, problem).borderData + shortSequence(values);
  }
  // In solver-kit 1.15.0 both 0 and . mean a positive sum in Tasquare.
  // An exact zero is editable and checkable but has no SDK token.
  if (clue === 'positive') requireInput(!values.includes(0));
  if (clue === 'dual') {
    return prefix + sequence(b.rows.flat().map(id => {
      const n = hints.labels.get(id);
      if (n === undefined) return;
      const value = (n === -1 ? 0 : n) * 2 + Number(hints.printedBlack.has(id));
      requireInput(value <= 4095);
      return encodeNumber16(value);
    }));
  }
  return prefix + sequence(values.map(n => n === undefined ? undefined : encodeNumber16(n === -1 ? -2 : n)));
}

export function solverKitUrl(pid: string, grid: GridConfig, input: PuzzleElements) {
  requireInput(sdkProviders.has(pid));
  const problem = mergeDirectionalCluesIntoNumbersForLayer(input);
  const b = lattice({ grid, puzzle: { problem, answer: createEmptyElements() }, topology: null, referenceMode: 'grid' });
  requireInput(b && b.cells.size === b.w * b.h && b.rows.every(row => row.length === b.w));
  if (pid === 'kouchoku') {
    const layout = jointLayout({ grid, topology: null, referenceMode: 'grid', puzzle: { problem: input, answer: createEmptyElements() } });
    requireInput(layout);
    // solver-kit 1.15 reports an empty board as a unique empty solution.
    if (!layout.marked.size) throw new UnsupportedSolverInput('manualJoints');
    // Digits are zero-based lengths of empty stretches of intersections.
    let body = '', blanks = 0;
    const flush = () => {
      if (blanks) body += String(blanks - 1);
      blanks = 0;
    };
    for (const n of layout.marks) {
      if (n < 0) {
        if (++blanks === 10) flush();
      } else {
        flush();
        body += n === 0 ? '.' : jointLabels[n].toLowerCase();
      }
    }
    flush();
    return 'https://puzz.link/p?kouchoku/' + b.w + '/' + b.h + '/' + body;
  }
  if (pid === 'slalom') {
    const course = slalomCourse(b, problem);
    requireInput(course && course.cells.filter(c => c === 'start').length === 1);
    const plan = algorithm<{ terrain: number[]; labels: ([number, number] | null)[]; start: number }>({ slalomPosts: course });
    if (!plan) throw new UnsupportedSolverInput('manualSlalom');
    const cells = sequence(plan.terrain.map(t => t ? String(t) : undefined), '4');
    const posts = sequence(plan.labels.map(label => {
      if (!label) return;
      const [direction, n] = label;
      return String(direction + (n < 16 ? 0 : 5)) + n.toString(16);
    }));
    return 'https://puzz.link/p?slalom/d/' + (b.w + 2) + '/' + (b.h + 2) + '/' + cells + posts + '/' + plan.start;
  }
  if (pid === 'curvedata') {
    const clues = curveClues(b,input);
    const walls = loopWalls({ grid, puzzle: { problem:input, answer:createEmptyElements() }, topology:null, referenceMode:'grid' });
    requireInput(clues && walls);
    const body = sequence(b.rows.flat().map(id => {
      if (clues.unused.has(id)) return '=';
      const n = clues.labels.get(id);
      return n === undefined ? undefined : n === -1 ? '.' : encodeNumber16(n-1);
    }));
    const pieces = clues.models.map(({ figure:f, code }) => [f.w, f.h, code].join('/'));
    if (walls.sides.length) pieces.unshift('b' + encodeBordersFromWalls(grid, input).borderData);
    return 'https://puzz.link/p?curvedata/' + b.w + '/' + b.h + '/' + body + '/' + pieces.join('/');
  }
  if (pid === 'balloon') {
    const clues = balloonClues(b, input);
    requireInput(clues);
    const cells = b.rows.flat();
    const gray = multiDigit(cells.map(id => Number(clues.gray.has(id))), 2);
    const numbers = sequence(cells.map(id => {
      const n = clues.labels.get(id);
      return n === undefined ? undefined : n === -1 ? '.' : encodeNumber16(n);
    }));
    // The regular SDK format forbids self-contact. The catalog's default
    // is the relaxed version, identified by the extra 'a/' section.
    return 'https://puzz.link/p?balloon/' + (clues.separate ? '' : 'a/') + b.w + '/' + b.h + '/' + gray + numbers;
  }
  if (pid === 'pencils') {
    const clues = pencilClues(b, problem);
    requireInput(clues);
    if ([...clues.labels.values()].includes(0)) throw new UnsupportedSolverInput('manualPencil');
    const body = sequence(b.rows.flat().map(id => {
      const tip = clues.tips.get(id), n = clues.labels.get(id);
      if (tip) return pencilTips[tip - 1].token;
      return n === undefined ? undefined : n === -1 ? '.' : encodeNumber16(n);
    }), 'k');
    return 'https://puzz.link/p?pencils/' + b.w + '/' + b.h + '/' + body;
  }
  if (pid === 'bdwalk') {
    const hints = buildingClues(b, problem);
    requireInput(hints && hints.start.length === 1 && hints.goal.length === 1);
    // The SDK accepts only the 'm' variant with a printed highest floor.
    if (hints.unlimited || ![...hints.labels.values()].some(n => n > 0))
      throw new UnsupportedSolverInput('manualFloors');
    const ends = [hints.start[0], hints.goal[0]].map(id => {
      const stop = b.cells.get(id);
      requireInput(stop && stop.col < 4095 && stop.row < 4095);
      return encodeNumber16(stop.col + 1) + encodeNumber16(stop.row + 1);
    });
    const body = sequence(b.rows.flat().map(id => {
      const n = hints.labels.get(id);
      return n === undefined ? undefined : n === -1 ? '.' : n === -2 ? '0' : n === -3 ? '1' : encodeNumber16(n + 1);
    }));
    return 'https://puzz.link/p?bdwalk/m/' + b.w + '/' + b.h + '/' + ends.join('') + body;
  }
  if (pid === 'herugolf') {
    const hints = golfClues(b, problem);
    requireInput(hints);
    const cells = b.rows.flat();
    const water = multiDigit(cells.map(id => Number(hints.water.has(id))), 2);
    const body = sequence(cells.map(id => {
      const n = hints.labels.get(id);
      if (n === -1) throw new UnsupportedSolverInput('manualGolf');
      return n === undefined ? undefined : n === 0 ? 'h' : encodeNumber16(n);
    }), 'i');
    return 'https://puzz.link/p?herugolf/' + b.w + '/' + b.h + '/' + water + body;
  }
  if (pid === 'castle') {
    const walls = castleClues(b, problem);
    requireInput(walls);
    // The public SDK otherwise counts a completely empty drawing as a loop.
    if (![...walls.values()].some(([color,,n]) => color === 1 || n > 0))
      throw new UnsupportedSolverInput('manualCastle');
    const body = sequence(b.rows.flat().map(id => {
      const wall = walls.get(id);
      if (!wall) return;
      const [color,d,n] = wall;
      requireInput(d !== 0 || n === -1);
      return color + encodeArrow([d,n]);
    }), 'a');
    return 'https://puzz.link/p?castle/' + b.w + '/' + b.h + '/' + body;
  }
  if (pid === 'loopsp') {
    const layout = pipeClues(b, problem);
    requireInput(layout);
    // Loop numbers are equality labels. The SDK accepts only positive
    // labels, so temporarily give zero an unused name in this URL.
    const printed = new Set(layout.circles.values());
    let zero = 1;
    if (printed.has(0)) {
      while (printed.has(zero)) zero++;
      requireInput(zero <= 4095);
    }
    const body = sequence(b.rows.flat().map(id => {
      const pipe = layout.pipes.get(id);
      if (pipe !== undefined) return pipeTypes.find(p => p.mask === pipe)!.token;
      const n = layout.circles.get(id);
      return n === undefined ? undefined : n === -1 ? '.' : encodeNumber16(n === 0 ? zero : n);
    }), 'n');
    return 'https://puzz.link/p?loopsp/' + b.w + '/' + b.h + '/' + body;
  }
  if (pid === 'yajisoko') {
    const hints = boxClues(b, problem);
    requireInput(hints);
    if (hints.walls.size) throw new UnsupportedSolverInput('manualBoxes');
    const body = sequence(b.rows.flat().map(id => {
      if (hints.boxes.has(id)) return '.';
      const clue = hints.arrows.get(id);
      if (!clue) return;
      const [direction, n] = clue;
      // An unspecified direction in this SDK imposes no count. For
      // mandatory coverage, no ray can contain this many destinations.
      if (n === -1) return 'a';
      const limit = Math.max(b.h,b.w);
      const encoded = 10 + direction + 5 * (n === -2 ? limit : Math.min(n,limit));
      requireInput(encoded <= 4095);
      return encodeNumber16(encoded);
    }));
    return 'https://puzz.link/p?yajisoko/' + b.w + '/' + b.h + '/' + body;
  }
  if (pid === 'firefly' || pid === 'hebiichigo') {
    const clues = directedClues(pid, b, problem);
    requireInput(clues);
    const marks = [...clues.values()];
    if (pid === 'firefly' && (!marks.length || marks.some(([direction]) => !direction)))
      throw new UnsupportedSolverInput('manualFirefly');
    // The SDK also allows an entirely empty answer on a board with no
    // printed numbers. Keep the stricter number-existence check for play.
    if (pid === 'hebiichigo' && !marks.some(([, value]) => value !== -1))
      throw new UnsupportedSolverInput('manualHebi');
    const body = sequence(b.rows.flat().map(id => {
      const clue = clues.get(id);
      return clue && encodeArrow(clue);
    }), 'a');
    return 'https://puzz.link/p?' + (pid === 'firefly' ? pid : 'hebi') + '/' + b.w + '/' + b.h + '/' + body;
  }
  if (hasCirclePaths(pid)) {
    const labels = circleClues(pid, b, problem);
    requireInput(labels);
    if (pid === 'timebomb' && !countdown(b, labels)) throw new UnsupportedSolverInput('manualBomb');
    const body = sequence(b.rows.flat().map(id => {
      const n = labels.get(id);
      if (n === undefined) return undefined;
      if (pid === 'coffeemilk') return n === 3 ? '.' : String(n);
      return n === -1 ? '.' : encodeNumber16(n);
    }), pid === 'coffeemilk' ? 'a' : 'g');
    if (pid === 'armyants') {
      requireInput(loopWalls({ grid, puzzle: { problem, answer: createEmptyElements() }, topology: null, referenceMode: 'grid' }));
      return 'https://puzz.link/p?armyants/' + b.w + '/' + b.h + '/' + encodeBordersFromWalls(grid, problem).borderData + body;
    }
    return 'https://puzz.link/p?' + pid + '/' + b.w + '/' + b.h + '/' + body;
  }
  const tile = tileById.get(pid);
  if (tile) {
    const hints = tileClues(tile.kind, { grid, puzzle: { problem, answer: createEmptyElements() }, topology: null, referenceMode: 'grid' }, b);
    requireInput(hints);
    const data = hints.vertices ?? b.rows.flat().map(id => hints.given.get(id));
    return 'https://puzz.link/p?' + pid + '/' + b.w + '/' + b.h + '/' +
      sequence(data.map(n => n == null ? undefined : n === -1 ? '.' : encodeNumber16(n)));
  }
  const terrain = terrainById.get(pid);
  if (terrain) return terrainUrl(terrain, b, grid, problem);
  const loop = roomLoopById.get(pid);
  if (loop) return roomLoopUrl(loop, b, grid, problem);
  const division = divisionById.get(pid);
  if (division) return divisionUrl(division, b, grid, problem);
  const entry = entryById.get(pid);
  if (entry) return entryUrl(entry, b, grid, problem);
  const coloring = coloringById.get(pid);
  if (coloring) return coloringUrl(coloring, b, grid, problem);
  checkLayers(pid, b, grid, problem);
  const labels = cellLabels(b, problem);
  requireInput(labels);
  checkLabels(pid, labels, b);
  if (numberedLineById.has(pid)) {
    // In Key West an unnumbered island uses an empty SDK slot. A period
    // is not an unknown degree in solver-kit 1.15.
    requireInput(plainCellNumbers(problem, 'problem') && labels.size === Object.keys(problem.numbers).length);
    const prefix = pid === 'litherslink' ? 'lither' : pid;
    const body = sequence(b.rows.flat().map(id => {
      const text = labels.get(id);
      return text === undefined ? undefined : text === '?' ? '.' : encodeNumber16(Number(text));
    }));
    return 'https://puzz.link/p?' + prefix + '/' + b.w + '/' + b.h + '/' + body;
  }
  const type = existing.get(pid);
  if (type) {
    if (pid === 'simpleloop' || pid === 'lightup') {
      const black = blackCells(b, problem);
      requireInput(black);
      const surfaces = Object.fromEntries(Object.entries(problem.surfaces)
        .map(([key, s]) => [key, black.has(s.cellId) ? { ...s, color: '#000000' } : s]));
      const numbers = { ...problem.numbers };
      for (const [key, n] of Object.entries(numbers)) if (n.value === '?') {
        if (!black.has(n.cellId)) {
          const id = 'sdk-wall-' + key;
          requireInput(!Object.hasOwn(surfaces, id));
          surfaces[id] = { id, cellId: n.cellId, layer: 'problem', color: '#000000' };
        }
        delete numbers[key];
      }
      return generatePuzzlinkUrl(type, grid, { ...problem, surfaces, numbers });
    }
    return generatePuzzlinkUrl(type, grid, problem);
  }
  const prefix = 'https://puzz.link/p?' + (pid === 'hashikake' ? 'hashi' : pid) + '/' + b.w + '/' + b.h + '/';
  if (pid === 'kakuro') return prefix + kakuro(b, problem);
  if (pid === 'nonogram') return prefix + nonogram(b, problem);
  const cells = b.rows.flat();
  if (pid === 'sudoku') {
    const data = encodeSudokuData(b.h, b.w, cells.map(id => Number(labels.get(id) ?? 0)));
    requireInput(data);
    return prefix + data;
  }
  if (pid === 'tapa') {
    const clues = ringClues(b, labels, problem);
    requireInput(clues);
    return prefix + sequence(cells.map(id => {
      const runs = clues.get(id);
      return runs && tapaToken(runs);
    }));
  }
  return prefix + sequence(cells.map(id => {
    const text = labels.get(id);
    if (pid === 'hitori') return text === undefined ? '.' : Number(text).toString(36);
    if (text === undefined) return undefined;
    return encodeNumber16(text === '?' || text === '○' ? -2 : Number(text));
  }));
}

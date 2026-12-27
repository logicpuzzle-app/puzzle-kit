import { pencilTips } from '../constraints/helpers/pencilMarks';
import { roomArrows, sdkArrows } from '../constraints/helpers/roomDirections';
import { castleClues } from '../constraints/helpers/wallPipes';
import { isArrowPuzzle, type ArrowPuzzle } from '../constraints/schemas/arrowClues';
import { antArrivals } from '../constraints/validators/lines';
import { roomLoopLayout } from '../constraints/helpers/roomLoopLayout';
import { slalomCourse } from '../constraints/helpers/slalom';
import { countdown } from '../algorithms/countdown';
import { circleClues } from '../constraints/helpers/circlePaths';
import { tileById } from '../constraints/schemas/tilePuzzles';
import { tileClues } from '../constraints/helpers/tileClues';
import { answerTile } from '../constraints/helpers/answerTiles';
import { numberedLineById } from '../constraints/schemas/numberedLines';
import { terrainById } from '../constraints/schemas/terrainLoops';
import { terrainLayout } from '../constraints/helpers/terrainLayout';
import { fireBends } from '../constraints/validators/terrain';
import type { FireBend } from '../constraints/validators/projection';
import { roomLoopById } from '../constraints/schemas/roomLoops';
import { neighborCounts } from '../algorithms/slots';
import { circleClue } from '../utils/circleClues';
import { pairedSigns, signNames } from '../constraints/helpers/roomSigns';
import { jointLayout } from '../constraints/helpers/kouchoku';
import { pair, PairSet } from '../utils/endpointPairs';
import { blockEntry, entryById, sparseEntry } from '../constraints/schemas/numberEntries';
import { entryClues, entryMax } from '../constraints/helpers/entryClues';
import { divisionLayout } from '../constraints/helpers/divisionLayout';
import { divisionById } from '../constraints/schemas/divisions';
import { lattice } from '../constraints/helpers/lattice';
import { coloringById, fillGivenWhite } from '../constraints/schemas/coloring';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { runDataDrivenValidation } from '../constraints/validators';
import { createEmptyElements } from '../store/slices/elements/state';
import type { GridConfig, PuzzleElements } from '../types';
import { solverSlots } from './gridSlots';
import type { SolveResult } from './types';

type ToVertex = { kind: 'lineTo'; destX: number; destY: number; data?: never };
type Item = { x: number; y: number; color: string; item: string | ToVertex | { kind: string; data: string } };
type Board = { width: number; height: number; data: Item[] };
type XY = [number, number];
interface Raw {
  cols?: number; rows?: number;
  blacks?: XY[]; lamps?: XY[]; hlines?: XY[]; vlines?: XY[];
  size?: number; solution?: number[];
  answer?: { width: number; height: number; links: number[] };
  board?: Board;
  fallback?: { board: Board };
}
export interface KitResult {
  kind: string;
  engine: 'kit' | 'cspuz' | 'cspuz-fallback' | 'numlin';
  status: 'ok' | 'invalid' | 'unsupported' | 'error' | 'aborted';
  solutions: '0' | '1' | '2+' | '?' | null;
  answerKind: 'full' | 'common' | 'example' | null;
  elapsedMs: number;
  raw: Raw;
}

export class InvalidSolverOutput extends Error {
  constructor() { super('Invalid answer returned by solver-kit.'); }
}
function requireAnswer(value: unknown): asserts value {
  if (!value) throw new InvalidSolverOutput();
}

const shadePids = new Set(['nurikabe', 'heyawake', 'yajilin', 'ayeheya', 'akichi', 'lits',
  'norinori', 'cbanana', 'nurimisaki', 'hitori', 'nonogram', 'tapa', 'yajilin-regions', 'koburin', ...coloringById.keys()]);
const digitPids = new Set(['sudoku', 'simplegako', 'nanro', 'fillomino', 'kakuro', ...entryById.keys()]);
// These SDK boards report a positive mark or a dot at each playable
// position except for printed sites omitted by the SDK for that format.
const placementMarks = new Map([
  ['starbattle', 'filledCircle'], ['isowatari', 'block'], ['aquarium', 'fill'],
  ['snake', 'block'], ['coral', 'block'], ['cts', 'block'], ['tents', 'triangle'],
  ['battleship', 'block'], ['statuepark', 'block'], ['evolmino', 'square'], ['sansaroad', 'fill'], ['nothree', 'block'], ['tetrochaink', 'fill'], ['tetrochain', 'block'],
  ['yajikazu', 'block'], ['guidearrow', 'fill'], ['nurimaze', 'fill'],
]);
const pathPids = new Set(['curvedata', 'kurarin', 'yajisoko', 'slalom', 'balloon', 'pencils', 'shugaku', 'bdwalk', 'herugolf', 'castle', 'loopsp', 'firefly', 'armyants', 'timebomb', 'coffeemilk', 'mintonette', 'keywest', 'nuriloop', 'mashu', 'yajilin', 'simpleloop', 'numlin', 'hashikake', ...roomLoopById.keys(), ...terrainById.keys()]);

// The SDK explicitly marks each interior side between playable cells as a
// wall or a cross. Keep this set local to the request, including its margins.
function divisionTargets(pid: string, grid: GridConfig, problem: PuzzleElements) {
  const kind = divisionById.get(pid)?.clue;
  if (!kind) return;
  const ctx = { grid, puzzle: { problem, answer: createEmptyElements() }, topology: null, referenceMode: 'grid' as const };
  const layout = divisionLayout(ctx, kind);
  requireAnswer(layout && !(kind === 'sign' && [...layout.hints.labels.values()].includes(-1)));
  // In La Paz the SDK omits already white numbered cells, and marks every
  // other cell and every interior side in a full answer.
  const pending = kind === 'domino' ?
    new Set([...layout.board.cells.keys()].filter(id => !layout.hints.labels.has(id))) : undefined;
  // solver-kit 1.15 draws each Sendai province edge twice in black.
  // Consume both print passes independently of the green city boundaries.
  const reprint = kind === 'cities' ? new Set(layout.fixed) : undefined;
  return { open: layout.allowed, fixed: layout.fixed, reprint, mask: layout.mask, pending };
}

function entryTargets(pid: string, grid: GridConfig, problem: PuzzleElements) {
  const kind = entryById.get(pid)?.clue;
  if (!kind) return;
  const ctx = { grid, puzzle: { problem, answer: createEmptyElements() }, topology: null, referenceMode: 'grid' as const };
  const b = lattice(ctx);
  const hints = b && entryClues(kind, ctx, b);
  requireAnswer(b && hints);
  if (kind === 'signs') requireAnswer(![...hints.given.values()].includes(-1));
  const pending = new Set([...b.cells.keys()].filter(id => !hints.blocked.has(id) && (hints.given.get(id) ?? 0) <= 0));
  const occupied = kind === 'degree' ? new Map(Array.from(hints.given.keys(), id => [id, true])) : undefined;
  return { ...hints, b, occupied, pending, kind, max: entryMax(kind, b.h, b.w, problem) };
}

// Project the locations intentionally omitted by solver-kit from the
// supplied problem. A missing report elsewhere is not a negative answer.
function terrainTargets(pid: string, grid: GridConfig, problem: PuzzleElements) {
  const preset = terrainById.get(pid);
  if (!preset && pid !== 'castle' && pid !== 'slalom' && pid !== 'railpool') return;
  const ctx = { grid, puzzle: { problem, answer: createEmptyElements() }, topology: null, referenceMode: 'grid' as const };
  const b = lattice(ctx);
  if (pid === 'railpool') {
    const hints = b && roomLoopLayout(ctx, 'rail', b);
    requireAnswer(b && hints);
    const skip = new Set<number>();
    b.rows.forEach((row,r) => row.forEach((id,c) => {
      if (hints.unused.has(id)) skip.add((2*r+1)*(2*b.w+1)+2*c+1);
    }));
    return { skip, walls: new Set<number>(), fire: undefined };
  }
  if (pid === 'slalom') {
    const course = b && slalomCourse(b, problem);
    requireAnswer(b && course);
    const skip = new Set<number>();
    course.cells.forEach((c, i) => {
      if (c === 'wall') skip.add((2 * Math.floor(i/b.w) + 1) * (2*b.w + 1) + 2*(i%b.w) + 1);
    });
    return { skip, walls: new Set<number>(), fire: undefined };
  }
  if (pid === 'castle') {
    const walls = b && castleClues(b, problem);
    requireAnswer(b && walls);
    const skip = new Set<number>();
    b.rows.forEach((row,r) => row.forEach((id,c) => {
      if (walls.has(id)) skip.add((2*r+1)*(2*b.w+1)+2*c+1);
    }));
    return { skip, walls: new Set<number>(), fire: undefined };
  }
  const hints = b && preset && terrainLayout(ctx, preset.pid, b);
  requireAnswer(b && hints);
  const stride = 2 * b.w + 1;
  const slots = new Map<string, number>();
  const skip = new Set<number>(), walls = new Set<number>();
  b.rows.forEach((row, r) => row.forEach((id, c) => {
    const key = (2 * r + 1) * stride + 2 * c + 1;
    slots.set(id, key);
    if (pid === 'koburin' && hints.labels.has(id) || pid === 'ringring' && hints.marks.has(id)) skip.add(key);
  }));
  for (const [a, c] of hints.sides) {
    const left = slots.get(a), right = slots.get(c);
    requireAnswer(left !== undefined && right !== undefined);
    walls.add((left + right) / 2);
  }
  const fire = pid === 'firewalk' ? {
    cells: new Map(Array.from(hints.marks, id => [slots.get(id)!, id])),
    bends: (answer: PuzzleElements) => fireBends({ ...ctx, puzzle: { problem, answer } }),
  } : undefined;
  return { skip, walls, fire };
}

// The IDs allocated here name answer annotations only. Every board reference
// comes from the current request's Grid slots, including margin-adjusted edges.
const diagonalItems = new Map([['backslash', 1], ['slash', 2], ['dot', 0]]);
const triangleItems = new Map([['aboloUpperLeft', 1], ['aboloUpperRight', 2],
  ['aboloLowerRight', 3], ['aboloLowerLeft', 4], ['dot', 0]]);

function tileTargets(pid: string, grid: GridConfig, problem: PuzzleElements) {
  const kind = tileById.get(pid)?.kind;
  if (!kind) return;
  const ctx = { grid, puzzle: { problem, answer: createEmptyElements() }, topology: null, referenceMode: 'grid' as const };
  const b = lattice(ctx);
  const hints = b && tileClues(kind, ctx, b);
  requireAnswer(b && hints);
  const pending = new Set([...b.cells.keys()].filter(id => !hints.given.has(id)));
  return { pending, kind, items: kind === 'shakashaka' ? triangleItems : diagonalItems };
}

function writer(pid: string, grid: GridConfig, problem: PuzzleElements) {
  const slots = solverSlots(grid);
  const targets = entryTargets(pid, grid, problem);
  const tiles = tileTargets(pid, grid, problem);
  const dividers = divisionTargets(pid, grid, problem);
  const terrain = terrainTargets(pid, grid, problem);
  const answer = createEmptyElements();
  const givens = new Map(Object.values(problem.numbers).map(n => [n.cellId, n.value]));
  const clue = coloringById.get(pid)?.clue;
  const givenWhite = fillGivenWhite(clue);
  const tones = clue === 'dual' ? new Map(Object.values(problem.numbers).map(n => [n.cellId, n.clueShade])) : undefined;
  const circles = new Map(Object.values(problem.symbols).map(s => [s.cellId, circleClue(s.symbolType)]));
  const omitted = new Set<string>();
  if (clue === 'arrowWhite') for (const id of givens.keys()) omitted.add(id);
  for (const s of Object.values(problem.symbols)) {
    if (clue === 'fleet' || clue === 'park' || clue === 'growth' || clue === 'camps' || clue === 'shoals' || clue === 'guide' ||
        (clue === 'roadMajority' && s.pointType === 'cell') ||
        (clue === 'majority' && s.pointType === 'cell' && s.symbolType === 'circle')) omitted.add(s.cellId);
  }
  const seen = new Set<string>();
  const record = (key: string) => {
    requireAnswer(!seen.has(key));
    seen.add(key);
    return 'sdk-answer-' + seen.size;
  };
  function mark(r: number, c: number, type: 'lamp' | 'shade' | 'number' | 'white' | 'checkWhite' | 'blank' | 'tile', digit?: number) {
    requireAnswer(Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < grid.rows && c >= 0 && c < grid.cols);
    const cellId = slots.cell(r, c);
    requireAnswer(!omitted.has(cellId));
    const id = record('cell/' + r + '/' + c);
    if (dividers?.pending) {
      requireAnswer(dividers.pending.delete(cellId) && (type === 'shade' || type === 'checkWhite' || type === 'white'));
      if (type !== 'checkWhite') answer.surfaces[id] = { id, cellId, layer: 'answer', color: '#000000',
        ...(type === 'white' && { displayMode: 'dot' as const }) };
      return;
    }
    if (pid === 'keywest' || pid === 'armyants' || pid === 'hebiichigo') {
      requireAnswer(type === 'number' && digit !== undefined && Number.isInteger(digit) && !givens.has(cellId) &&
        (pid === 'hebiichigo' ? digit >= 1 && digit <= 5 : pid === 'armyants' ? digit >= 1 && digit <= 4095 : digit >= 0 && digit <= 4));
      answer.numbers[id] = { id, cellId, position: 'center', size: 'large', value: String(digit),
        layer: 'answer', color: '#008000' };
      return;
    }
    if (tiles) {
      requireAnswer(type === 'tile' && digit !== undefined && tiles.pending.delete(cellId));
      const tile = answerTile(tiles.kind, digit);
      requireAnswer(tile);
      answer.symbols[id] = { id, layer: 'answer', cellId, pointType: 'cell', symbolType: tile.symbol,
        rotation: 0, size: 'large', color: '#00a000' };
      return;
    }
    if (targets) {
      requireAnswer(!targets.blocked.has(cellId));
      const writable = targets.pending.delete(cellId);
      if (targets.kind === 'signs' || targets.kind === 'directions' || targets.kind === 'sums') requireAnswer(writable);
      targets.occupied?.set(cellId, type === 'number');
      if (type === 'shade') {
        requireAnswer(blockEntry(targets.kind) && !targets.given.has(cellId));
        answer.surfaces[id] = { id, cellId, color: '#000000', layer: 'answer' };
        return;
      }
      if (type === 'blank') {
        requireAnswer(sparseEntry(targets.kind) && !targets.given.has(cellId));
        answer.surfaces[id] = { id, cellId, color: '#000000', layer: 'answer', displayMode: 'dot' };
        return;
      }
      requireAnswer(type === 'number' && digit && digit <= targets.max);
    }
    if (clue === 'snake' && circles.has(cellId)) {
      requireAnswer(type === 'shade');
      return;
    }
    if (clue === 'maze' && circles.has(cellId)) {
      // solver-kit reports these fixed white marks too. Count them for
      // coverage without inserting an answer dot over the printed clue.
      requireAnswer(type === 'white' || type === 'checkWhite');
      return;
    }
    if (tones?.has(cellId)) {
      requireAnswer(type === 'shade' ? tones.get(cellId) === 'black' :
        (type === 'white' || type === 'checkWhite') && tones.get(cellId) === 'white');
      return;
    }
    if (type === 'white' || type === 'checkWhite') {
      requireAnswer(clue && !(clue === 'island' && givens.has(cellId)));
      if (clue === 'dots' && circles.has(cellId)) {
        requireAnswer(circles.get(cellId) === 'white');
        return;
      }
      if (type === 'checkWhite' || givenWhite && givens.has(cellId)) return;
      answer.surfaces[id] = { id, cellId, color: '#000000', layer: 'answer', displayMode: 'dot' };
    } else if (type === 'shade') {
      requireAnswer(shadePids.has(pid) && !(givenWhite && givens.has(cellId)));
      if (clue === 'island' && givens.has(cellId)) return;
      if (clue === 'dots' && circles.has(cellId)) {
        requireAnswer(circles.get(cellId) === 'black');
        return;
      }
      answer.surfaces[id] = { id, cellId, color: '#000000', layer: 'answer' };
    } else if (type === 'lamp') {
      requireAnswer(pid === 'lightup');
      answer.symbols[id] = { id, cellId, pointType: 'cell', symbolType: 'circle', size: 'large',
        layer: 'answer', rotation: 0, color: '#008000' };
    } else {
      requireAnswer(digitPids.has(pid) && digit && Number.isSafeInteger(digit) && digit > 0);
      const value = targets?.kind === 'directions' ? roomArrows[digit - 1] :
        targets?.kind === 'signs' ? pairedSigns[digit - 1] :
        targets?.letters ? targets.letters[digit - 1] : String(digit);
      const given = givens.get(cellId);
      if (given !== undefined && given !== '?') {
        requireAnswer(given === value);
        return;
      }
      answer.numbers[id] = { id, cellId, position: 'center', size: 'large', value,
        layer: 'answer', color: '#008000' };
    }
  }
  function line(r: number, c: number, horizontal: boolean, double = false, reverse = false) {
    requireAnswer(Number.isInteger(r) && Number.isInteger(c));
    const axis = horizontal ? 'h' : 'v';
    const id = record(axis + '/' + r + '/' + c);
    const nextRow = r + Number(!horizontal), nextCol = c + Number(horizontal);
    const point = pathPids.has(pid) ? 'cell' : 'vertex';
    const wall = !!dividers || pid === 'shikaku' || pid === 'fillomino';
    requireAnswer(point === 'cell' || wall || pid === 'slither' || pid === 'litherslink');
    requireAnswer(!double || pid === 'hashikake');
    const start = slots[point](r, c), end = slots[point](nextRow, nextCol);
    answer.lines[id] = {
      id, layer: 'answer', lineTarget: point === 'cell' ? 'cell' : wall ? 'wall' : 'edge',
      fromType: point, toType: point, from: reverse ? end : start, to: reverse ? start : end,
      ...(point === 'vertex' && { edgeId: slots.edge(axis, r, c) }),
      style: double ? 'double' : 'solid', thickness: wall ? 'thick' : 'normal', color: '#008000',
    };
  }
  function pencilTip(r: number, c: number, symbolType: string) {
    const cellId = slots.cell(r, c);
    requireAnswer(!givens.has(cellId) && !circles.has(cellId));
    const id = record('cell/' + r + '/' + c);
    answer.symbols[id] = { id, cellId, pointType: 'cell', layer: 'answer', symbolType,
      size: 'large', rotation: 0, color: '#008000' };
  }
  function outline(r: number, c: number, horizontal: boolean) {
    const axis = horizontal ? 'h' : 'v';
    const id = record('wall/' + axis + '/' + r + '/' + c);
    answer.lines[id] = { id, layer: 'answer', lineTarget: 'edge', fromType: 'vertex', toType: 'vertex',
      from: slots.vertex(r, c), to: slots.vertex(r + Number(!horizontal), c + Number(horizontal)),
      edgeId: slots.edge(axis, r, c), style: 'solid', thickness: 'normal', color: '#008000' };
  }
  function divider(r: number, c: number, horizontal: boolean, wall: boolean, given: boolean) {
    const edge = slots.edge(horizontal ? 'h' : 'v', r, c);
    if (given) {
      requireAnswer(wall && (dividers?.fixed.delete(edge) || dividers?.reprint?.delete(edge)));
      return; // Already printed in the problem, never add a second stroke.
    }
    if (dividers?.mask.has(edge)) {
      requireAnswer(dividers.mask.get(edge) === wall);
      dividers.mask.delete(edge);
      return;
    }
    requireAnswer(dividers?.open.delete(edge));
    if (wall) line(r, c, horizontal);
  }
  function checkCoverage() {
    if (tiles) requireAnswer(tiles.pending.size === 0);
    if (dividers?.pending) requireAnswer(!dividers.pending.size);
    if (dividers) requireAnswer(dividers.open.size === 0 && dividers.fixed.size === 0 && !dividers.reprint?.size && !dividers.mask.size);
    if (clue !== 'bareRooms' && !placementMarks.has(pid)) return;
    requireAnswer(seen.size + omitted.size === grid.rows * grid.cols);
  }
  return { answer, mark, line, pencilTip, outline, terrain, tiles, givenCount: givens.size, divider: dividers && divider, targets, checkCoverage, hasMarks: () =>
    [answer.numbers, answer.symbols, answer.surfaces, answer.lines].some(records => Object.keys(records).length > 0) };
}
type Writer = ReturnType<typeof writer>;

// Check the public SDK's doubled grid coordinates before projecting any
// line. Green crosses are explicit negative edge reports. Skip exactly
// printed walls and sides incident to blocked or shaded cells.
const sdkBends = new Map<string, FireBend>([
  ['firewalkCellUl', 'ul'], ['firewalkCellUr', 'ur'], ['firewalkCellDl', 'dl'], ['firewalkCellDr', 'dr'],
  ['firewalkCellUlDr', 'ulDr'], ['firewalkCellUrDl', 'urDl'],
]);

function drawCellLoop(board: Board, shaded: boolean | 'fill', { mark, line, terrain, answer }: Writer, complete: boolean) {
  const fire = terrain?.fire;
  const bends = new Map<string, FireBend>();
  const stride = 2 * board.width + 1;
  const sites = new Set<number>(), blocked = new Set(terrain?.skip);
  for (const { x, y, item, color } of board.data) {
    if (color !== 'green') continue;
    const key = y * stride + x;
    requireAnswer(!terrain?.walls.has(key) && !terrain?.skip.has(key));
    requireAnswer(Number.isInteger(x) && Number.isInteger(y) &&
      x > 0 && y > 0 && x < 2 * board.width && y < 2 * board.height && !sites.has(key));
    sites.add(key);
    const r = Math.floor(y / 2), c = Math.floor(x / 2);
    if (x % 2 && y % 2) {
      if (fire) {
        const id = fire.cells.get(key);
        requireAnswer(id !== undefined && typeof item === 'string');
        if (!complete && item === 'firewalkCellUnknown') continue;
        const bend = sdkBends.get(item);
        requireAnswer(bend);
        bends.set(id, bend);
        continue;
      }
      const ink = shaded === 'fill' ? 'fill' : 'block';
      requireAnswer(shaded && (item === ink || item === 'dot'));
      if (item === ink) {
        blocked.add(key);
        mark(r, c, 'shade');
      }
    } else {
      requireAnswer(x % 2 !== y % 2 && (item === 'line' || item === 'cross'));
      if (item === 'line') line(r - Number(y % 2 === 0), c - Number(x % 2 === 0), x % 2 === 0);
    }
  }
  for (let y = 1; y < board.height * 2; y += 2) for (let x = 1; x < board.width * 2; x += 2) {
    const cell = y * stride + x;
    if (complete && shaded && !terrain?.skip.has(cell)) requireAnswer(sites.has(cell));
    const side = (step: number) => {
      const omitted = blocked.has(cell) || blocked.has(cell + step * 2) || terrain?.walls.has(cell + step);
      if (complete || omitted) requireAnswer(sites.has(cell + step) === !omitted);
    };
    if (x + 2 < board.width * 2) side(1);
    if (y + 2 < board.height * 2) side(stride);
  }
  if (fire) {
    // A common answer may leave unconfirmed sides and bends unknown.
    // Never construct missing lines from bend icons.
    const expected = fire.bends(answer);
    requireAnswer(expected && (!complete || expected.size === bends.size));
    for (const [id, bend] of bends) requireAnswer(expected.get(id) === bend);
  }
}

function drawBoard(board: Board, pid: string, grid: GridConfig, { mark, line, divider, hasMarks, targets, tiles, checkCoverage }: Writer, complete: boolean) {
  // The SDK includes perimeter clues on two or four sides for these formats.
  const rim = pid === 'skyscrapers' || pid === 'easyasabc' ? 2 : ['battleship', 'doppelblock', 'kakuro', 'snake', 'aquarium', 'tents'].includes(pid) ? 1 : 0;
  const offset = Number(rim > 0);
  requireAnswer(board.height === grid.rows + rim && board.width === grid.cols + rim && Array.isArray(board.data));
  const whites: XY[] = [];
  const placement = placementMarks.get(pid);
  const bareRooms = coloringById.get(pid)?.clue === 'bareRooms';
  const pairs = new Set<string>();
  const doubled = new Set<number>();
  const questions = new Map<string, XY>();
  for (const { x, y, color, item } of board.data) {
    // The public SDK draws the original black '?' over a required Sukoro
    // cell. Its occupancy is explicit, but the number is a display label.
    const required = complete && targets?.kind === 'degree' && color === 'black' &&
      typeof item === 'object' && item.kind === 'text' && item.data === '?';
    const fixed = divider && color === 'black' && (typeof item === 'string' ? item : item.kind) === 'boldWall';
    if (color !== 'green' && !required && !fixed) continue; // Printed clues and grid.
    requireAnswer(Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 &&
      x <= 2 * board.width && y <= 2 * board.height);
    const r = Math.floor(y / 2) - offset, c = Math.floor(x / 2) - offset;
    const kind = typeof item === 'string' ? item : item.kind;
    if (pid === 'battleship' || pid === 'statuepark') requireAnswer(item === 'block' || item === 'dot');
    if (pid === 'evolmino') requireAnswer(item === 'square' || item === 'dot');
    if (pid === 'nurimaze' || pid === 'sansaroad') requireAnswer(item === 'fill' || item === 'dot');
    if (bareRooms || pid === 'cts') requireAnswer(item === 'block' || item === 'dot');
    if (tiles) {
      requireAnswer(x % 2 && y % 2 && typeof item === 'string');
      const value = tiles.items.get(item);
      requireAnswer(value !== undefined);
      mark(r, c, 'tile', value);
      continue;
    }
    if (divider && pid === 'lapaz' && x % 2 && y % 2) {
      requireAnswer(item === 'block' || item === 'dot');
      mark(r, c, item === 'block' ? 'shade' : complete ? 'checkWhite' : 'white');
      continue;
    }
    if (divider) {
      requireAnswer((!['lapaz', 'dbchoco', 'sendai'].includes(pid) || typeof item === 'string') && x % 2 !== y % 2 && x > 0 && y > 0 && x < 2 * board.width && y < 2 * board.height &&
        (kind === 'boldWall' || kind === 'cross'));
      divider(r, c, y % 2 === 0, kind === 'boldWall', !!fixed);
      continue;
    }
    if (required) {
      const id = targets.b.cell(r, c)?.id;
      requireAnswer(x % 2 && y % 2 && id !== undefined && targets.given.get(id) === -1 && !questions.has(id));
      questions.set(id, [r, c]);
      continue;
    }
    if (targets) {
      requireAnswer(x % 2 && y % 2);
      if (targets.kind === 'directions') {
        const index = sdkArrows.findIndex(arrow => arrow === item);
        requireAnswer(index >= 0);
        mark(r, c, 'number', index + 1);
        continue;
      }
      if (targets.kind === 'signs') {
        const sign = signNames.findIndex(name => name === item);
        requireAnswer(sign >= 0 && sign < pairedSigns.length);
        mark(r, c, 'number', sign + 1);
        continue;
      }
      if (blockEntry(targets.kind) && kind === 'block') {
        mark(r, c, 'shade');
        continue;
      }
      if (targets.letters && kind === 'text') {
        requireAnswer(typeof item === 'object' && typeof item.data === 'string' &&
          item.data.length === 1 && targets.letters.includes(item.data));
        mark(r, c, 'number', targets.letters.indexOf(item.data) + 1);
        continue;
      }
      requireAnswer(kind === 'text' || kind === 'dot');
      if (kind === 'dot') {
        mark(r, c, 'blank');
        continue;
      }
    }
    if (coloringById.has(pid) && (kind === 'dot' || kind === 'circle' && pid === 'yinyang')) {
      requireAnswer(x % 2 && y % 2);
      whites.push([r, c]);
      continue;
    }
    if (pid === 'tents' && (kind === 'line' || kind === 'cross')) {
      // The public SDK also draws its pairing on interior edges.
      // Only the tent positions are part of this puzzle's answer.
      const key = x + '/' + y;
      requireAnswer(!pairs.has(key));
      pairs.add(key);
      requireAnswer(x % 2 !== y % 2 && c >= 0 && c < grid.cols && r >= 0 && r < grid.rows &&
        (x % 2 === 0 ? c > 0 : r > 0));
      continue;
    }
    if (placement) {
      requireAnswer(kind === placement && x % 2 && y % 2);
      if (pid === 'tetrochain') {
        // SDK 1.15 draws exactly two coincident blocks at a dark site
        // in Tetrochain Y. All other marks still occur once.
        const slot = r * grid.cols + c;
        if (doubled.delete(slot)) continue;
        doubled.add(slot);
      }
      mark(r, c, 'shade');
      continue;
    }
    if (kind === 'cross' || kind === 'dot') continue;
    if (kind === 'line' || kind === 'doubleLine') {
      requireAnswer(pathPids.has(pid) && x % 2 !== y % 2);
      line(r - Number(y % 2 === 0), c - Number(x % 2 === 0), x % 2 === 0, kind === 'doubleLine');
    } else if (kind === 'boldWall' || kind === 'wall') {
      requireAnswer(['slither', 'fillomino', 'shikaku'].includes(pid) && x % 2 !== y % 2);
      line(r, c, y % 2 === 0);
    } else {
      requireAnswer(x % 2 && y % 2);
      if (kind === 'filledCircle' && (pid === 'minesweeper' || pid === 'yinyang')) mark(r, c, 'shade');
      else if (kind === 'circle') mark(r, c, 'lamp');
      else if (kind === 'block' || kind === 'fill') mark(r, c, 'shade');
      else {
        requireAnswer(typeof item === 'object' && kind === 'text' && typeof item.data === 'string' && /^[1-9]\d*$/.test(item.data));
        mark(r, c, 'number', Number(item.data));
      }
    }
  }
  if (complete && targets) {
    // Format labels only after every position is accounted for in one
    // unique SDK answer. Missing reports are never treated as blank.
    requireAnswer(targets.pending.size === questions.size);
    if (questions.size) {
      const counts = targets.occupied && neighborCounts(targets.b, targets.occupied);
      requireAnswer(counts);
      for (const [id, [r, c]] of questions) {
        requireAnswer(targets.pending.has(id));
        mark(r, c, 'number', counts.get(id));
      }
    }
    requireAnswer(targets.pending.size === 0);
  }
  // A complete board can consist of the givens and only white answers.
  // Keep those confirmed dots so it remains distinguishable from a blank attempt.
  const showWhite = complete && !hasMarks();
  for (const [r, c] of whites) mark(r, c, showWhite ? 'white' : 'checkWhite');
  requireAnswer(!doubled.size);
  if (complete) checkCoverage();
}

function drawLinks(data: Raw['answer'], grid: GridConfig, { line }: Writer) {
  requireAnswer(data && data.width === grid.cols && data.height === grid.rows &&
    data.links.length === grid.rows * grid.cols);
  // Numlin's mask order is north, east, south, west. Require both halves.
  for (const [i, mask] of data.links.entries()) {
    const r = Math.floor(i / grid.cols), c = i % grid.cols;
    requireAnswer(Number.isInteger(mask) && mask >= 0 && mask <= 15);
    requireAnswer(Boolean(mask & 1) === (r > 0 && !!(data.links[i - grid.cols] & 4)));
    requireAnswer(Boolean(mask & 8) === (c > 0 && !!(data.links[i - 1] & 2)));
    if (mask & 2) line(r, c, true);
    if (mask & 4) line(r, c, false);
  }
}

// Each side has exactly one positive stroke or explicit cross in a full
// answer. The two edge lattices have opposite parity and different rims.
// Firefly uses even coordinates for centers, with a bold wall between
// them. Hebi-Ichigo reports numbers or blank dots at odd centers.
function drawArrows(board: Board, pid: Exclude<ArrowPuzzle, 'castle' | 'yajisoko'>, grid: GridConfig, problem: PuzzleElements, out: Writer, full: boolean) {
  const { width: w, height: h } = board;
  const sites = new Set<number>();
  const slots = solverSlots(grid);
  const walls = new Set(Object.values(problem.numbers).map(n => n.cellId));
  requireAnswer(walls.size === Object.keys(problem.numbers).length);
  for (const { x, y, item, color } of board.data) {
    if (color !== 'green') continue;
    requireAnswer(Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < 2*w && y >= 0 && y < 2*h);
    const key = y*2*w+x;
    requireAnswer(!sites.has(key));
    sites.add(key);
    const r = Math.floor(y/2), c = Math.floor(x/2);
    if (pid === 'firefly') {
      requireAnswer(x < 2*w-1 && y < 2*h-1 && x % 2 !== y % 2);
      if (item === 'cross') continue;
      requireAnswer(item === 'boldWall');
      out.line(r,c,x % 2 === 1);
    } else {
      requireAnswer(x % 2 && y % 2 && !walls.has(slots.cell(r,c)));
      if (item === 'dot') continue;
      requireAnswer(typeof item === 'object' && item?.kind === 'text' &&
        typeof item.data === 'string' && /^[1-5]$/.test(item.data));
      out.mark(r,c,'number',Number(item.data));
    }
  }
  if (full) requireAnswer(sites.size === (pid === 'firefly' ? 2*w*h-w-h : w*h-walls.size));
}

function drawCountdown(board: Board, grid: GridConfig, problem: PuzzleElements, out: Writer, complete: boolean) {
  const b = lattice({ grid, puzzle: { problem, answer: createEmptyElements() }, topology: null, referenceMode: 'grid' });
  const clues = b && circleClues('timebomb', b, problem);
  requireAnswer(b && clues);
  const reports = Array<number | null>(b.h * b.w).fill(null);
  for (const { x, y, color, item } of board.data) {
    if (color !== 'green') continue;
    requireAnswer(Number.isInteger(x) && Number.isInteger(y) && x % 2 && y % 2 &&
      x > 0 && x < 2 * b.w && y > 0 && y < 2 * b.h);
    const slot = (y - 1) / 2 * b.w + (x - 1) / 2;
    requireAnswer(reports[slot] === null);
    if (item === 'dot') {
      reports[slot] = -1;
    } else {
      requireAnswer(typeof item === 'object' && item?.kind === 'text' && typeof item.data === 'string' &&
        /^(?:0|[1-9]\d{0,3})$/.test(item.data));
      reports[slot] = Number(item.data);
    }
  }
  const edges = countdown(b, clues, reports, complete);
  requireAnswer(edges);
  for (const [row, col, horizontal] of edges) out.line(row, col, horizontal);
}

function drawNumberedLines(board: Board, pid: string, out: Writer, complete: boolean) {
  const boundary = pid === 'litherslink';
  const { width: w, height: h } = board;
  const sites = new Set<number>();
  let sides = 0;
  for (const { x, y, color, item } of board.data) {
    if (color !== 'green') continue;
    requireAnswer(Number.isInteger(x) && Number.isInteger(y) &&
      x >= 0 && x <= 2 * w && y >= 0 && y <= 2 * h);
    const slot = y * (2 * w + 1) + x;
    requireAnswer(!sites.has(slot));
    sites.add(slot);
    const r = Math.floor(y / 2), c = Math.floor(x / 2);
    if (x % 2 === 1 && y % 2 === 1) {
      requireAnswer(typeof item === 'object' && item?.kind === 'text' && typeof item.data === 'string' &&
        (pid === 'armyants' ? /^[1-9]\d{0,3}$/.test(item.data) : pid === 'keywest' && /^[0-4]$/.test(item.data)));
      out.mark(r, c, 'number', Number(item.data));
      continue;
    }
    requireAnswer(x % 2 !== y % 2 && (boundary || x > 0 && x < 2 * w && y > 0 && y < 2 * h));
    sides++;
    if (item === 'cross') continue;
    if (boundary) {
      requireAnswer(item === 'wall');
      out.line(r, c, y % 2 === 0);
    } else {
      requireAnswer(item === 'line');
      out.line(r - Number(y % 2 === 0), c - Number(x % 2 === 0), x % 2 === 0);
    }
  }
  if (complete) {
    requireAnswer(sides === 2 * w * h + (boundary ? w + h : -w - h));
    if (pid === 'keywest') requireAnswer(sites.size - sides + out.givenCount === w * h);
  }
}

// SDK intersections are the centers of a grid with one extra row
// and column. A green lineTo represents one whole submitted segment.
function drawJoints(board: Board, grid: GridConfig, problem: PuzzleElements, { answer }: Writer) {
  const layout = jointLayout({ grid, topology: null, referenceMode: 'grid', puzzle: { problem, answer } });
  requireAnswer(layout);
  const slots = solverSlots(grid);
  const vertex = (x: number, y: number) => {
    requireAnswer(Number.isInteger(x) && Number.isInteger(y) && x % 2 === 1 && y % 2 === 1 &&
      x < 2 * board.width && y < 2 * board.height);
    const point = slots.vertex((y - 1) / 2, (x - 1) / 2);
    requireAnswer(layout.marked.has(point));
    return point;
  };
  const pairs = new PairSet();
  let index = 0;
  for (const { x, y, color, item } of board.data) {
    if (color !== 'green') continue;
    requireAnswer(typeof item === 'object' && item !== null && item.kind === 'lineTo' && 'destX' in item && 'destY' in item);
    const from = vertex(x, y), to = vertex(item.destX, item.destY);
    const key = pair(from, to);
    requireAnswer(from !== to && !pairs.has(key));
    pairs.add(key);
    const id = 'sdk-segment-' + ++index;
    answer.lines[id] = { id, from, to, fromType: 'vertex', toType: 'vertex', lineTarget: 'edge',
      style: 'solid', thickness: 'normal', color: '#008000', layer: 'answer' };
  }
}

// Pencils reports one state per side. In Balloon Box a string may
// pass through the outline at its knot, so the SDK emits two records.
function drawOutlines({ data, width, height }: Board, { line, pencilTip, outline }: Writer, full: boolean, balloon: boolean) {
  const sides = new Map<number, string>();
  for (const { x, y, item, color } of data) {
    if (color !== 'green') continue;
    requireAnswer(Number.isInteger(x) && Number.isInteger(y) && x > 0 && y > 0 &&
      x < 2 * width && y < 2 * height && typeof item === 'string');
    const r = Math.floor(y / 2), c = Math.floor(x / 2);
    if (x % 2 && y % 2) {
      const tip = pencilTips.find(t => t.item === item);
      requireAnswer(!balloon && tip);
      pencilTip(r, c, tip.symbol);
      continue;
    }
    const site = y * (2 * width + 1) + x;
    const previous = sides.get(site);
    requireAnswer(x % 2 !== y % 2 && (previous === undefined || balloon &&
      (previous === 'line' && item === 'boldWall' || previous === 'boldWall' && item === 'line')));
    sides.set(site, previous === undefined ? item : 'both');
    if (item === 'boldWall') outline(r, c, y % 2 === 0);
    else if (item === 'line') line(r - Number(y % 2 === 0), c - Number(x % 2 === 0), x % 2 === 0);
    else requireAnswer(item === 'cross');
  }
  if (full) requireAnswer(sides.size === 2 * width * height - width - height);
}

// The SDK marks pillows with a square, feet with a dot, and the one
// internal edge of each futon with a cross. Coordinates are positions in
// this SDK response, never board IDs. Adjacent bedding must stay separate.
function drawFutons(board: Board, grid: GridConfig, problem: PuzzleElements, { line, mark }: Writer, full: boolean) {
  const { width, height } = board;
  const stride = 2 * width + 1;
  const slots = solverSlots(grid);
  const pillars = new Set(Object.values(problem.numbers).map(n => n.cellId));
  const sites = new Map<number, string>();
  for (const { x, y, color, item } of board.data) {
    if (color !== 'green') continue;
    const site = y * stride + x;
    requireAnswer(Number.isInteger(x) && Number.isInteger(y) && x > 0 && y > 0 &&
      x < 2 * width && y < 2 * height && !sites.has(site) && typeof item === 'string');
    if (x % 2 && y % 2) {
      const r = (y - 1) / 2, c = (x - 1) / 2;
      requireAnswer(!pillars.has(slots.cell(r,c)) && (item === 'block' || item === 'square' || item === 'dot'));
      if (item === 'block') mark(r,c,'shade');
    } else requireAnswer(x % 2 !== y % 2 && (item === 'cross' || item === 'boldWall'));
    sites.set(site,item);
  }
  const paired = new Set<number>();
  const bed = (v?: string) => v === 'square' || v === 'dot';
  for (let r = 0; r < height; r++) for (let c = 0; c < width; c++) {
    const a = (2*r + 1) * stride + 2*c + 1;
    const left = sites.get(a);
    if (full) requireAnswer(!!left !== pillars.has(slots.cell(r,c)));
    for (const horizontal of [true,false]) {
      if (horizontal ? c + 1 === width : r + 1 === height) continue;
      const step = horizontal ? 1 : stride;
      const side = sites.get(a + step);
      const b = a + 2 * step;
      const right = sites.get(b);
      if (full) requireAnswer(!!side === (bed(left) || bed(right)));
      if (side !== 'cross') continue;
      requireAnswer(!pillars.has(slots.cell(r,c)) &&
        !pillars.has(slots.cell(r + Number(!horizontal), c + Number(horizontal))) &&
        !paired.has(a) && !paired.has(b) &&
        (left === undefined || bed(left)) && (right === undefined || bed(right)));
      paired.add(a);
      paired.add(b);
      // A common report may omit pillow orientation. Only show a pair
      // with both cell roles and its internal edge explicitly confirmed.
      if (!left || !right) continue;
      requireAnswer(left !== right && (horizontal || right === 'square'));
      line(r, c, horizontal, false, right === 'square');
    }
  }
  if (full) for (const [site, role] of sites) if (bed(role)) requireAnswer(paired.has(site));
}

function draw(result: KitResult, pid: string, grid: GridConfig, problem: PuzzleElements, out: Writer) {
  const { raw, engine } = result;
  const board = raw.fallback?.board ?? raw.board;
  const loop = roomLoopById.get(pid);
  if (pid === 'kouchoku') {
    requireAnswer(board && board.width === grid.cols + 1 && board.height === grid.rows + 1 && Array.isArray(board.data));
    return drawJoints(board, grid, problem, out);
  }
  if (pid === 'kurarin') {
    requireAnswer(board && board.width === grid.cols && board.height === grid.rows && Array.isArray(board.data));
    return drawCellLoop(board, 'fill', out, result.answerKind === 'full' && result.solutions === '1');
  }
  if (pid === 'yajisoko') {
    requireAnswer(board && board.width === grid.cols && board.height === grid.rows && Array.isArray(board.data));
    return drawCellLoop(board, false, out, result.answerKind === 'full' && result.solutions === '1');
  }
  if (pid === 'firefly' || pid === 'hebiichigo') {
    requireAnswer(board && board.width === grid.cols && board.height === grid.rows && Array.isArray(board.data));
    return drawArrows(board, pid, grid, problem, out, result.answerKind === 'full' && result.solutions === '1');
  }
  if (pid === 'shugaku') {
    requireAnswer(board && board.width === grid.cols && board.height === grid.rows && Array.isArray(board.data));
    return drawFutons(board, grid, problem, out, result.answerKind === 'full' && result.solutions === '1');
  }
  if (pid === 'slalom') {
    requireAnswer(board && board.width === grid.cols + 2 && board.height === grid.rows + 2 && Array.isArray(board.data));
    // Remove the one-square frame. Keep every green item so an unexpected
    // mark on the frame fails the normal interior/coverage checks.
    const data = board.data.filter(d => d.color === 'green').map(d => {
      requireAnswer(Number.isInteger(d.x) && Number.isInteger(d.y));
      return { ...d, x: d.x - 2, y: d.y - 2 };
    });
    return drawCellLoop({ width: grid.cols, height: grid.rows, data }, false, out,
      result.answerKind === 'full' && result.solutions === '1');
  }
  if (numberedLineById.has(pid)) {
    requireAnswer(board && board.width === grid.cols && board.height === grid.rows && Array.isArray(board.data));
    const full = result.answerKind === 'full' && result.solutions === '1';
    if (pid === 'pencils' || pid === 'balloon') return drawOutlines(board, out, full, pid === 'balloon');
    if (pid === 'timebomb') return drawCountdown(board, grid, problem, out, full);
    return drawNumberedLines(board, pid, out, full);
  }
  if (loop || out.terrain) {
    requireAnswer(board && board.width === grid.cols && board.height === grid.rows && Array.isArray(board.data));
    return drawCellLoop(board, loop?.clue === 'shaded' || pid === 'koburin', out, result.answerKind === 'full' && result.solutions === '1');
  }
  if (board) return drawBoard(board, pid, grid, out, result.answerKind === 'full' && result.solutions === '1');
  if (engine === 'numlin' && pid === 'numlin') return drawLinks(raw.answer, grid, out);
  requireAnswer(engine === 'kit' && !out.divider && !out.tiles);
  if (pid === 'sudoku') {
    requireAnswer(raw.size === grid.rows && raw.solution?.length === grid.rows * grid.cols);
    for (const [i, value] of raw.solution.entries()) {
      if (value === 0 && result.answerKind === 'common') continue;
      out.mark(Math.floor(i / grid.cols), i % grid.cols, 'number', value);
    }
    return;
  }
  requireAnswer(raw.rows === grid.rows && raw.cols === grid.cols);
  if (pid === 'lightup') {
    requireAnswer(Array.isArray(raw.lamps));
    for (const [x, y] of raw.lamps) out.mark(y, x, 'lamp');
  }
  if (pid === 'nurikabe' || pid === 'heyawake' || pid === 'yajilin') {
    requireAnswer(Array.isArray(raw.blacks));
    for (const [x, y] of raw.blacks) out.mark(y, x, 'shade');
  }
  if (pid === 'mashu' || pid === 'yajilin' || pid === 'slither') {
    requireAnswer(Array.isArray(raw.hlines) && Array.isArray(raw.vlines));
    for (const [x, y] of raw.hlines) out.line(y, x, true);
    for (const [x, y] of raw.vlines) out.line(y, x, false);
  }
}

export function solverKitResult(pid: string, grid: GridConfig, problem: PuzzleElements, result: KitResult): SolveResult {
  const time = result.elapsedMs;
  requireAnswer(result.status === 'ok');
  const loop = roomLoopById.get(pid);
  if (loop) requireAnswer(result.kind === loop.sdkKind);
  if (pid === 'evolmino' || pid === 'kurarin' || pid === 'sansaroad') requireAnswer(result.kind === pid);
  if (pid === 'battleship') requireAnswer(result.kind === pid);
  if (pid === 'statuepark') requireAnswer(result.kind === 'statue_park');
  if (pid === 'shugaku') requireAnswer(result.kind === 'school_trip');
  if (pid === 'kouchoku') requireAnswer(result.kind === pid);
  if (pid === 'cts') requireAnswer(result.kind === 'cross_the_streams');
  if (pid === 'japanesesums') requireAnswer(result.kind === 'japanese_sums');
  if (pid === 'castle' || pid === 'loopsp') requireAnswer(result.kind === (pid === 'castle' ? 'castle_wall' : 'loop_special'));
  else if (isArrowPuzzle(pid) || pid === 'roma' || pid === 'nurimaze' || pid === 'dbchoco' || pid === 'sendai' || pid === 'lapaz' || pid === 'tontonbeya' || pid === 'narrowfence' || terrainById.has(pid) || tileById.has(pid) || numberedLineById.has(pid)) requireAnswer(result.kind === pid);
  if (coloringById.get(pid)?.clue === 'bareRooms')
    requireAnswer(result.kind === (pid === 'invlitso' ? 'inverse_litso' : pid));
  if (result.solutions === '0') return { success: false, status: 'unsolvable', solutionCount: 0, time };
  const out = writer(pid, grid, problem);
  // Never show an example answer as confirmed, even when the SDK rendered it.
  if (result.answerKind === 'common' || result.answerKind === 'full' && result.solutions === '1') {
    draw(result, pid, grid, problem, out);
  }
  if (result.solutions === '1' && result.answerKind === 'full') {
    if (pid === 'armyants') {
      // solver-kit prints a moved ant's rank at its destination. An
      // unmoved '?' can remain black even in a unique solution. Do
      // not guess its rank or present that drawing as a full answer.
      const arrivals = antArrivals({ grid, topology: null, referenceMode: 'grid', puzzle: { problem, answer: out.answer } });
      requireAnswer(arrivals);
      const origins = new Set(Object.values(problem.numbers).map(n => n.cellId));
      const reports = new Map(Object.values(out.answer.numbers).map(n => [n.cellId, Number(n.value)]));
      let unassigned = false;
      for (const [id, rank] of arrivals) {
        if (rank === -1 && origins.has(id)) {
          unassigned = true;
          continue;
        }
        requireAnswer(reports.has(id) && (rank === -1 || rank === reports.get(id)));
        reports.delete(id);
      }
      requireAnswer(!reports.size);
      if (unassigned) return { success: false, status: 'error', errorCode: 'manualAnt', time,
        error: 'The solver did not report a rank for a stationary unnumbered ant.' };
    }
    const schema = constraintCatalog.getSchema(pid);
    requireAnswer(schema);
    // The editor requires at least one annotation before auto-completing.
    // A solver may prove that nothing should be drawn (e.g. all-white rows).
    const check = runDataDrivenValidation({ problem, answer: out.answer }, grid, schema, {}, null, 'grid');
    requireAnswer(!check.errors.length);
    return { success: true, status: 'solved', answer: out.answer, solutionCount: 1, time };
  }
  const multiple = result.solutions === '2+';
  return { success: false, status: multiple ? 'multiple' : 'timeout', time,
    ...(multiple && { solutionCount: 2 }), ...(out.hasMarks() && { partialAnswer: out.answer }) };
}

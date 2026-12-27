import { lifts, stops } from './helpers/floorMarks.js';
import { pipeTypes } from './helpers/wallPipes.js';
import { roomArrows } from './helpers/roomDirections.js';
import { pairedSigns } from './helpers/roomSigns';
import { terrainNumbers } from './helpers/terrainClues';
import { hasRoomCount } from './schemas/roomLoops';
import { divisionDomain, unusedSquare } from './helpers/divisionClues';
import { countedArrow, fillGivenWhite, numberFill } from './schemas/coloring';
import { alphabet } from './helpers/cellLetters';
import { isArrowPuzzle } from './schemas/arrowClues.js';
import type { NumberSpec } from './helpers/numberSpec';
import { constraintCatalog } from './ConstraintCatalog';
import type { ConstraintSchema } from './types';

type Selection = string | ConstraintSchema | null | undefined;
function schema(selection: Selection) {
  return typeof selection === 'string' ? constraintCatalog.getSchema(selection) : selection;
}

export const freeDrawing = (s: Selection) => !!schema(s)?.freeDrawing;
export const usesSplitSums = (s: Selection) => !!schema(s)?.problem.some(rule => rule.input?.clue === 'split-sums');
export const locksGivens = (s: Selection) => !!schema(s)?.answer.some(rule => rule.input?.lockGivens);
export const roomSource = (s: Selection) => schema(s)?.problem.find(rule => rule.input?.rooms)?.input?.rooms;
export const numberBounds = (s: Selection) => schema(s)?.answer.find(rule => rule.input?.numbers)?.input?.numbers;

export function validAnswerNumber(s: Selection, value: string) {
  const bounds = numberBounds(s);
  if (entryProfile(s) === 'directions') return roomArrows.some(arrow => arrow === value);
  if (entryProfile(s) === 'signs') return pairedSigns.some(mark => mark === value);
  if (entryProfile(s) === 'abc') return /^[A-Z]$/.test(value);
  if (!bounds) return true;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= bounds.min && n <= bounds.max && String(n) === value;
}

export function answerDigits(s: Selection) {
  const bounds = numberBounds(s);
  return bounds && String(bounds.max).length;
}

// Reserve room only on the two printed sides. Export padding moves the
// whole view with the board transform, without creating margin cells.
export function outsidePadding(s: Selection, grid: { cellSize: number; exportPaddingLeft?: number; exportPaddingTop?: number }) {
  const kind = outsideKind(s);
  if (kind !== 'stream-runs' && kind !== 'sum-runs') return {};
  const span = Math.ceil(grid.cellSize * 1.4);
  return {
    exportPaddingLeft: Math.max(grid.exportPaddingLeft ?? 0, span),
    exportPaddingTop: Math.max(grid.exportPaddingTop ?? 0, span),
  };
}

export const outsideKind = (s: Selection) => schema(s)?.problem.find(rule => rule.input?.outside)?.input?.outside;
export const usesRingClues = (s: Selection) => !!schema(s)?.problem.some(rule => rule.input?.clue === 'ring-runs');
export const entryProfile = (s: Selection) => schema(s)?.problem.find(rule => rule.input?.entry)?.input?.entry;
export const tileProfile = (s: Selection) => schema(s)?.problem.find(rule => rule.input?.tiles)?.input?.tiles;
export const numberedLineProfile = (s: Selection) => schema(s)?.problem.find(r => r.input?.numberedLine)?.input?.numberedLine;
export const answerKeypad = (s: Selection) => !!entryProfile(s) || schema(s)?.pid === 'hebiichigo' || numberedLineProfile(s) === 'keywest' || numberedLineProfile(s) === 'armyants';
export const terrainProfile = (s: Selection) => schema(s)?.problem.find(rule => rule.input?.terrain)?.input?.terrain;
export const roomLoopProfile = (s: Selection) => schema(s)?.problem.find(rule => rule.input?.roomLoop)?.input?.roomLoop;
export const divisionProfile = (s: Selection) => schema(s)?.problem.find(rule => rule.input?.division)?.input?.division;
export const fillProfile = (s: Selection) => schema(s)?.problem.find(rule => rule.input?.fill)?.input?.fill;
/** These presets store surfaces on cells only. Keep the free Paint tools independent. */
export const cellSurfacesOnly = (s: Selection) => !!(numberedLineProfile(s) === 'balloon' || tileProfile(s) || fillProfile(s) || terrainProfile(s) || roomLoopProfile(s) ||
  divisionProfile(s) === 'domino' || divisionProfile(s) === 'chocolate');
export function clueKeypad(s: Selection) {
  if (tileProfile(s)) return tileProfile(s) !== 'slant';
  if (isArrowPuzzle(schema(s)?.pid) || numberedLineProfile(s) || entryProfile(s) === 'abc' || entryProfile(s) === 'signs' || entryProfile(s) === 'directions' || divisionProfile(s) || roomLoopProfile(s) === 'rail' || hasRoomCount(roomLoopProfile(s)) || terrainNumbers(terrainProfile(s))) return true;
  const clue = fillProfile(s)?.clue;
  return countedArrow(clue) || clue === 'pillars' || clue === 'letters' || clue === 'dual' || clue === 'positive' || clue === 'tiles';
}

export function clueNumbers(s: Selection): NumberSpec | undefined {
  const pid = schema(s)?.pid;
  if (pid === 'yajisoko') return { min: 0, max: 4095, marks: ['?', 'box', 'wall', '∞'] };
  if (isArrowPuzzle(pid)) return { min: 0, max: pid === 'hebiichigo' ? 5 : 255, marks: ['?'] };
  const line = numberedLineProfile(s);
  if (line === 'curvedata') return { min: 1, max: 4096, marks: ['?', unusedSquare], clueFrame: 'circle' };
  if (line === 'balloon') return { min: 1, max: 4095, marks: ['?'] };
  if (line === 'pencils') return { min: 0, max: 4095, marks: ['?'] };
  if (line === 'slalom') return { min: 1, max: 4095, marks: [], clueFrame: 'gate' };
  if (line === 'bdwalk') return { min: 1, max: 4094, marks: [...stops, ...lifts], clueFrame: 'floor' };
  if (line === 'herugolf') return { min: 1, max: 4095, marks: ['?', 'hole', 'water'], clueFrame: 'circle' };
  if (line === 'loopsp') return { min: 0, max: 4095, marks: ['?', ...pipeTypes.map(p => p.mark)], clueFrame: 'circle' };
  if (line === 'armyants') return { min: 1, max: 4095, marks: ['?'], clueFrame: 'circle' };
  if (line === 'mintonette' || line === 'timebomb') return { min: 0, max: 4095, marks: ['?'], clueFrame: 'circle' };
  if (line === 'keywest') return { min: 0, max: 4, marks: [] };
  if (line === 'litherslink') return { min: 0, max: 4, marks: ['?'] };
  if (line === 'nuriloop') return { min: 1, limit: 'activeCells', marks: ['?'] };
  const tiles = tileProfile(s);
  if (tiles === 'shakashaka') return { min: 0, max: 4, marks: ['?'], clueFrame: 'black' };
  if (tiles === 'slashPack') return { min: 1, max: 4095, marks: ['?'] };
  const terrain = terrainProfile(s);
  if (terrain) return terrainNumbers(terrain);
  if (roomLoopProfile(s) === 'rail') return { ...divisionDomain('lengths'), marks: ['?', unusedSquare] };
  if (hasRoomCount(roomLoopProfile(s))) return { min: 0, marks: ['?'], shadeable: true };
  const division = divisionProfile(s);
  if (division) return divisionDomain(division);
  const input = fillProfile(s);
  if (!input || !numberFill(input.clue)) return;
  const { clue, min, max } = input;
  if (clue === 'letters') return { min, max, letters: 'white', marks: [...alphabet] };
  return {
    min, max, marks: ['?'],
    ...(clue === 'island' && { clueFrame: 'black' }),
    ...((clue === 'circle' || clue === 'positive' || clue === 'pillars') && { clueFrame: 'circle' }),
    ...(clue === 'dual' && { clueFrame: 'dual' }),
    ...((clue === 'total' || clue === 'sides' || clue === 'free' || clue === 'arrowShade') && { shadeable: true }),
  };
}
export const fixedFillNumber = (s: Selection) => {
  const kind = fillProfile(s)?.clue;
  return kind === 'island' || kind === 'dual' || fillGivenWhite(kind);
};
export const givenShading = (s: Selection) => schema(s)?.problem.find(rule => rule.input?.shading)?.input?.shading;

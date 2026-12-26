import { decodeDigit, encodeDigit } from './valueDigits.js';
import { cellAlphabet, pairSymbols, type CellAlphabet } from './valueReadings.js';
import type { RuleParameters } from '../constraints/helpers/boardCounts.js';
import { answerTile } from '../constraints/helpers/answerTiles.js';
import { arrowSymbol, cardinalArrows, givenArrow } from '../constraints/helpers/relationMarks.js';
import { letterValue } from '../constraints/helpers/cellLetters';
import { lineMarker, wallCircles, wallColors, wallDigitMax } from '../constraints/helpers/wallColors';
import { readCellHint } from '../constraints/helpers/cellHints.js';
import { lockedByBackground } from '../constraints/helpers/cellBackground.js';
import type { SolveResult } from '../solver/types';
import { createEmptyElements } from '../store/slices/elements/state';
import { generateId } from '../utils/idGenerator';
import { answerInputs, starSymbols } from './answerPlan';
import { fixedShade, requiresWhiteClue, type CellSample, type ProgramBoardPlan } from './boardPlan';
import type { PathLayer } from './answerLayers.js';
import type { LineSlot } from './lineSlots';
import type { markedRoutes } from './markedPairs';

export type NativeLayer = PathLayer | 'shade' | 'value';

interface Projection {
  outputs: ReadonlySet<NativeLayer>;
  plan?: ProgramBoardPlan;
  cells: CellSample['cells'];
  background?: CellSample['background'];
  lineDigits?: number;
  settings: RuleParameters & Pick<CellSample, 'outlines'>;
  keys: readonly string[];
  black: ReadonlySet<string>;
  limits?: readonly number[];
  lamps: boolean;
  bridges: boolean;
  routes: (layer: PathLayer) => LineSlot[][] | ReturnType<typeof markedRoutes>;
}

export class InvalidSolution extends Error {}

function record(data: unknown): data is Record<string, unknown> {
  return data !== null && typeof data === 'object' && !Array.isArray(data);
}

/** Validate every declared field before allocating any answer marks. */
function readLayer(board: Projection, layer: NativeLayer, raw: unknown, partial: boolean) {
  const routes = layer === 'shade' || layer === 'value' ? undefined : board.routes(layer);
  if (!Array.isArray(raw) || raw.length !== (routes?.length ?? board.keys.length))
    throw new InvalidSolution('Invalid solution shape');
  const max = layer === 'value' ? 65535 : layer === 'line' && board.bridges ? 2 :
    layer === 'shade' && board.plan?.answer === 'tiles' ? 4 : 1;
  const { plan, limits, cells } = board;
  const values = Array.from(raw, (n: unknown, i) => {
    if (n === null && partial) return null;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > max)
      throw new InvalidSolution('Invalid solution value');
    if (routes) {
      if (layer === 'border' && plan?.edgeCrosses && !routes[i].length && n !== 1)
        throw new InvalidSolution('Missing given border');
      return n;
    }
    const clue = cells[i];
    if (layer === 'value' && plan?.answer === 'arrows') {
      const fixed = givenArrow(clue);
      if (n > 4 || clue === 'question' || fixed !== undefined && n !== fixed)
        throw new InvalidSolution('Invalid arrow in solution');
    }
    if (layer === 'value' && limits) {
      if (clue === 'unused' && limits[i] === 0 && n === 0) return n;
      const spec = plan?.answer === 'number' ? plan.digits : undefined;
      if (typeof clue === 'number') {
        if (n !== encodeDigit(clue, spec)) throw new InvalidSolution('Incorrect fixed digit');
        return n;
      }
      if (n === spec?.blank && clue === null) return n;
      const digit = decodeDigit(n, spec);
      if (n === spec?.blank || digit < (spec?.min ?? 1) || digit > limits[i] ||
          (clue !== null && clue !== 'question')) throw new InvalidSolution('Invalid digit in solution');
    }
    if (layer === 'shade' && plan?.answer === 'tiles') {
      if (clue === null ? !answerTile(plan.tile, n) : n !== 0)
        throw new InvalidSolution('Invalid diagonal or triangle');
      return n;
    }
    if (layer === 'shade' && plan) {
      if (n && (requiresWhiteClue(plan, clue) || lockedByBackground(plan.background, !!board.background?.[i])))
        throw new InvalidSolution('Shaded white clue');
      if (!n && (plan.symbolReading === 'toward-star' || plan.symbolReading === 'fishing-paths') && readCellHint(clue, plan.symbolReading))
        throw new InvalidSolution('Unshaded path symbol');
      const fixed = fixedShade(clue, plan);
      if (fixed !== undefined && fixed !== n) throw new InvalidSolution('Inconsistent fixed shading');
    }
    return n;
  });
  return { layer, routes, values };
}

function readCharacters(layers: ReturnType<typeof readLayer>[], board: Projection, vocabulary: CellAlphabet) {
  const shade = layers.find(field => field.layer === 'shade')?.values;
  const values = layers.find(field => field.layer === 'value')?.values;
  if (!shade || !values || layers.length !== 2) throw new InvalidSolution('Missing cell value data');
  const { symbols: alphabet, side, onClue } = vocabulary;
  if (pairSymbols(board.plan?.valueReading)) {
    // A partial solution may know the color without knowing the order of
    // the two signs. Never infer an individual mark from missing data.
    for (const [a, b] of board.settings.outlines ?? []) {
      const fits = (i: number, n: number) => (values[i] === null || values[i] === n) &&
        (shade[i] === null || shade[i] === Number(n === 0));
      if (!(fits(a, 0) && fits(b, 0) || fits(a, 1) && fits(b, 2) || fits(a, 2) && fits(b, 1)))
        throw new InvalidSolution('Inconsistent pair');
    }
  }
  return values.map((n, slot) => {
    const black = shade[slot];
    const clue = board.cells[slot];
    if (onClue && clue !== null) {
      if (black || n === 0 || typeof clue !== 'string' ||
          (n !== null && clue !== 'text:○' && !clue.slice(5).split(',').includes(String(n))))
        throw new InvalidSolution('Inconsistent circle digit');
    } else if (clue !== null || board.background?.[slot] || (vocabulary.active && !vocabulary.active.has(slot))) {
      const given = readCellHint(clue, board.plan?.symbolReading)?.item.t;
      if ((n !== null && n !== (given ? letterValue(given, alphabet) : 0)) ||
          (black !== null && black !== Number(!!given))) throw new InvalidSolution('Inconsistent fixed cell');
      return;
    }
    if (n !== null && (n > alphabet.length || (black !== null && (n > 0) !== (black === Number(side === 'black')))))
      throw new InvalidSolution('Inconsistent value or shading');
    if (n) return alphabet[n - 1];
    if (black === null) return;
    if (black === Number(side === 'black')) return '?';
    if (black) return '0';
  });
}

function readWalls(layers: ReturnType<typeof readLayer>[], cells: CellSample['cells'], max: number, markers: boolean) {
  const shade = layers.find(field => field.layer === 'shade')?.values;
  const values = layers.find(field => field.layer === 'value')?.values;
  if (!shade || !values || layers.length !== 2) throw new InvalidSolution('Missing wall data');
  return values.map((color, slot) => {
    const painted = shade[slot];
    if (markers) {
      // Value zero occurs on both colors. Only the shade field says
      // whether there is a wall at this position.
      if (color !== null && (color > 1 || color && (painted === 0 || cells[slot] !== null)))
        throw new InvalidSolution('Inconsistent wall marker');
      if (painted === 1) return color === 1 ? 2 : 1;
      return;
    }
    if (color === null) return;
    if (color > max || (painted !== null && painted !== Number(color !== 0)) ||
        (color && cells[slot] !== null)) throw new InvalidSolution('Inconsistent wall color');
    // When several solutions exist, the worker can agree on shading
    // without agreeing on a color. Do not invent the missing fact.
    if (painted === 1) return color;
  });
}

export function restoreSolution(board: Projection, data: unknown): SolveResult {
  if (!record(data) || data.error || !record(data.facts)) throw new InvalidSolution('Invalid solver response');
  const { status, facts } = data;
  const fields = Object.keys(facts);
  if (status === 'none' && !fields.length) return { success: false, status: 'unsolvable', solutionCount: 0 };
  if (status !== 'unique' && status !== 'multiple') throw new InvalidSolution('Invalid solver status');
  const outputs = Array.from(board.outputs);
  if (fields.length !== outputs.length || outputs.some(key => !Object.hasOwn(facts, key)))
    throw new InvalidSolution('Unexpected solution layers');
  // A unique shading can still admit several arrangements of optional lines.
  const layers = outputs.map(layer => readLayer(board, layer, facts[layer],
    status === 'multiple' || (layer === 'line' && !!board.plan?.optionalLines)));
  const marks = board.plan && answerInputs(board.plan).cells;
  const symbols = marks === 'symbols';
  const markers = lineMarker(board.plan?.count);
  const vocabulary = cellAlphabet(board.plan?.valueReading, board.settings);
  const letters = vocabulary && readCharacters(layers, board, vocabulary);
  const walls = !letters && board.plan?.valueReading && readWalls(layers, board.cells,
    marks === 'numbers' ? wallDigitMax(board.plan.ring, board.lineDigits) : wallColors.length - 1, !!markers);
  const answer = createEmptyElements();
  for (const { layer, routes, values } of layers) {
    if (letters) {
      if (layer === 'value') for (const [i, value] of letters.entries()) {
        if (!value) continue;
        const id = generateId('n');
        answer.numbers[id] = { id, cellId: board.keys[i], position: 'center', value,
          size: 'large', color: vocabulary?.side === 'black' ? '#ffffff' : '#1155aa', layer: 'answer' };
      }
      continue;
    }
    if (walls && layer === 'value') continue;
    for (const [i, n] of values.entries()) {
      if (layer === 'shade' && board.plan?.answer === 'tiles') {
        if (n === null || board.cells[i] !== null) continue;
        const id = generateId('y');
        answer.symbols[id] = { id, cellId: board.keys[i], pointType: 'cell',
          symbolType: answerTile(board.plan.tile, n)!.symbol, rotation: 0, size: 'large', layer: 'answer', color: '#00a000' };
        continue;
      }
      if (layer === 'value' && board.plan?.answer === 'arrows') {
        if (n === null || board.cells[i] !== null) continue;
        const arrow = cardinalArrows.find(a => a.value === n);
        const id = generateId('y');
        answer.symbols[id] = { id, cellId: board.keys[i], pointType: 'cell', symbolType: arrow ? arrowSymbol : 'cross',
          rotation: arrow?.rotation ?? 0, size: arrow ? 'large' : 'medium', layer: 'answer', color: '#00a000' };
        continue;
      }
      if (n === 0 && routes && board.plan?.edgeCrosses) {
        for (const { placement } of routes[i]) {
          const id = generateId('y');
          if (!('edgeId' in placement)) throw new InvalidSolution('Only a grid edge can carry a cross');
          answer.symbols[id] = { id, cellId: placement.edgeId, pointType: 'edge', symbolType: 'cross',
            rotation: 0, size: layer === 'border' ? 'small' : 'medium', layer: 'answer', color: '#00a000' };
        }
      }
      const digits = board.plan?.answer === 'number' ? board.plan.digits : undefined;
      if (n === null || n === 0 && (layer !== 'value' || digits?.min !== 0)) continue;
      if (routes) {
        for (const { placement } of routes[i]) {
          const id = generateId('l');
          answer.lines[id] = { id, ...placement, style: n === 2 ? 'double' : 'solid',
            thickness: 'normal', layer: 'answer', color: '#00a000' };
        }
        continue;
      }
      const cellId = board.keys[i], clue = board.cells[i];
      if (layer === 'value') {
        if (typeof clue === 'number' || n === digits?.blank || clue === 'unused') continue;
        const id = generateId('n');
        answer.numbers[id] = { id, cellId, position: 'center', value: String(decodeDigit(n, digits)),
          size: 'large', color: '#00a000', layer: 'answer' };
      } else if (walls) {
        const variant = walls[i];
        if (marks === 'numbers') {
          // Shading can be shared by all solutions while the digit differs.
          const id = generateId('n');
          answer.numbers[id] = { id, cellId, position: 'center', value: String(variant ?? '?'),
            size: 'large', color: '#ffffff', layer: 'answer' };
          continue;
        }
        if (!variant) continue;
        if (symbols) {
          const id = generateId('y');
          answer.symbols[id] = { id, cellId, pointType: 'cell', symbolType: (markers?.symbols ?? wallCircles)[variant],
            size: 'large', rotation: 0, layer: 'answer', color: '#000000' };
        } else {
          const id = generateId('s');
          answer.surfaces[id] = { id, cellId, color: wallColors[variant], displayMode: 'fill', layer: 'answer' };
        }
      } else if (symbols || board.lamps) {
        if (symbols && fixedShade(clue) === 1) continue;
        const id = generateId('y');
        answer.symbols[id] = { id, cellId, pointType: 'cell', symbolType: symbols ? starSymbols.star : 'circle',
          rotation: 0, size: 'large', layer: 'answer', color: '#00a000' };
      } else if (!board.black.has(cellId) && !(board.plan && fixedShade(clue, board.plan) === 1)) {
        const id = generateId('s');
        answer.surfaces[id] = { id, cellId, color: '#444444', displayMode: 'fill', layer: 'answer' };
      }
    }
  }
  return status === 'unique' ? { success: true, status: 'solved', solutionCount: 1, answer }
    : { success: false, status: 'multiple', partialAnswer: answer };
}

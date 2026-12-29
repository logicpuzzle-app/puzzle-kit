import { faceMesh, hexSides, isFaceFormat, roomSides } from '../constraints/helpers/faceMesh.js';
import { hexRoomEdges } from '../constraints/helpers/hexRoomBorders.js';
import { isPolygon, polygonBoards } from '../constraints/helpers/polygonBoards.js';
import { pairSizes, pairWindows, panelAt } from '../constraints/helpers/gridWindows.js';
import { shapeSides } from './cellLayout.js';
import { validQuadrantMark } from '../constraints/helpers/quadrantHints.js';
import { enoughStations, stationToken } from '../constraints/helpers/stationDistances.js';
import { validBoundaryRuns, type BoundaryRuns } from '../constraints/helpers/boundaryRuns.js';
import { dotSizes } from '../constraints/helpers/dotPatterns.js';
import { sheetModes, validDestinations, validSheets, copySheets, type SheetMode } from '../constraints/helpers/clueSheets.js';
import { transferPairs } from '../constraints/helpers/gridTransfer.js';
import { pairedHintsMatch, type CluePair } from '../constraints/helpers/cluePairs.js';
import { siteClue, siteSymbols, type SiteMark } from '../constraints/helpers/digitSites.js';
import { answerSite, digitFormat, roomDigit, roomHint } from './valueDigits.js';
import type { ValueReading } from './valueReadings.js';
import { guidePaths, guideSizes, type Guide } from '../constraints/helpers/cellGuides.js';
import { validSteps } from '../constraints/helpers/stepHints.js';
import { neededDigit, usesWhiteDigits } from '../constraints/helpers/whiteDigits.js';
import { requiredLetters } from '../constraints/helpers/cellLetters.js';
import { readCellHint, symbolSet, type SymbolReading } from '../constraints/helpers/cellHints.js';
import type { CircleReading } from '../constraints/helpers/circleHints.js';
import { acceptsBackground, grayClueColor, type Background } from '../constraints/helpers/cellBackground.js';
import { perimeterReading, type PerimeterPlan } from '../constraints/helpers/perimeter.js';
import { isWritten, writtenReadings } from '../constraints/helpers/writtenClues.js';
import { rectangularBounds, ringBounds, sizeIssue, type BoardBounds } from '../constraints/helpers/boardBounds.js';
import { sampleOutlines, type AdjacencyOrder } from './rooms.js';
import type { GridGroup } from './gridGroups.js';
import { partitionStyle, type FixedPartition } from '../constraints/helpers/fixedPartition.js';
import { directionFormats, isDirectionFormat, type RingFormat } from '../constraints/helpers/runValues.js';
import { nodeLayout, ringPlan, ringValues, type LineReading, type NodeMode } from './ringPlan.js';
import { pathActions } from './answerLayers.js';
import { answerPlan, digitLimits, type AnswerPlan } from './answerPlan.js';
import { inDomain, numberDomain, type NumberSpec } from '../constraints/helpers/numberSpec.js';
import { readSightClues, type SightClue } from '../constraints/helpers/sightClues.js';
import { readAreaArrow } from './areaArrow.js';
import { fitsSegmentKey } from '../constraints/helpers/segmentClues.js';
import { boardLists, validList, type BoardList } from '../constraints/helpers/boardLists.js';
import { boardCounts, countKeys, readCount, type BoardCount, type RuleParameters } from '../constraints/helpers/boardCounts.js';
import { angleMarks, segmentMarks, turnMarks, type VertexClue } from '../utils/vertexClueSymbols.js';
import {
  isBoundaryClue, isBoundaryTool, isVertexTool, validOutside, validVertex, vertexTools,
} from './cluePlan.js';
import type { Constraint } from './sets.js';
import { boundaryClues, type BoundaryClue, type PairMode } from '../types/boundaryClue.js';
import { isRelationReading, validLandmarks } from '../constraints/helpers/relationMarks.js';
import { inputPlan, sharedEditor, sharedProfile, type InputBoard, type InputProfile } from './shared/profile.js';
import relationProfiles from './relationProfiles.json' with { type: 'json' };

const ranges = new Map<string, readonly [number, number?]>([
  ['number', [1]], ['number-zero', [0]], ['area-total', [0]], ['neighbor-count', [0, 8]], ['side-count', [0, 4]],
  ['wall-number', [0, 4]],
]);
const tokens = new Map([['question', '?'], ['one-plus', '1+']]);

export type FixedClue = 'wall' | 'white' | 'black' | 'gray' | 'sea' | 'boat' | 'tree' | 'cross' | 'star' | SiteMark;

export function whiteSymbol(value: unknown): value is 'circle' | 'star' {
  return value === 'circle' || value === 'star';
}

export function fixedClue(value: unknown): value is Exclude<FixedClue, 'wall'> {
  return value === 'white' || value === 'black' || value === 'gray' || value === 'sea' || value === 'tree' || value === 'boat' || value === 'cross' || whiteSymbol(value) ||
    (typeof value === 'string' && Object.hasOwn(siteSymbols, value));
}

export { grayClueColor };

export function fixedAppearance(clue: FixedClue) {
  if (clue === 'tree') return { symbolType: 'treePine', color: '#276342' };
  if (clue === 'boat') return { symbolType: 'boat', color: '#192e50' };
  if (clue === 'cross') return { symbolType: 'cross', color: '#000000' };
  if (clue === 'stone' || clue === 'no-number' || clue === 'some-number' || clue === 'unused')
    return { symbolType: siteSymbols[clue], color: '#000000' };
  if (clue === 'star') return { symbolType: 'star-filled', color: '#000000' };
  if (clue === 'white' || clue === 'black' || clue === 'circle') {
    return { symbolType: clue === 'black' ? 'circle-filled' : 'circle', color: '#000000' };
  }
  return { color: clue === 'gray' ? grayClueColor : clue === 'wall' ? '#000000' : '#444444' };
}

export function fixedShade(value: unknown, plan?: ProgramBoardPlan) {
  if (plan?.relation && plan.answer === 'shade') {
    if (isRelationReading(plan.symbolReading) && readCellHint(value, plan.symbolReading) && symbolSet(plan.symbolReading).white) return 0;
    if (plan.numeric?.overlay === 'black' && typeof value === 'string' && /^black:[1-9]\d*$/.test(value)) return 1;
    if (value === 'boat' && plan.fixed.includes(value)) return 1;
    if (value === 'tree' && plan.fixed.includes(value)) return 0;
    if (plan.circleShade === 'both' && (value === 'black' || value === 'white')) return 1;
    if (plan.circleShade === 'only') return value === 'circle' ? undefined : 0;
    if (plan.circleShade === 'black' && value === 'circle') return 1;
    if (value === 'unused' && plan.fixed.includes(value)) return 0;
  }
  if (plan?.relation && plan.number && (typeof value === 'number' || value === 'question')) {
    if (plan.numberClues === 'black') return 1;
    if (plan.numberClues === 'white') return 0;
  }
  if (value === 'black' || value === 'sea') return 1;
  if (value === 'white' || value === 'gray') return 0;
  if (whiteSymbol(value) && plan?.relation && plan.fixed.includes(value)) return 0;
}

export interface CellSample extends RuleParameters {
  inputFields?: Omit<InputBoard, 'h' | 'w' | 'cells'>;
  h: number;
  w: number;
  cells: (string | number | null)[];
  bounds?: SightClue[];
  borders?: number[];
  outlines?: number[][];
  guides?: number[][];
  edgeClues?: (BoundaryClue | null)[];
  background?: boolean[];
  boundaryRuns?: BoundaryRuns;
  vertexClues?: (VertexClue | null)[];
  outside?: (number | string | null)[];
}

/** Only installed, decomposed programs can supply a local editor. The host
 * compiles the input vocabulary; the worker compiles the complete rule set. */
export type ProgramBoardPlan = AnswerPlan & PerimeterPlan & {
  bounds: BoardBounds;
  /** A provider relation with an installed, verified board interface. */
  relation?: string;
  shared?: InputProfile;
  hexRooms?: true;
  count?: BoardCount;
  sheets?: SheetMode;
  list?: BoardList;
  /** Compatibility flag for consumers of the star workspace. */
  clusterSize: boolean;
  ring?: RingFormat;
  ringGrid?: 'torus';
  fold?: 'horizontal';
  clueOperator?: string;
  background?: Background;
  circles?: CircleReading;
  symbolReading?: SymbolReading;
  number?: string;
  numeric?: NumberSpec;
  numberClues?: 'white' | 'black' | 'fixed';
  region: boolean;
  /** Providers that omit the room array when the puzzle has no dividers. */
  optionalRooms?: boolean;
  outlines?: boolean;
  guide?: Guide;
  partition?: FixedPartition;
  grids?: GridGroup;
  cluePair?: CluePair;
  typedEdges: boolean;
  pairMode?: PairMode;
  nodeMode?: NodeMode;
  lineReading?: LineReading;
  optionalLines?: true;
  valueReading?: ValueReading;
  cellOrder?: AdjacencyOrder;
  /** A negative answer is an explicit mark at the shared edge. */
  edgeCrosses?: true;
  /** The outputs enumerate every pair of marked vertices in board order. */
  joinMarks?: true;
  pointCells?: true | 'tent' | 'boat' | 'ball' | 'disc';
  /** A printed circle is a required black cell, or the only kind of cell the player may shade. */
  circleShade?: 'black' | 'only' | 'both';
  areaArrow: boolean;
  fixed: FixedClue[];
  vertices: readonly VertexClue[];
  outside: boolean;
  marks: string[];
  sample?: CellSample;
}

export function relationEditor(operator: string) {
  const editor = sharedEditor(operator);
  if (editor) return editor;
  const match = relationProfiles.find(p => p.operators.includes(operator));
  const tools = match?.tools ?? ['region'];
  return { tools, profile: match?.profile ?? (tools.includes('region') ? { regions: true } : {}) };
}

/** The provider evaluates the complete relation. An input profile only
 * describes how to draw and preserve the clues on a Kit board. */
export function boardForRelation(constraints: readonly Constraint[], sample?: unknown, condition?: string): ProgramBoardPlan | undefined {
  const relation = constraints.find(c => c.type === 'relation');
  if (!relation) return;
  const shared = sharedProfile(constraints);
  if (shared) return condition === undefined ? inputPlan(shared, sample) : undefined;
  const tools = constraints.flatMap(c => c.type === 'tool' ? [c.tool] : []);
  const profile = relationProfiles.find(p => p.operators.includes(relation.operator));
  const layer = profile?.layer ?? 'shade';
  if (!constraints.some(c => c.type === 'output' && c.layer === layer)) return;
  if (profile && (constraints.length !== profile.tools.length + 2 || tools.length !== profile.tools.length ||
      !profile.tools.every(tool => tools.includes(tool)))) return;
  const reading = profile?.style;
  if (reading === 'diagonal' || reading === 'triangle' || reading === 'marked-pairs') {
    if (condition !== undefined) return;
    const base = {
      relation: relation.operator, bounds: rectangularBounds, region: false, fixed: [], marks: [],
      clusterSize: false, typedEdges: false, areaArrow: false, outside: false,
    };
    const plan: ProgramBoardPlan = reading === 'marked-pairs'
      ? { ...base, answer: 'path', path: 'vertexLine', joinMarks: true, vertices: angleMarks }
      : reading === 'diagonal' ? { ...base, answer: 'tiles', tile: reading, vertices: [0, 1, 2, 3, 4] }
      : { ...base, answer: 'tiles', tile: reading, vertices: [], fixed: ['wall'],
          number: 'wall-number', numeric: { min: 0, max: 4, marks: [], clueFrame: 'black' }, numberClues: 'fixed' };
    return { ...plan, sample: readSample(plan, sample) };
  }
  if (isRelationReading(reading)) {
    if (condition !== undefined) return;
    const base = {
      relation: relation.operator, symbolReading: reading, bounds: rectangularBounds,
      region: tools.includes('region'), fixed: [], marks: [], clusterSize: false, typedEdges: false,
      areaArrow: false, outside: false, vertices: [],
    };
    let plan: ProgramBoardPlan;
    if (layer === 'shade' && (reading === 'white-letters' || reading === 'maze-marks' ||
        reading === 'guide-marks' || reading === 'white-bends')) {
      plan = { ...base, answer: 'shade', ...(reading === 'white-bends' && {
        number: 'number', numeric: { min: 1, marks: [], clueFrame: 'circle' }, numberClues: 'white',
      }) };
    } else if (reading === 'wall-arrows' && layer === 'value') {
      const digits: NumberSpec = { min: 1, limit: 'activeRoomSize', marks: [] };
      plan = { ...base, answer: 'number', digits, number: 'number', numeric: digits, numberClues: 'fixed' };
    } else if (reading === 'room-arrows' && layer === 'value') {
      plan = { ...base, answer: 'arrows' };
    } else if ((reading === 'pearls' || reading === 'two-pearls' || reading === 'turn-pearls') && layer === 'line') {
      plan = { ...base, answer: 'path', path: layer, edgeCrosses: true };
    } else if (reading === 'region-letters' && layer === 'border') {
      plan = { ...base, answer: 'path', path: layer, edgeCrosses: true };
    } else if (reading === 'bend-arrows' && layer === 'border') {
      plan = { ...base, answer: 'path', path: layer, edgeCrosses: true, numberClues: 'fixed',
        number: 'number', numeric: { min: 1, marks: [], clueFrame: 'bend' } };
    } else return;
    return { ...plan, sample: readSample(plan, sample) };
  }
  if (reading === 'path' || reading === 'roomTours' || reading === 'division') {
    if (!profile || condition !== undefined) return;
    const clues = numericClues(tools.find(t => ranges.has(t)), tools.filter(t => tokens.has(t)));
    const fixed = tools.filter((t): t is FixedClue => fixedClue(t) || t === 'wall');
    if ((layer !== 'line' && layer !== 'border' && layer !== 'vertexLine') ||
        (reading === 'roomTours' && layer !== 'line') || (reading === 'division' && layer !== 'border') ||
        (!clues.numeric && (clues.marks.length || reading !== 'path')) ||
        tools.length !== fixed.length + clues.marks.length + Number(!!clues.number) + Number(tools.includes('region'))) return;
    const overlay = reading === 'division' ? fixed.find(t => t === 'circle' || t === 'gray') :
      profile.overlay === 'circle' || profile.overlay === 'chain' || profile.overlay === 'balance' ? profile.overlay : undefined;
    const walls = fixed.includes('wall');
    const frame = profile.frame === 'circle' || profile.frame === 'piece' ? profile.frame : walls ? 'black' : 'corner';
    const numeric: NumberSpec | undefined = clues.numeric && {
      ...clues.numeric, ...(layer === 'line' && { clueFrame: frame }), ...(overlay && { overlay }),
      ...(profile.maximum !== undefined && { max: profile.maximum }),
    };
    const plan: ProgramBoardPlan = {
      answer: 'path', path: layer, edgeCrosses: true, relation: relation.operator, bounds: rectangularBounds,
      ...clues, numeric, region: tools.includes('region'), fixed,
      ...((walls || profile.blockNumbers) && { numberClues: 'fixed' }),
      ...(profile.optionalRooms && { optionalRooms: true }),
      clusterSize: false, typedEdges: false, areaArrow: false, outside: false, vertices: [],
    };
    return { ...plan, sample: readSample(plan, sample) };
  }
  if (layer === 'value') {
    if (condition !== undefined) return;
    const format = profile && digitFormat(profile.style, tools);
    if (!format) return;
    const number = tools.find(t => ['number', 'number-zero', 'tetro-count', 'product', 'sum', 'bound-number'].includes(t));
    const runCount = reading === 'heights' || reading === 'sandwich' ? reading : undefined;
    const bounds = runCount ? { ...rectangularBounds, squareSides: Array.from(
      { length: rectangularBounds.maxSide }, (_, i) => i + 1,
    ).filter(n => runCount !== 'sandwich' || n % 2 === 0) } : rectangularBounds;
    const plan: ProgramBoardPlan = {
      answer: 'number', digits: format.digits, relation: relation.operator, bounds,
      ...(number && { number, numeric: format.numeric, numberClues: 'fixed' }),
      marks: tools.filter(t => tokens.has(t)),
      fixed: tools.filter((t): t is FixedClue => t === 'wall' || fixedClue(t)), region: tools.includes('region'),
      clusterSize: false, typedEdges: false, areaArrow: false, outside: !!runCount, runCount, vertices: [],
    };
    return { ...plan, sample: readSample(plan, sample) };
  }
  if (layer !== 'shade') return;
  const hexRooms = condition === 'hex';
  const sight = condition === 'kurodoko';
  if (sight && relation.operator !== 'kurotto::Kurotto') return;
  const common = { answer: 'shade', relation: relation.operator, clusterSize: false, typedEdges: false,
    areaArrow: false, outside: false, fixed: [], vertices: [] } satisfies Partial<ProgramBoardPlan>;
  if (profile) {
    const { style } = profile;
    if (hexRooms) return;
    const region = tools.includes('region');
    const fixed = tools.filter(fixedClue);
    if (style === 'perimeter') {
      const plan: ProgramBoardPlan = {
        ...common, bounds: rectangularBounds, outside: true, region, fixed, marks: [],
        ...(fixed.includes('tree') && { pointCells: 'tent' }),
        ...(profile.perimeter === 'position-sum' && { runCount: 'position-sum' }),
        ...(profile.perimeter === 'question-count' && { runCount: 'question-count', circleShade: 'both' }),
      };
      return { ...plan, sample: readSample(plan, sample) };
    }
    if (style === 'corners') {
      const plan: ProgramBoardPlan = { ...common, bounds: rectangularBounds, region,
        vertices: [0, 1, 2, 3, 4, 'question'], marks: [] };
      return { ...plan, sample: readSample(plan, sample) };
    }
    if (style === 'fixed') {
      if (!fixed.length || fixed.length + Number(region) !== tools.length) return;
      const plan: ProgramBoardPlan = {
        ...common, bounds: rectangularBounds, region, fixed, marks: [],
        ...(profile.count === 'clusterSize' && { count: 'clusterSize' }),
        ...(profile.pointCells && { pointCells: 'ball' }),
        ...(profile.onlyCircles && { circleShade: 'only', pointCells: 'disc' }),
      };
      return { ...plan, sample: readSample(plan, sample) };
    }
    if (style !== 'white' && style !== 'circle' && style !== 'black' && style !== 'shadeable') return;
    const clues = tools.includes('corner-count')
      ? { number: 'corner-count', marks: ['question'], numeric: { min: 0, max: 5, marks: ['?'] } }
      : numericClues(profile.tools.find(tool => ranges.has(tool)), profile.tools.filter(tool => tokens.has(tool)));
    if (!clues.numeric) return;
    const plan: ProgramBoardPlan = {
      ...common, bounds: rectangularBounds, region, fixed, ...clues,
      ...(profile.darkCircles && { circleShade: 'black' }),
      ...(fixed.includes('boat') && { pointCells: 'boat' }),
    };
    if (style === 'shadeable') {
      plan.numeric = { ...clues.numeric, shadeable: true };
    } else {
      plan.numberClues = style === 'black' ? 'black' : 'white';
      if (profile.coloredNumbers) plan.numeric = { ...clues.numeric, overlay: 'black' };
      else if (style !== 'white') plan.numeric = { ...clues.numeric, clueFrame: style, ...(sight && { sight }) };
    }
    return { ...plan, sample: readSample(plan, sample) };
  }
  if (constraints.length !== 3 || !tools.includes('region')) return;
  const bounds = hexRooms ? { ...rectangularBounds, squareSides: roomSides } : rectangularBounds;
  const plan: ProgramBoardPlan = { ...common, bounds, ...(hexRooms && { hexRooms: true }), region: true, marks: [] };
  return { ...plan, sample: readSample(plan, sample) };
}

function numericClues(number: string | undefined, marks: string[]) {
  const range = number && ranges.get(number);
  const numeric = range ? { min: range[0], max: range[1], marks: marks.map(key => tokens.get(key)!) } : undefined;
  return { number, marks, numeric };
}

export function boardPlan(constraints: readonly Constraint[], sample?: unknown): ProgramBoardPlan | undefined {
  const tools = constraints.flatMap(c => c.type === 'tool' ? [c.tool] : []);
  const numbers = tools.filter(t => ranges.has(t));
  const typedEdges = tools.some(isBoundaryTool);
  const region = tools.includes('region') || typedEdges;
  const fixed = tools.filter(fixedClue);
  const rules = constraints.flatMap(c => c.type === 'rule' ? [c.rule] : []);
  const regions = rules.filter(r => r.type === 'region');
  if (typedEdges !== regions.some(r => r.check === 'oneTile')) return;
  if (typedEdges && (tools.includes('region') || !boundaryClues.every(c => tools.includes('edge-' + c)) ||
      regions.some(r => r.check !== 'oneTile' && r.check !== 'uniform'))) return;
  const solution = answerPlan(constraints, tools, rules);
  if (!solution) return;
  const { answer } = solution;
  const whiteClues = rules.some(r => r.type === 'whiteClues');
  if (rules.some(r => r.type === 'tapaBoard')) {
    const ring = ringPlan(tools, rules);
    if (!ring || answer !== (ring.lineReading ? 'path' : 'shade')) return;
    if (!!ring.valueReading !== constraints.some(c => c.type === 'action' && c.action === 'cellValue')) return;
    const written = isWritten(ring.ring) && writtenReadings[ring.ring];
    const { grids } = ring;
    const sizes = grids ? Object.freeze(grids.sides.map(side => side * grids.partition.down)) :
      ring.ring === 'hex-runs' ? hexSides :
      isPolygon(ring.ring) ? Object.freeze(polygonBoards(ring.ring).map(board => board.side)) :
      ring.ring === 'one-more-hint' ? shapeSides :
      ring.ring === 'quadrant-hints' ? Object.freeze([6]) :
      ring.sheets ? sheetModes[ring.sheets].sizes :
      ring.fold ? Object.freeze([5, 6, 7]) : ring.ring === 'concentric-runs' || ring.ring === 'boundary-runs' ? Object.freeze([6, 8, 10]) :
      isDirectionFormat(ring.ring) ? directionFormats[ring.ring].sizes :
      ring.ring === 'assigned-runs' && ring.list ? Object.freeze([6, 8, 10]) :
      ring.list === 'pentominoes' && ring.region ? Object.freeze([5, 6, 8]) :
      ring.list ? boardLists[ring.list].sizes :
      ring.count ? boardCounts[ring.count].sizes : ring.guide ? guideSizes : (written || nodeLayout(ring.nodeMode))?.sizes ??
      (ring.symbolReading && symbolSet(ring.symbolReading).sizes);
    const rectangles = ring.ring === 'inner-board-runs' ? pairSizes : ring.list === 'dotPatterns' ? dotSizes : grids && grids.partition.across !== grids.partition.down &&
      grids.sides.map(side => ({ rows: grids.partition.down * side, cols: grids.partition.across * side }));
    const bounds = rectangles ? { ...ringBounds, sizes: rectangles } :
      ring.ringGrid === 'torus' ? { ...ringBounds, minSide: 3 } :
      sizes ? { ...ringBounds, squareSides: sizes } : ringBounds;
    const vertices: readonly VertexClue[] = ring.nodeMode === 'point-reflections' ? ['center'] :
      ring.nodeMode === 'vertex-connections' ? segmentMarks : ring.nodeMode ? turnMarks : [];
    const plan: ProgramBoardPlan = { ...solution, ...ring, bounds,
      cluePair: grids?.shared ? 'adjacent-grids' : ring.fold,
      ...(ring.lineReading === 'vertex-connections' && { pointCells: true }),
      ...(ring.lineReading && { cellOrder: 'cell' }), clusterSize: false, typedEdges: !!ring.pairMode,
      areaArrow: false, fixed: ring.ring === 'one-more-hint' ? ['unused'] : ring.background ? ['gray'] : [], vertices, outside: !!perimeterReading(ring), marks: [], numberClues: whiteClues || ring.fold || written || ring.ring === 'printed-runs' || usesWhiteDigits(ring.count) ? 'white' : undefined };
    return { ...plan, sample: readSample(plan, sample) };
  }
  // A circle or star only fixes shading for an explicit relation profile.
  if (tools.some(whiteSymbol) || tools.includes('tree') || tools.includes('boat')) return;
  const clusterSize = rules.some(r => r.type === 'quota' && r.count === 'clusterSize');
  if (clusterSize && answer !== 'star') return;
  const areaArrow = tools.includes('clone-arrow');
  if (areaArrow !== regions.some(r => r.check === 'clonePair')) return;
  if (areaArrow && (answer !== 'shade' || !tools.includes('region') || numbers.length || fixed.length)) return;
  const cellPath = answer === 'path' && pathActions[solution.path].point === 'cell';
  const locksNumbers = areaArrow || answer === 'number' || cellPath;
  const numberClues = answer === 'shade' && whiteClues ? 'white' : locksNumbers ? 'fixed' : undefined;
  const vertices = vertexTools(tools, rules);
  const outside = tools.includes('outside-number-zero');
  if (!vertices || (outside && !rules.some(r => r.type === 'outsideShadeCount'))) return;
  if (fixed.some(mark => {
    if (mark === 'unused') return !cellPath;
    if (mark === 'gray') return !whiteClues;
    if (mark === 'sea') return !rules.some(r => r.type === 'islands' && r.target === 'white');
    return !rules.some(r => r.type === 'givenColors');
  })) return;
  if (tools.length !== new Set(tools).size || numbers.length > 1 ||
      (!numbers.length && ((!region && !fixed.length && !vertices.length && !outside) || tools.some(t => tokens.has(t)))) ||
      !tools.every(t => t === 'region' || t === 'clone-arrow' || isBoundaryTool(t) || ranges.has(t) || tokens.has(t) || fixedClue(t) || isVertexTool(t) || t === 'outside-number-zero') ||
      (numbers[0] === 'area-total' && !region)) return;
  const clues = numericClues(numbers[0], tools.filter(t => tokens.has(t)));
  const plan: ProgramBoardPlan = { ...solution, bounds: rectangularBounds, clusterSize,
    count: clusterSize ? 'clusterSize' : undefined, region, typedEdges, areaArrow, fixed, vertices, outside,
    ...clues, numeric: solution.answer === 'number' ? solution.digits : clues.numeric, numberClues };
  return { ...plan, sample: readSample(plan, sample) };
}

export function clueText(clue: number | string) {
  return typeof clue === 'number' ? String(clue) : tokens.get(clue);
}

export function requiresWhiteClue(plan: ProgramBoardPlan, value: CellSample['cells'][number]) {
  if ((plan.hexRooms || isFaceFormat(plan.ring) || plan.ring === 'one-more-hint' || plan.ring === 'inner-board-runs') && value === 'unused') return true;
  if (plan.symbolReading && readCellHint(value, plan.symbolReading)) return symbolSet(plan.symbolReading).white;
  return plan.numberClues === 'white' &&
    (plan.ring ? !!ringValues(value, plan.ring) : typeof value === 'number' || value === 'gray' || typeof value === 'string' && tokens.has(value));
}

export function overlaySeparator(overlay: NumberSpec['overlay'], mark: unknown) {
  if (overlay === 'chain' || overlay === 'balance') {
    if (mark === 'white' || mark === 'black') return overlay === 'chain' ? ':' : '/';
  } else if (overlay && overlay === mark) return ':';
}

/** Decode a provider token only when the installed number tool allows
 * the second clue. Keep the two annotations independent on the board. */
export function splitClue(spec: NumberSpec | undefined, area: number, value: unknown) {
  if (!spec?.overlay || typeof value !== 'string') return;
  for (const mark of ['circle', 'gray', 'white', 'black'] as const) {
    const separator = overlaySeparator(spec.overlay, mark);
    if (!separator || !value.startsWith(mark + separator)) continue;
    const digit = value.slice(mark.length + 1);
    if (digit === '?' && spec.overlay === 'chain') return;
    if (inDomain(numberDomain(spec, area), digit)) return { mark, digit };
  }
}

function validClue(plan: ProgramBoardPlan, area: number, value: unknown) {
  if (plan.numeric && roomHint(plan.numeric)) {
    const text = roomDigit(plan.numeric, value);
    return text !== undefined && inDomain(numberDomain(plan.numeric, area), text);
  }
  if (splitClue(plan.numeric, area, value)) return true;
  if (isRelationReading(plan.symbolReading) && readCellHint(value, plan.symbolReading)) return true;
  if (plan.ring === 'one-more-hint') return value === 'unused';
  if ((isFaceFormat(plan.ring) || plan.ring === 'inner-board-runs') && value === 'unused') return true;
  if (plan.ring) return !!readCellHint(value, plan.symbolReading) || !!ringValues(value, plan.ring);
  if (plan.areaArrow) return !!readAreaArrow(value);
  if (value === 'wall' || fixedClue(value)) return plan.fixed.includes(value);
  if (typeof value === 'string') return plan.marks.includes(value);
  return typeof value === 'number' && !!plan.numeric && inDomain(numberDomain(plan.numeric, area), String(value));
}

/** A marked black cell has no digit. Its direction stays in the problem
 * sent to the provider, while the digit projection excludes that site. */
export function digitCells(plan: ProgramBoardPlan | undefined, cells: CellSample['cells']) {
  if (plan?.symbolReading === 'wall-arrows') return cells.map(c => readCellHint(c, 'wall-arrows') ? 'unused' : c);
  if (plan?.answer === 'number' && plan.relation) {
    const sites = plan.digits.sites;
    return cells.map(c => sites ? siteClue(sites, c) : answerSite(plan.numeric, c));
  }
  return cells;
}

function readSample(plan: ProgramBoardPlan, input: unknown): CellSample | undefined {
  if (!input || typeof input !== 'object') return;
  const { h, w, cells, borders, outlines, edgeClues, outside, vertexClues } = input as Partial<CellSample>;
  const fields = new Set(['h', 'w', 'cells']);
  if (plan.numeric?.sight) fields.add('bounds');
  if (plan.background) fields.add('background');
  if (plan.symbolReading === 'bend-arrows') fields.add('shape');
  if (plan.guide) fields.add('guides');
  if (plan.outlines) fields.add('outlines');
  if (plan.list) fields.add('list');
  if (plan.sheets) fields.add('sheets');
  for (const field of countKeys(plan.count)) fields.add(field);
  if (plan.ring === 'boundary-runs') fields.add('boundaryRuns');
  if (plan.typedEdges) fields.add('edgeClues');
  else if (plan.region) fields.add('borders');
  if (plan.vertices.length) fields.add('vertexClues');
  if (plan.outside) fields.add('outside');
  if (!h || !w || sizeIssue(plan.bounds, h, w) ||
    Object.keys(input).some(k => !fields.has(k)) ||
    !Array.isArray(cells) || cells.length !== h*w ||
    (plan.ring === 'one-more-hint' && !cells.includes(null)) ||
    !Array.from(cells).every(c => c === null || validClue(plan, h*w, c))) return;
  if (isFaceFormat(plan.ring)) {
    const mesh = faceMesh(plan.ring, h, w);
    if (cells.some((cell, slot) => mesh.active.has(slot) === (cell === 'unused'))) return;
  }
  if (!validLandmarks(plan.symbolReading, cells, true)) return;
  if (plan.partition && !partitionStyle(plan.partition, h, w)) return;
  if (plan.ring === 'quadrant-hints' && cells.some((mark, slot) => mark !== null && !validQuadrantMark(h, w, slot, mark))) return;
  if (plan.symbolReading === 'toward-star' && !validSteps(cells, h, w)) return;
  const sample: CellSample = { h, w, cells: [...cells] };
  if (Object.hasOwn(input, 'shape')) {
    const { shape } = input as Partial<CellSample>;
    if (shape !== 'l-route' && shape !== 'sashigane') return;
    if (shape === 'l-route' && cells.some(c => typeof c === 'number')) return;
    sample.shape = shape;
  }
  if (plan.numeric?.sight) {
    const bounds = readSightClues((input as Partial<CellSample>).bounds, h*w);
    if (!bounds?.length) return;
    sample.bounds = bounds;
  }
  if (plan.ring === 'boundary-runs') {
    const { boundaryRuns } = input as Partial<CellSample>;
    if (cells.some(cell => cell !== null) || !validBoundaryRuns(h, w, boundaryRuns)) return;
    sample.boundaryRuns = { edge: [...boundaryRuns.edge], vertex: [...boundaryRuns.vertex] };
  }
  if (plan.cluePair && !pairedHintsMatch(plan.cluePair, h, w, cells)) return;
  if (plan.sheets) {
    const { sheets } = input as RuleParameters;
    if (cells.some(c => c !== null) || !validSheets(plan.sheets, sheets, h)) return;
    sample.sheets = copySheets(sheets);
  }
  if (plan.list) {
    const { list } = input as RuleParameters;
    if (!validList(plan.list, list, h * w)) return;
    if (plan.list === 'stationDistances' && !enoughStations(list, cells.filter(c => c === stationToken).length)) return;
    if (plan.list === 'segmentMasks' && !fitsSegmentKey(cells.flatMap(c =>
      typeof c === 'string' ? [c.slice('seq:'.length)] : []))) return;
    sample.list = [...list];
  }
  if (plan.background) {
    const { background } = input as Partial<CellSample>;
    if (!Array.isArray(background) || background.length !== h*w || !Array.from(background).every(v => typeof v === 'boolean')) return;
    if (plan.grids?.sheets === 'distribute-hints' && !validDestinations(h, sample.sheets, background)) return;
    if (plan.grids?.transfer && !transferPairs(plan.grids.transfer, h, w, background)) return;
    if (plan.ring === 'assigned-runs' && sample.list && background.filter(Boolean).length !== sample.list.length) return;
    if (plan.background === 'allowed' && cells.some(v => v !== null)) return;
    if (plan.ring === 'inner-board-runs') {
      const windows = pairWindows(h, w);
      if (cells.some((v, i) => panelAt(windows, Math.floor(i / w), i % w) < 0
        ? v !== 'unused' || background[i] : v === 'unused' || (v !== null && !background[i]))) return;
    } else if (plan.background === 'reserved' && cells.some((v, i) => v !== null && !background[i])) return;
    if (background.some((marked, i) => marked && !acceptsBackground(plan.background, cells[i]))) return;
    sample.background = [...background];
  }
  for (const field of countKeys(plan.count)) {
    if (plan.relation && !Object.hasOwn(input, field)) return;
    const n = readCount(field, (input as RuleParameters)[field], h * w);
    if (n === undefined) return;
    if (field === 'lineLetters' && cells.some(c => typeof c === 'string' && requiredLetters(c) > n)) return;
    if (usesWhiteDigits(field) && cells.some(c => typeof c === 'string' && neededDigit(c) > n)) return;
    sample[field] = n;
  }
  const shared = plan.hexRooms ? hexRoomEdges(h, w).length : h * (w-1) + (h-1) * w;
  if (plan.guide) {
    try { sample.guides = guidePaths(plan.guide, h, w, (input as Partial<CellSample>).guides); } catch { return; }
  }
  if (plan.outlines) {
    if (!Array.isArray(outlines)) return;
    try { sample.outlines = sampleOutlines(h, w, outlines); } catch { return; }
    if (plan.ring === 'printed-runs' &&
        sample.outlines.some(group => group.length !== 2 || group.some(slot => cells[slot] !== null))) return;
  } else if (plan.typedEdges) {
    if (!Array.isArray(edgeClues) || edgeClues.length !== shared ||
        !Array.from(edgeClues).every(v => v === null || isBoundaryClue(v, plan.pairMode))) return;
    sample.edgeClues = [...edgeClues];
  } else if (plan.region && !(plan.optionalRooms && !Object.hasOwn(input, 'borders'))) {
    if (!Array.isArray(borders) || borders.length !== shared ||
        !Array.from(borders).every(v => v === 0 || v === 1)) return;
    sample.borders = [...borders];
  }
  if (plan.outside) {
    if (!Array.isArray(outside) || outside.length !== 2 * (w + h) ||
      !Array.from(outside).every((v, i) => validOutside(h, w, i, v, perimeterReading(plan)))) return;
    if (plan.outsideSymbol === 'balanced-counts' && outside.filter(v => v !== null).length > 1) return;
    sample.outside = [...outside];
  }
  if (plan.vertices.length) {
    if (!Array.isArray(vertexClues) || vertexClues.length !== (h + 1) * (w + 1) ||
      !Array.from(vertexClues).every((v, i) => validVertex(plan.vertices, h, w, i, v))) return;
    sample.vertexClues = [...vertexClues];
  }
  if (plan.answer === 'number') {
    const sites = digitCells(plan, sample.cells);
    const limits = digitLimits(plan.digits, { ...sample, cells: sites });
    if (plan.numeric?.clueFrame !== 'black' && sites.some((n, i) => typeof n === 'number' && n > limits[i])) return;
    if (plan.numeric?.sharedClue === 'room' && cells.some((n, i) => n !== null && Number(roomDigit(plan.numeric, n)) > limits[i])) return;
  }
  return sample;
}

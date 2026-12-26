import { dotBlock } from '../constraints/helpers/dotPatterns.js';
import { isPolygon } from '../constraints/helpers/polygonBoards.js';
import { isSheetMode, type SheetMode } from '../constraints/helpers/clueSheets.js';
import type { BoardList } from '../constraints/helpers/boardLists.js';
import { isValueReading, valuePlan, valueReadings, type ValueReading } from './valueReadings.js';
import type { Guide } from '../constraints/helpers/cellGuides.js';
import { arrowTool, glyphTool, isGlyphPlacement, type SymbolReading } from '../constraints/helpers/cellHints.js';
import { isPairMode, type PairMode } from '../types/boundaryClue.js';
import { isCircleReading, circleTool, type CircleReading } from '../constraints/helpers/circleHints.js';
import { fixesWhiteCell, type Background } from '../constraints/helpers/cellBackground.js';
import { backgroundMode, usesBackground, backgroundTool } from './background.js';
import { hintGroups, isHintGroup, isOutsideSymbol, isPerimeterReading, type HintGroup, type PerimeterPlan } from '../constraints/helpers/perimeter.js';
import { isWritten, writtenReadings } from '../constraints/helpers/writtenClues.js';
import type { FixedPartition } from '../constraints/helpers/fixedPartition.js';
import { directionFormats, isDirectionFormat, type DirectionFormat, isTextRing, readRingInput, type RingFormat } from '../constraints/helpers/runValues.js';
import { independentGrids, type GridGroup } from './gridGroups.js';
import type { RulePredicate } from './sets.js';

// These predicates don't introduce another editable layer. Their actual
// meaning stays with the installed solver, which receives the complete set.
const shading = new Set(['connected', 'noSquare', 'atLeastOne', 'runLimit', 'touchBoundary', 'placement']);

export const ringRoomTool = 'tapa:region';
export const pairTool = 'tapa:edge';
export const perimeterTool = 'tapa:out';
export const labelTool = 'tapa:label';
export const writtenTool = 'tapa:ctext';
const outlined = new Set(['distinct-regions']);
const roomOperators = new Set(['matching-regions', 'inverted-regions', 'two-visits', 'dual-region-hints']);

// This placement compares corresponding cells in four congruent quadrants.
// Its solver derives the regions from the dimensions, ignoring free strokes.
const quadrants = Object.freeze({ down: 2, across: 2 });
const fixed = new Map<string, FixedPartition>([
  ['incremental-regions', quadrants],
]);

export const nodeTool = 'tapa:node';
const nodeReadings = {
  'vertex-connections': { style: undefined, sizes: Object.freeze([5, 6, 8]) },
  'point-reflections': { style: undefined, sizes: Object.freeze([6, 8, 10]) },
  'corner-count': { style: 'turns', sizes: Object.freeze([5, 6, 8]) },
};
export type NodeMode = keyof typeof nodeReadings;
export const nodeLayout = (mode?: NodeMode) => mode && nodeReadings[mode];

type ExtraInput = PerimeterPlan & { ring?: RingFormat; sheets?: SheetMode; list?: BoardList; count?: import('../constraints/helpers/whiteDigits.js').WhiteCount | 'wallEndpoints' | 'lineLetters' | 'lineDigits' | 'lineStars' | 'lineHoles'; guide?: Guide; pairMode?: PairMode; circles?: CircleReading; symbolReading?: SymbolReading; nodeMode?: NodeMode };
type ReadInput = (operator: unknown) => ExtraInput | undefined;

// An installed placement describes both the meaning of marks and the
// palette that can draw them. Use the same registry in nativeShape.
const extraInputs = new Map<string, ReadInput>([
  ['tapa:panel', op => op === 'second-ring' ? { ring: 'concentric-runs' } : undefined],
  [labelTool, op => op === 'wall-endpoints' ? { count: 'wallEndpoints' } : undefined],
  ['tapa:thermo', op => op === 'prefix-filled' ? { guide: 'thermo' } : undefined],
  ['tapa:path', op => op === 'reflected-paths' ? { guide: 'path' } : undefined],
  [pairTool, op => isPairMode(op) ? { pairMode: op } : undefined],
  [glyphTool, op => isGlyphPlacement(op) ? { symbolReading: op } : undefined],
  [circleTool, op => isCircleReading(op) ? { circles: op, symbolReading: op } : undefined],
  [arrowTool, op => op === 'directional-shading' ? { symbolReading: op } : undefined],
  [perimeterTool, op => {
    if (op === 'heights' || op === 'sandwich') return;
    if (isPerimeterReading(op) && op !== 'path-length' && op !== 'first-run' && op !== 'paired-rows') return isOutsideSymbol(op) ? { outsideSymbol: op } : { runCount: op };
  }],
  [nodeTool, op => op === 'point-reflections' || op === 'corner-count' ? { nodeMode: op } : undefined],
]);

const bridgeTool = 'tapa:cut';

export function isRingInput(tool: string) {
  return extraInputs.has(tool) || tool === 'param:segments' || tool === 'param:letters' || tool === 'param:dominoes' || tool === 'param:digits' || tool === 'param:stars' || tool === 'param:holes' ||
    tool === backgroundTool || tool === ringRoomTool || tool === writtenTool || tool === bridgeTool;
}

function matchExtraInput(tools: string[], placements: RulePredicate[], annotations: RulePredicate[]): ExtraInput | undefined | null {
  // The targets and the perimeter lengths belong to the same path rule.
  if (placements.some(p => p.operator === 'fishing-paths' || p.operator === 'path-length')) return;
  if (annotations[0]?.operator === 'fishing-paths') {
    if (placements.length || !tools.includes(perimeterTool) || !tools.includes(glyphTool)) return;
    return { symbolReading: 'fishing-paths', runCount: 'path-length' };
  }
  if (placements.some(p => p.operator === 'station-network')) {
    if (placements.length !== 1 || Object.keys(placements[0]).length !== 2 || annotations.length ||
        !tools.includes(writtenTool) || !tools.includes(labelTool)) return;
    return { symbolReading: 'station-network', list: 'stationDistances' };
  }
  if (placements.some(p => p.operator === 'toward-star')) {
    if (placements.length !== 1 || Object.keys(placements[0]).length !== 2 || annotations.length ||
        !tools.includes(arrowTool) || !tools.includes(glyphTool)) return;
    return { symbolReading: 'toward-star' };
  }
  const key = tools.find(tool => extraInputs.has(tool));
  // Endpoints use the same alphabet as placements. The path annotation
  // requires a second answer layer and a distinct encoding in the file.
  if (placements.some(r => r.operator === 'match-letters')) return;
  if (annotations[0]?.operator === 'match-letters')
    return key === glyphTool && !placements.length ? { symbolReading: 'match-letters' } : undefined;
  if (key) {
    if (placements.length !== 1 || Object.keys(placements[0]).length !== 2) return;
    return extraInputs.get(key)!(placements[0].operator);
  }
  // A recognized placement without its tool would silently lose clues.
  for (const rule of placements) {
    for (const read of extraInputs.values()) if (read(rule.operator)) return;
  }
  return null;
}

export type LineReading = 'fishing-paths' | 'vertex-connections' | 'match-letters' | 'straight-segments' | 'wall-tour' | 'single-cycle';

type RingPlan = ExtraInput & {
  lineReading?: LineReading;
  optionalLines?: true;
  valueReading?: ValueReading;
  ring: RingFormat;
  ringGrid?: 'torus';
  fold?: 'horizontal';
  clueOperator?: string;
  region: boolean;
  background?: Background;
  outlines?: boolean;
  partition?: FixedPartition;
  grids?: GridGroup;
};

function usesRooms(operator: unknown) {
  return typeof operator === 'string' && (roomOperators.has(operator) || outlined.has(operator) || fixed.has(operator));
}

function readsPartition(rule: RulePredicate) {
  if (rule.type === 'quota') return Object.keys(rule).length === 3 && Array.isArray(rule.groups) &&
    rule.groups.length === 1 && rule.groups[0] === 'room' && typeof rule.count === 'number' &&
    Number.isSafeInteger(rule.count) && rule.count >= 0;
  return rule.type === 'placement' && Object.keys(rule).length === 2 && usesRooms(rule.operator);
}

function directedPlan(tools: string[], rules: RulePredicate[], rule: RulePredicate, ring: DirectionFormat): RingPlan | undefined {
  const { rule: kind, tool, style } = directionFormats[ring];
  if (rule.type !== kind || Object.keys(rule).length !== 2 ||
      tools.length !== 2 || !tools.includes('ring-runs') || !tools.includes(tool)) return;
  const boards = rules.filter(r => r.type === 'tapaBoard');
  const white = rules.filter(r => r.type === 'whiteClues');
  const runs = rules.filter(r => r.type === 'ringRuns');
  if (boards.length !== 1 || boards[0].grid !== 'square' || boards[0].style !== style ||
      Object.keys(boards[0]).length !== (style ? 3 : 2) ||
      white.length !== 1 || Object.keys(white[0]).length !== 1 ||
      runs.length !== Number(kind === 'placement') || runs.some(r => Object.keys(r).length !== 1)) return;
  const required = new Set([rule, ...boards, ...white, ...runs]);
  const rest = rules.filter(r => !required.has(r));
  if (rest.length + required.size !== rules.length ||
      rest.some(r => r.type === 'placement' || !shading.has(r.type))) return;
  return { ring, region: false };
}

function groupPlan(tools: string[], rules: RulePredicate[], kind: HintGroup): RingPlan | undefined {
  const { style, inside } = hintGroups[kind];
  if (!tools.includes(perimeterTool) || tools.length !== (inside ? 2 : 1) ||
      tools.includes('ring-runs') !== !!inside) return;
  const boards = rules.filter(r => r.type === 'tapaBoard');
  const placements = rules.filter(r => r.type === 'placement');
  const readings = rules.filter(r => r.type === 'readClue');
  if (boards.length !== 1 || boards[0].grid !== 'square' || boards[0].style !== style ||
      Object.keys(boards[0]).length !== 3 || placements.length !== 1 || Object.keys(placements[0]).length !== 2 ||
      placements[0].operator !== kind || readings.length !== Number(!!inside) ||
      readings.some(r => r.operator !== inside || Object.keys(r).length !== 2) ||
      rules.some(r => r.type !== 'tapaBoard' && r.type !== 'readClue' && !shading.has(r.type))) return;
  return { ring: inside ? 'runs' : 'perimeter-only', region: false, outsideSymbol: kind };
}

export function ringPlan(tools: string[], rules: RulePredicate[]): RingPlan | undefined {
  const mesh = rules.find(rule => rule.grid === 'hex' || rule.grid === 'poly');
  if (mesh) {
    const ring = mesh.grid === 'hex' ? 'hex-runs' : isPolygon(mesh.geometry) ? mesh.geometry : undefined;
    if (!ring) return;
    const board = ring === 'hex-runs' ? { type: 'tapaBoard', grid: 'hex' } :
      { type: 'tapaBoard', grid: 'poly', geometry: ring };
    const operators = ring === 'subdivided-squares' ? ['subdivided-runs', 'subdivided-cells'] :
      ring === 'rhombuses' ? ['rhombus-contacts', 'rhombus-cycle'] :
      ring === 'irregular-tiling' ? ['touching-groups', 'merged-cells'] :
      ring === 'stacked-cubes' ? ['face-components', 'stacked-faces'] : undefined;
    const readings = operators
      ? [{ type: 'readClue', operator: operators[0] }, { type: 'placement', operator: operators[1] }]
      : [{ type: 'ringRuns' }];
    const required = [
      board, ...(ring === 'rhombuses' ? [] : [{ type: 'whiteClues' }]), ...readings,
      { type: 'connected', color: 'black' }, { type: 'noSquare', color: 'black' },
    ];
    const inputs = ring === 'subdivided-squares' ? ['ring-runs', writtenTool, labelTool] :
      ring === 'irregular-tiling' ? ['ring-runs', nodeTool] :
      ring === 'arched-strips' ? ['ring-runs', bridgeTool] : ['ring-runs'];
    if (tools.length !== inputs.length || !inputs.every(tool => tools.includes(tool)) || rules.length !== required.length ||
        !required.every(want => rules.some(rule => Object.keys(want).length === Object.keys(rule).length &&
          Object.entries(want).every(([key, value]) => rule[key] === value)))) return;
    return { ring, region: false };
  }
  if (rules.some(r => r.operator === 'inner-board-runs' || r.operator === 'embed-boards' || r.geometry === 'scaled-pair')) {
    const required = [
      { type: 'tapaBoard', geometry: 'scaled-pair', grid: 'cells' }, { type: 'whiteClues' },
      { type: 'readClue', operator: 'inner-board-runs' }, { type: 'noSquare', color: 'black' },
      { type: 'placement', operator: 'embed-boards' },
    ];
    if (tools.length !== 2 || !tools.includes('ring-runs') || !tools.includes(backgroundTool) ||
        rules.length !== required.length || !required.every(want => rules.some(rule =>
          Object.keys(want).length === Object.keys(rule).length &&
          Object.entries(want).every(([key, value]) => rule[key] === value)))) return;
    return { ring: 'inner-board-runs', region: false, background: 'reserved' };
  }
  if (rules.some(r => r.operator === 'one-more-hint' || r.geometry === 'grid-and-choices')) {
    const board = rules.filter(r => r.type === 'tapaBoard');
    const placement = rules.filter(r => r.type === 'placement');
    if (tools.length || rules.length !== 4 || board.length !== 1 || placement.length !== 1 ||
        board[0].grid !== 'cells' || board[0].geometry !== 'grid-and-choices' || Object.keys(board[0]).length !== 3 ||
        placement[0].operator !== 'one-more-hint' || Object.keys(placement[0]).length !== 2 ||
        !['connected', 'noSquare'].every(type => rules.some(r => r.type === type &&
          r.color === 'black' && Object.keys(r).length === 2))) return;
    return { ring: 'one-more-hint', region: false };
  }
  const regional = rules.some(r => r.operator === 'quadrant-hints' || r.operator === 'quadrant-regions');
  if (regional || rules.some(r => r.operator === 'missing-segments') || tools.includes('param:segments')) {
    const op = regional ? 'quadrant-hints' : 'missing-segments';
    const inputs = regional ? [writtenTool, ringRoomTool] : ['tapa:panel', 'param:segments'];
    const layout = rules.filter(r => r.type === 'placement');
    const board = rules.filter(r => r.type === 'tapaBoard');
    const read = rules.filter(r => r.type === 'readClue');
    const white = rules.filter(r => r.type === 'whiteClues');
    if (tools.length !== 3 || !['ring-runs', ...inputs].every(t => tools.includes(t)) ||
        board.length !== 1 || board[0].grid !== 'square' || board[0].style !== (regional ? 'letters' : 'digital') || Object.keys(board[0]).length !== 3 ||
        read.length !== 1 || read[0].operator !== op || Object.keys(read[0]).length !== 2 ||
        white.length !== 1 || Object.keys(white[0]).length !== 1 ||
        layout.length !== Number(regional) ||
        layout.some(r => r.operator !== 'quadrant-regions' || Object.keys(r).length !== 2) ||
        rules.some(r => !['tapaBoard', 'readClue', 'whiteClues'].includes(r.type) && !shading.has(r.type))) return;
    return { ring: op, clueOperator: op, region: false,
      ...(regional ? { partition: quadrants } : { list: 'segmentMasks' as const }) };
  }
  if (rules.some(r => r.type === 'tapaBoard' && r.grid === 'cells')) {
    const grids = independentGrids(tools, rules);
    if (grids?.sheets) return { ring: 'sheet-runs', sheets: grids.sheets,
      background: grids.sheets === 'distribute-hints' ? 'hint-site' : undefined,
      region: false, grids, partition: grids.partition };
    if (grids) return { ring: 'runs', region: false, grids, partition: grids.partition, runCount: grids.countRows,
      list: grids.list, background: grids.list ? 'reserved' : grids.transfer };
    return;
  }
  const stock = rules.find(r => r.type === 'placement' &&
    (r.operator === 'raised-dots' || r.operator === 'fleet-in-white' || r.operator === 'cover-pentominoes' || r.operator === 'region-pentominoes'));
  if (stock) {
    const dots = stock.operator === 'raised-dots';
    const fleet = stock.operator === 'fleet-in-white';
    const region = stock.operator === 'region-pentominoes';
    if (Object.keys(stock).length !== 2 || tools.filter(tool => tool === 'tapa:panel').length !== 1 ||
        fleet !== tools.includes(backgroundTool) || (region || dots) !== tools.includes(ringRoomTool) || rules.filter(r => r.type === 'placement').length !== 1) return;
    // Validate the underlying clue and board independently of the stock:
    // reserved cells and room boundaries belong to the placement.
    const base = ringPlan(tools.filter(t => t !== 'tapa:panel' && t !== ringRoomTool && t !== backgroundTool), rules.filter(r => r !== stock));
    if (base?.ring !== 'runs' || base.ringGrid || base.region || base.lineReading || base.background ||
        tools.length !== (region || dots || fleet ? 3 : 2) || !tools.includes('ring-runs') ||
        !rules.some(r => r.type === 'whiteClues') || !rules.some(r => r.type === 'ringRuns')) return;
    if (dots) return { ring: 'runs', region: false, list: 'dotPatterns', partition: dotBlock };
    if (fleet) return { ring: 'runs', region: false, list: 'fleet', background: 'reserved' };
    return { ring: 'runs', region, list: 'pentominoes' };
  }
  const assignment = rules.find(r => r.type === 'placement' &&
    (r.operator === 'place-hint-sets' || r.operator === 'place-combinations' || isSheetMode(r.operator)));
  if (assignment) {
    if (rules.length !== 4 || rules.some(r => Object.keys(r).length !== 2) ||
        !rules.some(r => r.type === 'tapaBoard' && r.grid === 'square') ||
        !rules.some(r => r.type === 'connected' && r.color === 'black') ||
        !rules.some(r => r.type === 'noSquare' && r.color === 'black')) return;
    // The placement chooses where the clues come from. None of these
    // inputs occupy cells of the answer board.
    if (isSheetMode(assignment.operator)) {
      if (assignment.operator === 'distribute-hints' || assignment.operator === 'overlay-perforations' ||
          tools.length !== 1 || tools[0] !== 'tapa:panel') return;
      return { ring: 'sheet-runs', sheets: assignment.operator, region: false };
    }
    const listed = assignment.operator === 'place-hint-sets';
    if (tools.length !== 2 || !tools.includes(backgroundTool) || !tools.includes(listed ? labelTool : perimeterTool)) return;
    return { ring: 'assigned-runs', background: 'hint-site', region: false,
      ...(listed ? { list: 'surrounding' as const } : { runCount: 'first-run' as const }) };
  }
  const diagram = rules.find(r => r.type === 'placement' &&
    (r.operator === 'fold-board' || r.operator === 'subset-of-wall'));
  if (diagram) {
    const boards = rules.filter(r => r.type === 'tapaBoard');
    const diagrams = rules.filter(r => r.type === 'placement');
    if (tools.length !== 1 || tools[0] !== 'tapa:panel' || boards.length !== 1 ||
        boards[0].grid !== 'square' || Object.keys(boards[0]).length !== 2 ||
        diagrams.length !== 1 || Object.keys(diagrams[0]).length !== 2 ||
        rules.some(r => r.type !== 'tapaBoard' && !shading.has(r.type))) return;
    if (diagram.operator === 'subset-of-wall')
      return { ring: 'listed-runs', list: 'surrounding', background: 'allowed', region: false };
    return { ring: 'runs', fold: 'horizontal', region: false };
  }
  if (rules.some(r => r.operator === 'assign-side-hints')) {
    if (tools.length !== 2 || !tools.includes(pairTool) || !tools.includes(nodeTool) ||
        rules.filter(r => r.type === 'tapaBoard').length !== 1 ||
        rules.filter(r => r.type === 'placement').length !== 1 ||
        !rules.some(r => r.type === 'tapaBoard' && r.grid === 'square' && Object.keys(r).length === 2) ||
        !rules.some(r => r.type === 'placement' && r.operator === 'assign-side-hints' && Object.keys(r).length === 2) ||
        rules.some(r => r.type !== 'tapaBoard' && !shading.has(r.type))) return;
    return { ring: 'boundary-runs', region: false };
  }
  // For this reading only the intersections carry clues. All cells,
  // including the four around a clue, remain available to the path.
  if (tools.length === 1 && tools[0] === nodeTool && rules.length === 2) {
    const board = rules.find(rule => rule.type === 'tapaBoard');
    const reading = rules.find(rule => rule.type === 'annotation');
    if (board?.grid === 'square' && Object.keys(board).length === 2 &&
        reading?.operator === 'vertex-connections' && Object.keys(reading).length === 2)
      return { ring: 'node-only', region: false, nodeMode: reading.operator, lineReading: reading.operator };
    return;
  }
  const values = rules.find(r => isValueReading(r.operator))?.operator;
  if (isValueReading(values)) return valuePlan(tools, rules, values);
  // A color-specific clue without its annotation cannot use ordinary shading.
  if (rules.some(r => Object.values(valueReadings).some(v => r.operator === v.clue))) return;
  for (const rule of rules) {
    if (isHintGroup(rule.operator)) return groupPlan(tools, rules, rule.operator);
    if (isDirectionFormat(rule.operator)) return directedPlan(tools, rules, rule, rule.operator);
  }
  // A covered clue has meaning only with its corresponding outside tool.
  if (rules.some(r => r.operator === hintGroups['outside-hints'].inside)) return;
  // Some placements encode all numbers as marked cells and have no
  // separate ring-runs tool or numeric clue array.
  if (tools.length === 1 && (tools[0] === writtenTool || tools[0] === glyphTool)) {
    const boards = rules.filter(r => r.type === 'tapaBoard');
    const readings = rules.filter(r => r.type === 'placement');
    const op = readings[0]?.operator;
    const reading = tools[0] === glyphTool && op === 'optional-hints' ? 'optional-runs' :
      tools[0] === writtenTool && isWritten(op) ? op : undefined;
    if (!reading || readings.length !== 1 || Object.keys(readings[0]).length !== 2 ||
        boards.length !== 1 || boards[0].grid !== 'square' ||
        boards[0].style !== (isWritten(reading) ? writtenReadings[reading].style : undefined) ||
        Object.keys(boards[0]).length !== (boards[0].style ? 3 : 2) ||
        rules.some(r => r.type !== 'tapaBoard' && !shading.has(r.type))) return;
    return { ring: reading, region: false };
  }
  if (rules.some(r => r.type === 'placement' && (isWritten(r.operator) || r.operator === 'optional-hints'))) return;
  const placements = rules.filter(r => r.type === 'placement');
  const annotations = rules.filter(r => r.type === 'annotation');
  const extra = matchExtraInput(tools, placements, annotations);
  if (extra === undefined) return;
  const layered = tools.includes(backgroundTool);
  const backgrounds = rules.filter(usesBackground);
  if (backgrounds.length !== Number(layered)) return;
  const background = layered ? backgroundMode(backgrounds[0]) : undefined;
  if (layered && !background) return;
  // A printed number under a gray mask is carried by the region tool,
  // but introduces neither partitions nor free boundaries.
  const printed = background === 'enclosed';
  const region = tools.includes(ringRoomTool) && !printed;
  if (printed && (!tools.includes(ringRoomTool) || extra)) return;
  const combined = extra?.symbolReading === 'station-network' || extra?.symbolReading === 'toward-star' || extra?.runCount === 'path-length';
  if (!tools.includes('ring-runs') || tools.length !== (printed || combined ? 3 : region || extra || layered ? 2 : 1)) return;
  const partitions = rules.filter(r => r.type === 'quota' ||
    (r.type === 'placement' && (region || usesRooms(r.operator))));
  if (partitions.length !== Number(region) || !partitions.every(readsPartition)) return;
  const operator = partitions[0]?.operator;
  const outlines = typeof operator === 'string' && outlined.has(operator);
  const partition = typeof operator === 'string' ? fixed.get(operator) : undefined;
  const boards = rules.filter(r => r.type === 'tapaBoard');
  const style = nodeLayout(extra?.nodeMode)?.style;
  const wrapped = boards[0]?.grid === 'torus';
  if (wrapped && (tools.length !== 1 || placements.length || annotations.length || partitions.length || layered)) return;
  if (boards.length !== 1 || (!wrapped && boards[0].grid !== 'square') || boards[0].style !== style ||
      Object.keys(boards[0]).length !== (style ? 3 : 2)) return;
  // At most three surrounding cells can make a turn when a black 2×2 is forbidden.
  if (extra?.nodeMode === 'corner-count' && !rules.some(r => r.type === 'noSquare' && r.color === 'black')) return;
  const white = rules.filter(r => r.type === 'whiteClues');
  if (white.length > 1 || white.some(r => Object.keys(r).length !== 1)) return;
  const readings = rules.filter(r => r.type !== 'tapaBoard' && r.type !== 'whiteClues' &&
    !shading.has(r.type) && !partitions.includes(r) && r.type !== 'equalColors');
  if (annotations.length) {
    if (tools.length !== (combined ? 3 : extra ? 2 : 1) || !white.length || placements.length ||
        readings.length !== 2 || annotations.length !== 1) return;
    const op = annotations[0].operator, clue = readings.find(r => r !== annotations[0])!;
    if (op === 'fishing-paths') {
      if (annotations[0].optional !== true || Object.keys(annotations[0]).length !== 3 ||
          clue.type !== 'ringRuns' || Object.keys(clue).length !== 1) return;
      return { ring: 'runs', region: false, lineReading: op, optionalLines: true, ...extra };
    }
    if (Object.keys(annotations[0]).length !== 2) return;
    if (op === 'single-cycle' && clue.type === 'readClue' && clue.operator === 'loop-contacts' &&
        Object.keys(clue).length === 2) return { ring: 'digits', clueOperator: clue.operator, region: false, lineReading: op };
    if ((op === 'straight-segments' || op === 'wall-tour' || op === 'match-letters') && clue.type === 'ringRuns' &&
        Object.keys(clue).length === 1) return { ring: 'runs', region: false, lineReading: op, ...extra };
    return;
  }
  if (readings.length !== 1 || readings[0].operator === 'loop-contacts') return;
  const [reading] = readings;
  if (wrapped) {
    // Only a rectangular shading with ordinary neighboring clues currently
    // has a provider that checks both seams, including the four corners.
    if (!white.length || reading.type !== 'ringRuns' || Object.keys(reading).length !== 1) return;
    return { ring: 'runs', ringGrid: 'torus', region: false };
  }
  if (background) {
    if (!white.length || placements.some(r => !usesBackground(r))) return;
    if (background === 'candidate-count' && reading === backgrounds[0])
      return { ring: 'candidates', region: false, background };
    if (fixesWhiteCell(background) && reading.type === 'ringRuns' && Object.keys(reading).length === 1)
      return { ring: 'runs', region: false, background };
    return;
  }
  if (white.length && reading.type === 'ringRuns' && Object.keys(reading).length === 1) {
    if (extra) return { ring: 'runs', region: false, ...extra };
    return { ring: 'runs', region: region && !partition && !outlines, outlines, partition };
  }
  if (extra) return;
  if (!region && reading.type === 'readClue' && Object.keys(reading).length === 2 &&
      typeof reading.operator === 'string' && reading.operator.trim()) return { ring: 'digits', clueOperator: reading.operator, region: false };
}

/** Check the canonical exchange format. A multi-digit item must never
 * turn into two runs or lose its leading zero. */
export function ringValues(mark: unknown, format: RingFormat) {
  const prefix = isTextRing(format) ? 'text:' : 'seq:';
  if (typeof mark !== 'string' || !mark.startsWith(prefix)) return;
  const text = mark.slice(prefix.length);
  const values = readRingInput(text, format);
  if (values?.join(',') === text) return values;
}

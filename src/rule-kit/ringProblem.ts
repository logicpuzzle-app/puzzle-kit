import { isFaceFormat } from '../constraints/helpers/faceMesh.js';
import { isPolygon, polygonBoards } from '../constraints/helpers/polygonBoards.js';
import { faceLayout, faceSample } from './faceMesh.js';
import { embeddedLayout, embeddedSample } from './embeddedPair.js';
import { shapeLayout, shapeSample } from './cellLayout.js';
import { readQuadrantSample, writeQuadrantSample } from './quadrantHints.js';
import { segmentKey, segmentProblem } from './segmentClues.js';
import { enoughStations, stationToken } from '../constraints/helpers/stationDistances.js';
import { boundaryRunItems, sampleBoundaryRuns } from './boundaryRuns.js';
import { dotPanel, readDotPanel } from './dotPanels.js';
import { readSheets, writeSheets } from './sheetPanels.js';
import { validDestinations } from '../constraints/helpers/clueSheets';
import { gridOrder, stripSize } from './gridGroups';
import { readFleet, fleetItem } from './fleet.js';
import { pieceItem, pieceName, whitePieceName } from './pieceStock.js';
import { readFoldedHints, writeFoldedHints } from './foldedHints.js';
import { readConcentricHints, writeConcentricHints } from './concentricHints.js';
import { letterSet, requiredLetters } from '../constraints/helpers/cellLetters.js';
import { usesWhiteDigits } from '../constraints/helpers/whiteDigits.js';
import { digitPanel, readDigitPanel } from './digitPanel.js';
import { plateItems, readPlates } from './plateItems.js';
import { valueReadings } from './valueReadings.js';
import { directionFormats, isDirectionFormat } from '../constraints/helpers/runValues';
import { directionClue, directionLabels, sideClue, sideClues } from './directionLabels';
import { validList } from '../constraints/helpers/boardLists.js';
import { countKeys, validCount, type RuleParameters, type BoardCount } from '../constraints/helpers/boardCounts.js';
import { readGuideItems } from '../constraints/helpers/cellGuides.js';
import { assignedLabel, assignedList, readListedRuns, writeListedRuns } from './listedRuns.js';
import { hasCellClues } from '../constraints/helpers/runValues.js';
import { nodeItems, sampleNodes } from './nodeClues';
import { pairItems, samplePairs } from './pairClues';
import { stepItems, validSteps } from '../constraints/helpers/stepHints';
import { placeCellHints, readCellHint, type CellHint } from '../constraints/helpers/cellHints';
import { readBackground, readWallHints, wallHints, readPrintedClues, printedClues } from './background';
import { hintGroups, isHintGroup, outsideSlot, perimeterReading, perimeterSides, readOutsideSlot, type PerimeterPlan } from '../constraints/helpers/perimeter';
import { validOutside } from './cluePlan';
import { isWritten, writtenReadings } from '../constraints/helpers/writtenClues';
import { sizeIssue } from '../constraints/helpers/boardBounds.js';
import { partitionStyle, type FixedPartition } from '../constraints/helpers/fixedPartition';
import { sampleBorders, sampleOutlines, sampleRooms } from './rooms';
import { boardPlan, type CellSample, type ProgramBoardPlan } from './boardPlan';
import { nodeLayout, ringValues } from './ringPlan';
import type { ProgramProblem } from './nativeProgram';
import type { InstalledProgram } from './runtime';
import { constraintSetKey, type Constraint } from './sets';

const endpointLabel = (v: number) => ({ k: 'label', c: [], v, t: '地雷 ' + v + ' 個' });
const sampleFields = new Set(['topo', 'size', 'h', 'w', 'clues', 'items', 'params', 'm', 'lv', 'pc', 'cs']);
type RingBoard = PerimeterPlan & Pick<ProgramBoardPlan, 'bounds' | 'grids' | 'count' | 'sheets' | 'list' | 'fold' | 'ringGrid' | 'ring' | 'guide' | 'valueReading' | 'lineReading' | 'nodeMode' | 'pairMode' | 'symbolReading' | 'background' | 'numberClues' | 'region' | 'outlines' | 'partition'>;
const ringMode = (board: RingBoard) => board.valueReading ? valueReadings[board.valueReading].mode :
  board.lineReading ? 'shade,line' : 'shade';
const paintClues = (board: RingBoard) => board.numberClues === undefined;
const empty = (list: unknown) => Array.isArray(list) && list.length === 0;

function layoutMatches(board: ProgramBoardPlan, shapes: unknown, paint: unknown) {
  // The worker flag concerns the numeric clue array, which is empty for
  // written clues and circle diagrams. Their rules keep marked cells white.
  if (paint !== (!!board.fold || isWritten(board.ring) || board.ring === 'printed-runs' || usesWhiteDigits(board.count) || paintClues(board))) return false;
  if (board.ring === 'hex-runs') return empty(shapes);
  if (isPolygon(board.ring)) {
    const diagrams = polygonBoards(board.ring);
    return Array.isArray(shapes) && shapes.length === diagrams.length && diagrams.every(({ size, h, w }) =>
      shapes.some(row => Array.isArray(row) && row.length === 3 && row[0] === size && row[1] === h && row[2] === w));
  }
  const grids = board.grids;
  if (grids) return Array.isArray(shapes) && shapes.length === grids.sides.length &&
    grids.sides.every(side => shapes.some(row => Array.isArray(row) && row.length === 3 &&
      row[0] === side && row[1] === side && row[2] === stripSize(grids, side)));
  const rectangles = board.bounds.sizes;
  if (rectangles) return Array.isArray(shapes) && shapes.length === rectangles.length &&
    rectangles.every(({ rows, cols }) => shapes.some(row => Array.isArray(row) && row.length === 3 &&
      row[0] === (board.ring === 'inner-board-runs' ? rows : cols) && row[1] === rows && row[2] === cols));
  const sizes = board.bounds.squareSides;
  if (!sizes) return empty(shapes);
  return Array.isArray(shapes) && shapes.length === sizes.length &&
    sizes.every(side => shapes.some(row => Array.isArray(row) && row.length === 3 &&
      row[0] === side && row[1] === side && row[2] === side));
}

/** Only the installed worker can supply the collection key. It is a file
 * component, never derived from a document ID, title or variant number. */
export function exampleFile(program: InstalledProgram, description: unknown) {
  const d = description as Record<string, unknown> | null;
  if (!program.collection || !program.board?.ring || !d || 'error' in d || d.id !== program.doc.id ||
      (program.collection.examplesFile && d.key !== program.collection.examplesFile.key) ||
      typeof d.key !== 'string' || !/^[a-z0-9_-]+$/.test(d.key) || d.modes !== ringMode(program.board) ||
      !layoutMatches(program.board, d.shapes, d.paintClues) || d.composite !== false ||
      !Array.isArray(d.constraints) || constraintSetKey(d.constraints) !== constraintSetKey(program.constraints))
    throw Error('Incompatible rule collection');
  return '/rule-tapa/data/' + d.key + '.json';
}

// The label is part of the exchange format. Recreate it from the
// parameter on every export to keep a single source of truth.
function lineSettings(field?: BoardCount) {
  return field === 'lineLetters' || field === 'lineDigits' || field === 'lineStars' || field === 'lineHoles';
}

const wordPrefix = '単語\n';
const wordLabel = (list: string[]) => ({ k: 'label', c: [], v: 0, t: wordPrefix + list.join('  ') });

function dominoData(list: string[]) {
  const params = list.flatMap(pair => pair.split('–').map(Number));
  return { params, items: [{ k: 'label', c: [], v: 0, t: 'ドミノ　' + list.join('、') }] };
}

function lineItems(field: BoardCount, [count, weight]: number[]) {
  if (field === 'lineStars') return [];
  const t = field === 'lineLetters' ? '各行・各列に ' + letterSet(count) + ' を1文字ずつ' :
    field === 'lineDigits' ? '各行・各列に1〜' + count + 'を1つずつ' :
    '各行・各列に' + count + '個　Hは黒' + weight + 'マス分';
  return [{ k: 'label', c: [], v: 0, t }];
}

/** Convert numbered slots in the provider's file to the common rectangular
 * sample. Only createProgramSession resolves the sample onto a Kit board. */
export function ringSample(input: unknown, board: RingBoard): CellSample {
  if (isFaceFormat(board.ring)) return faceSample(board.ring, input);
  if (board.ring === 'inner-board-runs') return embeddedSample(input);
  if (board.ring === 'one-more-hint') return shapeSample(input);
  if (board.grids && input && typeof input === 'object') {
    const source = input as Record<string, unknown>;
    if (typeof source.size !== 'number') throw Error('Missing grid size');
    input = gridOrder(board.grids, source.size).read(source);
  }
  if (!input || typeof input !== 'object' || Object.keys(input).some(k => !sampleFields.has(k)))
    throw Error('Unexpected puzzle fields');
  const { topo, size, h, w, clues, items, params, m, pc, cs } = input as Record<string, unknown>;
  // In the collection files a shadable clue is flagged with 1. The
  // installed constraints decide its behavior, never a file override.
  const written = isWritten(board.ring) ? writtenReadings[board.ring] : undefined;
  const directed = isDirectionFormat(board.ring) ? directionFormats[board.ring] : undefined;
  const group = isHintGroup(board.outsideSymbol) ? hintGroups[board.outsideSymbol] : undefined;
  const layout = board.ring === 'quadrant-hints' ? { style: 'letters' } : written ?? directed ?? group ?? nodeLayout(board.nodeMode);
  const optional = board.ring === 'optional-runs';
  const extra = board.ring === 'boundary-runs' || board.sheets || board.fold || board.ring === 'concentric-runs' || board.list || board.count || board.guide || layout || optional || board.pairMode || board.symbolReading || board.background ||
    perimeterReading(board) || board.region || board.partition || board.outlines;
  // Clues at intersections or outside the grid do not occupy any cells.
  const matches = paintClues(board) && hasCellClues(board.ring)
    ? pc === 1 || pc === true : pc === undefined || pc === false;
  if (!board.ring || !matches || topo !== (board.ringGrid ?? 'square') || m !== ringMode(board) ||
      size !== (board.list === 'dotPatterns' ? w : h) ||
      typeof h !== 'number' || typeof w !== 'number' || sizeIssue(board.bounds, h, w) ||
      cs !== (board.ring === 'missing-segments' ? 'digital' : layout?.style) || !Array.isArray(items) ||
      (!extra && items.length !== 0) || (board.list === 'segmentMasks' || board.list === 'dominoes' || lineSettings(board.count) || usesWhiteDigits(board.count) ? !Array.isArray(params) : !empty(params)) ||
      !Array.isArray(clues))
    throw Error('Unexpected puzzle format');
  if (board.ring === 'quadrant-hints') return readQuadrantSample(h, w, clues, items);
  if (board.sheets) {
    if (clues.length) throw Error('Clues must be in the diagrams');
    const cells = Array(h * w).fill(null);
    if (board.grids?.sheets === 'distribute-hints') {
      const sheets = readSheets(board.sheets, h, items.filter(it => it?.k === 'panel'));
      const background = readBackground(items.filter(it => it?.k !== 'panel'), h * w);
      if (!validDestinations(h, sheets, background)) throw Error('Invalid destination');
      return { h, w, cells, sheets, background };
    }
    return { h, w, cells, sheets: readSheets(board.sheets, h, items) };
  }
  if (board.ring === 'boundary-runs') {
    if (clues.length) throw Error('Boundary hints cannot occupy a cell');
    return { h, w, cells: Array(h * w).fill(null), boundaryRuns: sampleBoundaryRuns(h, w, items) };
  }
  if (board.ring === 'listed-runs') {
    if (clues.length) throw Error('Unexpected on-board hint');
    return readListedRuns(h, w, items);
  }
  if (board.fold) {
    if (clues.length) throw Error('Unexpected clue outside the folded diagram');
    return readFoldedHints(h, w, items);
  }
  if (board.ring === 'concentric-runs') return readConcentricHints(h, w, clues, items);
  if (board.ring === 'printed-runs') {
    if (clues.length) throw Error('Unexpected clue outside the plate data');
    return readPlates(h, w, items);
  }
  if (usesWhiteDigits(board.count)) {
    if (clues.length) throw Error('Unexpected numeric clue in circle puzzle');
    return readDigitPanel(h, w, board.count, params, items);
  }
  const cells = Array<string | null>(h * w).fill(null);
  if (written || optional) {
    const kind = optional ? 'sym' : 'ctext';
    if (clues.length) throw Error('Unexpected numeric clue');
    const sample: CellSample = { h, w, cells };
    let hints = items;
    if (board.count === 'lineLetters') {
      if (!Array.isArray(params) || params.length !== 1 || !validCount(board.count, params[0], h * w))
        throw Error('Invalid letter count');
      sample.lineLetters = params[0];
      const label = items.find(it => it?.k === 'label');
      hints = items.filter(it => it?.k !== 'label');
      if (hints.length !== items.length - 1 || !label || Object.keys(label).length !== 4 ||
          !empty(label.c) || label.v !== 0 || label.t !== lineItems(board.count, params)[0].t)
        throw Error('Inconsistent letter set');
    }
    for (const item of hints) {
      if (!item || Object.keys(item).length !== 4 || item.k !== kind || item.v !== 0 ||
          !Array.isArray(item.c) || item.c.length !== 1 || typeof item.t !== 'string')
        throw Error('Unexpected written clue');
      const [slot] = item.c;
      if (optional && !/^[0-8](?:·[1-8]){0,3}$/.test(item.t)) throw Error('Invalid run label');
      if (sample.lineLetters && requiredLetters(item.t) > sample.lineLetters) throw Error('Letter outside the set');
      const mark = optional ? 'seq:' + item.t.replaceAll('·', ',') : 'text:' + item.t;
      if (!Number.isInteger(slot) || cells[slot] !== null || !ringValues(mark, board.ring))
        throw Error('Invalid or conflicting written clue');
      cells[slot] = mark;
    }
    return sample;
  }
  const segments = board.ring === 'missing-segments' ? segmentKey(params, items) : undefined;
  const legend = segments?.read ?? (board.ring === 'visible-wall' ? directionLabels(h, w, items) :
    board.ring === 'directional-runs' ? sideClues(cells, items) : undefined);
  for (const entry of clues) {
    if (!Array.isArray(entry) || entry.length !== 2) throw Error('Unexpected clue');
    const [slot, values] = entry;
    if (!Number.isInteger(slot) || cells[slot] !== null || !Array.isArray(values) ||
        !Array.from(values).every(v => Number.isInteger(v) && v >= -2 && v <= 127))
      throw Error('Invalid or conflicting ring clue');
    const prefix = board.ring === 'paired-walls' ? 'text:' : 'seq:';
    const mark = legend ? legend(slot, values) : prefix + values.map(n => n === -1 ? '?' : n === -2 ? '+' : n).join(',');
    if (!ringValues(mark, board.ring)) throw Error('Invalid ring clue');
    cells[slot] = mark;
  }
  if (segments) return { h, w, cells, list: segments.list };
  if (board.grids && !board.background && !perimeterReading(board)) return { h, w, cells };
  if (board.list === 'fleet' || board.list === 'pairedPieces') {
    const panels = items.filter(item => item?.k === 'panel');
    const list = board.list === 'fleet' ? readFleet(panels, h * w) : panels.map(whitePieceName);
    if (!validList(board.list, list, h * w)) throw Error('Invalid piece stock');
    const background = readBackground(items.filter(item => item?.k !== 'panel'), h * w);
    if (cells.some((v, i) => v !== null && !background[i])) throw Error('Missing reserved clue cell');
    return { h, w, cells, list, background };
  }
  if (board.list === 'pentominoes') {
    const rooms = [], list = [];
    for (const item of items) {
      if (board.region && item?.k === 'region') {
        if (Object.keys(item).length !== 3 || item.v !== 0 || !Array.isArray(item.c)) throw Error('Invalid room');
        rooms.push(item.c);
      } else list.push(pieceName(item));
    }
    if (!validList(board.list, list, h * w) || (board.region && rooms.length !== list.length))
      throw Error('Unexpected piece stock');
    return { h, w, cells, list, ...(board.region && { borders: sampleBorders(h, w, rooms) }) };
  }
  if (board.list === 'stationDistances') {
    const labels = items.filter(item => item?.k === 'label');
    const label = labels[0];
    if (board.symbolReading !== 'station-network' || labels.length > 1 || (label &&
        (Object.keys(label).length !== 4 || !empty(label.c) || label.v !== 0 || typeof label.t !== 'string')))
      throw Error('Invalid distance table');
    const list = label ? label.t.split('\n') : [];
    placeCellHints(cells, items.filter(item => item?.k !== 'label'), board.symbolReading);
    if (!validList(board.list, list, h * w) || !enoughStations(list, cells.filter(c => c === stationToken).length))
      throw Error('Invalid distances or stations');
    return { h, w, cells, list };
  }
  if (board.list === 'words') {
    const label = items.find(item => item?.k === 'label');
    const list = typeof label?.t === 'string' ? label.t.slice(wordPrefix.length).split('  ') : [];
    if (!label || Object.keys(label).length !== 4 || !empty(label.c) || label.v !== 0 ||
        !validList(board.list, list, h * w) || label.t !== wordLabel(list).t)
      throw Error('Invalid word list');
    const rest = items.filter(item => item?.k !== 'label');
    if (rest.length + 1 !== items.length) throw Error('Duplicate word list');
    if (board.background) return { h, w, cells, list, background: readBackground(rest, h * w) };
    if (board.symbolReading) placeCellHints(cells, rest, board.symbolReading);
    else if (rest.length) throw Error('Unexpected word clue');
    return { h, w, cells, list };
  }
  if (board.list === 'dominoes') {
    if (!Array.isArray(params) || !params.length || params.length > 2 * h * w || params.length % 2 ||
        !Array.from(params).every(v => Number.isInteger(v) && v >= 1 && v <= 3)) throw Error('Invalid dominoes');
    const list = Array.from({ length: params.length / 2 }, (_, i) => params[2 * i] + '–' + params[2 * i + 1]);
    const [item] = items;
    if (items.length !== 1 || !item || Object.keys(item).length !== 4 || item.k !== 'label' ||
        item.v !== 0 || !empty(item.c) || item.t !== dominoData(list).items[0].t)
      throw Error('Inconsistent domino label');
    return { h, w, cells, list };
  }
  if (board.count && lineSettings(board.count)) {
    const fields = countKeys(board.count);
    if (!Array.isArray(params) || params.length !== fields.length) throw Error('Missing line settings');
    const values: RuleParameters = {};
    fields.forEach((key, i) => {
      if (!validCount(key, params[i], h * w)) throw Error('Invalid line setting');
      values[key] = params[i];
    });
    const expected = lineItems(board.count, params);
    const [item] = items;
    if (items.length !== expected.length || (expected.length && (!item || Object.keys(item).length !== 4 ||
        item.k !== 'label' || item.v !== 0 || !empty(item.c) || item.t !== expected[0].t)))
      throw Error('Inconsistent line label');
    return { h, w, cells, ...values };
  }
  if (board.count === 'wallEndpoints') {
    const [item] = items;
    if (items.length !== 1 || !item || Object.keys(item).length !== 4 || item.k !== 'label' ||
        !empty(item.c) || !validCount(board.count, item.v, h * w) || item.t !== endpointLabel(item.v).t)
      throw Error('Invalid endpoint count');
    return { h, w, cells, [board.count]: item.v };
  }
  if (board.guide) return { h, w, cells, guides: readGuideItems(board.guide, h, w, items) };
  if (board.nodeMode) return { h, w, cells, vertexClues: sampleNodes(h, w, items, board.nodeMode) };
  if (board.pairMode) return { h, w, cells, edgeClues: samplePairs(h, w, items, board.pairMode) };
  if (board.symbolReading) {
    const marks = perimeterReading(board) ? items.filter(item => item?.k !== 'out') : items;
    placeCellHints(cells, marks, board.symbolReading);
    if (board.symbolReading === 'toward-star' && !validSteps(cells, h, w)) throw Error('Invalid directions or target');
    if (!perimeterReading(board)) return { h, w, cells };
  }
  if (board.ring === 'paired-walls') return { h, w, cells, background: readWallHints(items, cells) };
  if (board.background === 'enclosed') return { h, w, cells, background: readPrintedClues(items, cells) };
  const rim = perimeterReading(board);
  let background: boolean[] | undefined;
  if (board.background) {
    const assigned = board.ring === 'assigned-runs' && board.list;
    const sites = items.filter(item => !(rim && item?.k === 'out') && !(assigned && item?.k === 'label'));
    background = readBackground(sites, h * w);
    if (assigned) {
      const labels = items.filter(item => item?.k === 'label');
      if (labels.length !== 1) throw Error('Expected one hint list');
      const list = assignedList(labels[0], h * w, background.filter(Boolean).length);
      return { h, w, cells, list, background };
    }
    if (board.background === 'clue-color' && background.some((on, slot) => on && cells[slot] === null))
      throw Error('Missing number for a colored clue');
    if (!rim) return { h, w, cells, background };
  }
  if (rim) {
    const symbolic = !!board.outsideSymbol;
    const outside = Array<string | number | null>(2 * (h + w)).fill(null);
    if (rim === 'balanced-counts' && items.length > 1) throw Error('Multiple pivots');
    for (const item of items) {
      if (board.symbolReading && item?.k === 'sym') continue;
      if (background && item?.k === 'grey') continue;
      if (!item || typeof item !== 'object' || item.k !== 'out' ||
          !Array.isArray(item.c) || item.c.length !== 2 || !Number.isInteger(item.v))
        throw Error('Unexpected outside hint');
      // A singleton uses the integer field. A group uses comma-separated
      // text and a zero placeholder. Do not accept ambiguous encodings.
      const text = symbolic && (!group || Object.hasOwn(item, 't'));
      if (Object.keys(item).length !== (text ? 4 : 3) ||
          (text && (item.v !== 0 || typeof item.t !== 'string' || (group && !item.t.includes(',')))))
        throw Error('Unexpected outside hint');
      const [edge, index] = item.c;
      const slot = Number.isInteger(edge) ? outsideSlot(h, w, perimeterSides[edge], index) : undefined;
      const value = text ? item.t : group ? String(item.v) : item.v;
      if (slot === undefined || outside[slot] !== null || !validOutside(h, w, slot, value, rim))
        throw Error('Invalid or conflicting outside hint');
      outside[slot] = value;
    }
    return { h, w, cells, outside, ...(background && { background }) };
  }
  if (!board.region && !board.partition && !board.outlines) return { h, w, cells };
  const dots = board.list === 'dotPatterns';
  const list = dots ? items.filter(item => item?.k === 'panel').map(readDotPanel) : undefined;
  if (dots && !validList('dotPatterns', list, h * w)) throw Error('Missing or invalid patterns');
  const rooms = items.filter(item => !dots || item?.k !== 'panel').map(item => {
    if (!item || typeof item !== 'object' || Object.keys(item).length !== 3 || item.k !== 'region' || item.v !== 0)
      throw Error('Unexpected region properties');
    return item.c;
  });
  if (board.outlines) return { h, w, cells, outlines: sampleOutlines(h, w, rooms) };
  const borders = sampleBorders(h, w, rooms);
  if (!board.partition) return { h, w, cells, borders };
  const expected = sampleBorders(h, w, fixedRooms(board.partition, h, w));
  if (borders.some((v, i) => v !== expected[i])) throw Error('Unexpected collection partition');
  return { h, w, cells, ...(list && { list }) };
}

// The worker uses row-major sample slots. No board keys enter this array.
function fixedRooms(partition: FixedPartition, h: number, w: number) {
  const style = partitionStyle(partition, h, w);
  if (!style) throw Error('Invalid partition dimensions');
  const down = h / style.blockRows, across = w / style.blockCols;
  const groups = Array.from({ length: down * across }, (): number[] => []);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const index = Math.floor(y / style.blockRows) * across + Math.floor(x / style.blockCols);
    groups[index].push(y * w + x);
  }
  return groups;
}

export function ringProblem(constraints: readonly Constraint[], puzzle: ProgramProblem) {
  return collectionExchange({ constraints, puzzle }).payload.puzzle;
}

/** The caller keeps the workspace order. Only the message crossing the
 * worker boundary and the corresponding response use provider order. */
export function collectionExchange(request: {
  constraints: readonly Constraint[]; puzzle: ProgramProblem; op?: string; state?: unknown;
}) {
  const plan = boardPlan(request.constraints, request.puzzle);
  if (!plan?.ring || !plan.sample) throw Error('Unsupported ring puzzle');
  const grids = plan.grids && gridOrder(plan.grids, plan.sample.h / plan.grids.partition.down);
  const shape = isFaceFormat(plan.ring) ? faceLayout(plan.ring, plan.sample) :
    plan.ring === 'inner-board-runs' ? embeddedLayout(plan.sample) :
    plan.ring === 'one-more-hint' && shapeLayout(plan.sample);
  const order = shape || grids;
  const puzzle = shape ? shape.puzzle : writePuzzle(plan, grids);
  const payload = order && 'state' in request
    ? { ...request, puzzle, state: order.state(request.state) } : { ...request, puzzle };
  return { payload, receive: order?.result ?? ((value: unknown) => value) };
}

function writePuzzle(plan: ProgramBoardPlan, order?: ReturnType<typeof gridOrder>) {
  if (!plan.ring || !plan.sample) throw Error('Missing ring board');
  const { ring } = plan;
  const { h, w, cells } = plan.sample;
  const clues: [number, number[]][] = [];
  const wire = { topo: plan.ringGrid ?? 'square', size: h, h, w, m: ringMode(plan), clues, params: [] };
  if (ring === 'quadrant-hints') return { ...wire, ...writeQuadrantSample(h, w, cells) };
  if (plan.ring === 'boundary-runs' && plan.sample.boundaryRuns)
    return { ...wire, items: boundaryRunItems(h, w, plan.sample.boundaryRuns) };
  if (plan.sheets) {
    const items = writeSheets(plan.sheets, h, plan.sample.sheets);
    return order ? order.writeDiagrams(items, plan.sample.background) : { ...wire, items };
  }
  if (ring === 'listed-runs') return { ...wire, items: writeListedRuns(plan.sample) };
  if (plan.fold) return { ...wire, items: writeFoldedHints(plan.sample) };
  if (ring === 'concentric-runs') return { ...wire, ...writeConcentricHints(plan.sample) };
  if (ring === 'printed-runs') return { ...wire, items: plateItems(plan.sample) };
  if (usesWhiteDigits(plan.count)) return { ...wire, ...digitPanel(plan.sample, plan.count) };
  if (ring === 'paired-walls' && plan.sample.background) return { ...wire, ...wallHints(cells, plan.sample.background) };
  if (isWritten(ring) || ring === 'optional-runs') {
    const style = isWritten(ring) ? writtenReadings[ring].style : undefined;
    const kind = ring === 'optional-runs' ? 'sym' : 'ctext';
    const items = cells.flatMap((value, slot) => {
      if (value === null) return [];
      const values = ringValues(value, ring);
      if (!values) throw Error('Invalid written token');
      return [{ k: kind, c: [slot], v: 0, t: values.join('·') }];
    });
    if (plan.count === 'lineLetters' && plan.sample.lineLetters) {
      const params = [plan.sample.lineLetters];
      return { ...wire, cs: style, params, items: [...lineItems(plan.count, params), ...items] };
    }
    return { ...wire, ...(style && { cs: style }), items };
  }
  if (isDirectionFormat(ring)) {
    const items = cells.flatMap((value, slot) => {
      if (value === null) return [];
      const text = ringValues(value, ring)?.[0];
      if (typeof text !== 'string') throw Error('Invalid direction clue');
      const { numbers, item } = ring === 'visible-wall' ? directionClue(slot, w, text) : sideClue(slot, text);
      if (numbers) clues.push([slot, numbers]);
      return item ? [item] : [];
    });
    const style = directionFormats[ring].style;
    return { ...wire, ...(style && { cs: style }), items };
  }
  const symbols: (CellHint['item'] & { c: number[] })[] = [];
  cells.forEach((value, slot) => {
    if (value === null) return;
    const hint = readCellHint(value, plan.symbolReading);
    if (hint) {
      const entries = hint.directions ? stepItems(hint) : [hint.item];
      for (const item of entries) symbols.push({ ...item, c: [slot] });
      return;
    }
    const numbers = ringValues(value, ring);
    if (!numbers) throw Error('Invalid ring token');
    clues.push([slot, numbers.map(n => {
      if (n === '?') return -1;
      if (n === '+') return -2;
      if (typeof n !== 'number') throw Error('Unexpected clue token');
      return n;
    })]);
  });
  if (ring === 'missing-segments') {
    if (!validList('segmentMasks', plan.sample.list, h * w)) throw Error('Missing segment key');
    return { ...wire, ...segmentProblem(clues, plan.sample.list) };
  }
  if (order && !perimeterReading(plan)) return order.write(clues, plan.sample.background, plan.sample.list);
  if (plan.nodeMode && plan.sample.vertexClues) {
    const items = nodeItems(w, plan.sample.vertexClues, plan.nodeMode);
    const style = nodeLayout(plan.nodeMode)?.style;
    return { ...wire, ...(style && { cs: style }), items };
  }
  if (plan.pairMode && plan.sample.edgeClues) {
    const items = pairItems(h, w, plan.sample.edgeClues, plan.pairMode);
    return { ...wire, items };
  }
  if (plan.list === 'stationDistances') {
    const { list } = plan.sample;
    if (plan.symbolReading !== 'station-network' || !validList(plan.list, list, h * w) ||
        !enoughStations(list, symbols.length)) throw Error('Invalid distances or stations');
    const labels = list.length ? [{ k: 'label', c: [], v: 0, t: list.join('\n') }] : [];
    return { ...wire, items: [...symbols, ...labels] };
  }
  if (plan.list === 'words') {
    if (!validList(plan.list, plan.sample.list, h * w)) throw Error('Missing word list');
    const c = plan.sample.background?.flatMap((marked, slot) => marked ? [slot] : []);
    const items = [wordLabel(plan.sample.list), ...symbols];
    if (c?.length) items.push({ k: 'grey', c, v: 0 });
    return { ...wire, items };
  }
  if (plan.list === 'dominoes') {
    if (!validList(plan.list, plan.sample.list, h * w)) throw Error('Missing dominoes');
    return { ...wire, ...dominoData(plan.sample.list) };
  }
  if (plan.count && lineSettings(plan.count)) {
    const sample = plan.sample;
    const params = countKeys(plan.count).map(k => {
      const value = sample[k];
      if (!validCount(k, value, h * w)) throw Error('Missing line setting');
      return value;
    });
    return { ...wire, params, items: lineItems(plan.count, params) };
  }
  if (plan.count === 'wallEndpoints' && plan.sample.wallEndpoints !== undefined)
    return { ...wire, items: [endpointLabel(plan.sample.wallEndpoints)] };
  if (plan.guide && plan.sample.guides) {
    const kind = plan.guide;
    return { ...wire, items: plan.sample.guides.map(c => ({ k: kind, c, v: 0 })) };
  }
  if (plan.symbolReading && !perimeterReading(plan)) return { ...wire, items: symbols };
  let mask: { k: string; c: number[]; v: number }[] = [];
  if (plan.sample.background) {
    if (plan.background === 'enclosed') return { ...wire, ...printedClues(plan.sample.background, clues) };
    const c = plan.sample.background.flatMap((marked, slot) => marked ? [slot] : []);
    const items = plan.background === 'clue-color' ? c.map(slot => ({ k: 'grey', c: [slot], v: 0 })) :
      c.length ? [{ k: 'grey', c, v: 0 }] : [];
    if (plan.list === 'fleet') {
      if (!validList(plan.list, plan.sample.list, h * w)) throw Error('Missing fleet');
      return { ...wire, items: [...items, fleetItem(plan.sample.list)] };
    }
    if (ring === 'assigned-runs' && plan.sample.list)
      return { ...wire, items: [...items, assignedLabel(plan.sample.list)] };
    if (!perimeterReading(plan)) return { ...wire, items };
    mask = items;
  }
  if (perimeterReading(plan) && plan.sample.outside) {
    const group = isHintGroup(plan.outsideSymbol) ? hintGroups[plan.outsideSymbol] : undefined;
    const items = plan.sample.outside.flatMap((v, slot) => {
      if (v === null) return [];
      const at = readOutsideSlot(h, w, slot);
      if (!at) throw Error('Invalid perimeter');
      const text = typeof v === 'string' && (!group || v.includes(','));
      return [{ k: 'out', c: [perimeterSides.indexOf(at.side), at.index],
        ...(text ? { v: 0, t: v } : { v: Number(v) }) }];
    });
    if (order) return { ...order.write(clues), items };
    return { ...wire, ...(group && { cs: group.style }), items: [...mask, ...symbols, ...items] };
  }
  const rooms = plan.sample.outlines ?? (plan.partition ? fixedRooms(plan.partition, h, w) :
    plan.region ? sampleRooms(h, w, plan.sample.borders, true) : []);
  const items = rooms.map(c => ({ k: 'region', c, v: 0 }));
  if (plan.list === 'dotPatterns') {
    if (!validList(plan.list, plan.sample.list, h * w)) throw Error('Invalid dot patterns');
    return { ...wire, size: w, items: [...items, ...plan.sample.list.map(dotPanel)] };
  }
  if (plan.list === 'pentominoes') {
    if (!validList(plan.list, plan.sample.list, h * w)) throw Error('Invalid piece stock');
    return { ...wire, items: [...items, ...plan.sample.list.map(pieceItem)] };
  }
  return { ...wire, items };
}

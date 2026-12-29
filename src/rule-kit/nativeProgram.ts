import { inputProjection } from './shared/board';
import { faceMesh, isFaceFormat } from '../constraints/helpers/faceMesh.js';
import { hexRoomTargets } from '../constraints/helpers/hexRoomBorders.js';
import { pairWindows, panelAt } from '../constraints/helpers/gridWindows.js';
import { gridDigitMax } from '../constraints/helpers/numberSpec.js';
import { roomHint } from './valueDigits.js';
import { allowedInQuadrant, cellQuadrant } from '../constraints/helpers/quadrantHints.js';
import { enoughStations, stationToken } from '../constraints/helpers/stationDistances.js';
import type { BoundaryRuns } from '../constraints/helpers/boundaryRuns.js';
import { projectBoundaryRuns } from './boundarySlots';
import { copySheets, validDestinations } from '../constraints/helpers/clueSheets.js';
import { withTargets } from '../constraints/helpers/gridTransfer.js';
import { pairedHintsMatch } from '../constraints/helpers/cluePairs.js';
import { projectGuides } from '../constraints/helpers/cellGuides.js';
import { outsideSlot, perimeterSides } from '../constraints/helpers/perimeter';
import { isWritten } from '../constraints/helpers/writtenClues';
import { fitsBoard } from '../constraints/helpers/boardBounds.js';
import { outlineSlots, RoomDigitOverflow } from './rooms';
import { partitionStyle, type FixedPartition } from '../constraints/helpers/fixedPartition';
import { fitsSegmentKey } from '../constraints/helpers/segmentClues';
import { validSteps } from '../constraints/helpers/stepHints';
import { isRelationReading, validLandmarks } from '../constraints/helpers/relationMarks.js';
import { placedCellHint, symbolSet } from '../constraints/helpers/cellHints';
import { boundaryChoices } from '../types/boundaryClue.js';
import { isRingInput, writtenTool } from './ringPlan';
import { programInput, type ProgramSource } from './branchExamples';
import { digitLimits } from './answerPlan';
import { matchingOutputs, pathActions } from './answerLayers.js';
import { areaArrowKey } from './areaArrow';
import { isBoundaryTool, isVertexTool } from './cluePlan.js';
import { projectBoundaryClues } from './edgeClues';
import type { GridConfig, PuzzleElements } from '../types';
import { restoreSolution, type NativeLayer } from './programResult';
import { createEmptyElements } from '../store/slices/elements/state';
import { projectVertexClues } from './vertexClues';
import { arrowCounts } from '../constraints/helpers/arrowCounts';
import { lattice, cellLabels, blackCells, borders, pair } from '../constraints/helpers/lattice';
import { lineLayout } from './lineSlots';
import { markedRoutes } from './markedPairs';
import { numberRooms } from '../constraints/helpers/numberRooms';
import { getLitsMappedRooms } from '../constraints/helpers/lits';
import { acceptsBackground } from '../constraints/helpers/cellBackground';
import { isTextRing, readRingInput } from '../constraints/helpers/runValues';
import { outsideClues, ringClues } from '../constraints/helpers/runClues';
import { siteMark } from '../constraints/helpers/digitSites.js';
import { grayClueColor, boardPlan, fixedAppearance, overlaySeparator, boardForRelation, digitCells } from './boardPlan.js';
import { boardCounts, countKeys, type RuleParameters } from '../constraints/helpers/boardCounts.js';
import { onlyMarks, validateBoardInput } from './boardInput';
import type { Constraint } from './sets';

function matchesPartition(partition: FixedPartition, grid: GridConfig) {
  const style = partitionStyle(partition, grid.rows, grid.cols);
  return !!style && grid.gridType === 'square' && grid.showGrid === style.showGrid &&
    grid.gridStyle === style.gridStyle && grid.blockRows === style.blockRows && grid.blockCols === style.blockCols;
}

type Clue = string | number | null;
export type ProgramProblem = RuleParameters & {
  h: number; w: number; cells: Clue[];
  variants?: string[];
  bounds?: import('../constraints/helpers/sightClues.js').SightClue[];
  outlines?: number[][];
  guides?: number[][];
  background?: boolean[];
  borders?: number[]; outside?: Clue[]; vertexClues?: Clue[];
  boundaryRuns?: BoundaryRuns;
  edgeClues?: Clue[];
  triangleClues?: Clue[];
  secondCells?: Clue[];
};
const layers = new Set(['shade', 'value', ...Object.keys(pathActions)]);
export const nativeLayer = (layer: string): layer is NativeLayer => layers.has(layer);
const numeric = new Set(['number', 'number-zero', 'neighbor-count', 'ingredient-number', 'area-total', 'side-count', 'wall-number', 'bridge-count']);
const inputs = new Set([...numeric, 'region', 'one-plus', 'circle', 'white', 'black', 'wall', 'sea', 'gray', 'unused', 'question',
  'arrow-number', 'clone-arrow', 'ring-runs', 'outside-sum', 'outside-runs', 'outside-number-zero', 'split-counts']);

function requireBoard<T>(value: T | null | undefined): T {
  if (value == null) throw Error('Invalid or unresolved puzzle geometry or clue');
  return value;
}

export function nativeShape(constraints: readonly Constraint[]) {
  const tools = new Set<string>(), outputs = new Set<NativeLayer>();
  const actions: string[] = [];
  let numberedRooms = false;
  // An orphaned placement cannot degrade to the bare numeric tool, even
  // when the missing input was the only one that carried a scalar clue.
  const needsRing = constraints.some(c => c.type === 'rule' && c.rule.type === 'tapaBoard');
  const plan = needsRing ? boardPlan(constraints) : undefined;
  const relation = constraints.some(c => c.type === 'relation') ? boardForRelation(constraints) : undefined;
  if (needsRing && !plan?.ring) return null;
  if (relation?.shared) {
    const { shared } = relation;
    // Only matching profiles can use nonstandard answer layers. The
    // legacy cell/path reader deliberately keeps its smaller vocabulary.
    if (!shared.layers.every(layer => nativeLayer(layer) ||
        layer === 'vertexMark' && shared.topology === 'vertex' ||
        layer === 'triangleShade' && shared.topology === 'triangle-four' ||
        layer === 'cellArc' && shared.topology === 'cell-arcs'))
      return null;
    return { tools: new Set(shared.tools), outputs: new Set(shared.layers), numberedRooms: false, lamps: false };
  }
  for (const c of constraints) {
    if (c.type === 'tool') {
      if (isRingInput(c.tool)) {
        if (!plan?.ring) return null;
        if (plan.nodeMode || plan.ring === 'boundary-runs') tools.add(c.tool);
        if (plan.pairMode) for (const mark of boundaryChoices(plan.pairMode)) tools.add('edge-' + mark);
        if (plan.symbolReading) tools.add(symbolSet(plan.symbolReading).tool);
        if (plan.symbolReading === 'toward-star') tools.add('star');
        if (plan.background) tools.add('gray');
        if (plan.ring === 'optional-runs') tools.add('ring-runs');
        if (isWritten(plan.ring)) tools.add(writtenTool);
        if (plan.runCount) tools.add('outside-number-zero');
        if (plan.outsideSymbol) tools.add('outside-symbol');
        if (plan.region) tools.add('region');
        if (plan.list) tools.add(plan.list);
        if (plan.sheets) tools.add(plan.sheets);
        for (const field of countKeys(plan.count)) tools.add(field);
        if (plan.guide) tools.add('special-' + plan.guide);
        if (plan.outlines) tools.add('cage');
        continue;
      }
      if (c.tool === 'outside-question') {
        if (relation?.runCount !== 'question-count') return null;
      } else if (c.tool === 'tree' || c.tool === 'boat') {
        if (!relation?.fixed.includes(c.tool)) return null;
      } else if (c.tool === 'corner-count') {
        if (relation?.number !== c.tool) return null;
      } else if (c.tool === 'vertex-question') {
        if (!relation?.vertices.includes('question')) return null;
      } else if (c.tool === 'star') {
        if (!relation?.fixed.includes('star') && relation?.symbolReading !== 'guide-marks') return null;
      } else if (!inputs.has(c.tool) && !isVertexTool(c.tool) && !isBoundaryTool(c.tool) &&
          !isRelationReading(relation?.symbolReading) && !relation?.joinMarks && relation?.answer !== 'number') return null;
      tools.add(c.tool === 'outside-number' && relation?.runCount === 'heights' ? 'outside-number-zero' : c.tool);
    } else if (c.type === 'action') {
      actions.push(c.action);
    } else if (c.type === 'output') {
      if (!nativeLayer(c.layer) || outputs.has(c.layer)) return null;
      outputs.add(c.layer);
    } else if (c.type === 'rule' && c.rule.type === 'numberRange' && c.rule.max === 'sudoku') {
      numberedRooms = true;
    }
  }
  if (!outputs.size || actions.length && !matchingOutputs(actions, [...outputs])) return null;
  // Older relation-only records do not include an action.
  const lamps = actions.length ? actions.includes('lamp') : tools.has('wall') && relation?.answer !== 'tiles';
  return { tools, outputs, numberedRooms, lamps };
}

/** This boundary accepts only the explicit Grid projection from solverBoard.
 * Use its matching result() method to restore Topology references. */
export function prepareRuleBoard(source: ProgramSource, grid: GridConfig, problem: PuzzleElements) {
  const { constraints, variants, relationPlan } = programInput(source);
  const { tools, outputs: declared, numberedRooms, lamps } = requireBoard(nativeShape(constraints));
  const plan = relationPlan ?? boardPlan(constraints);
  if (plan && !fitsBoard(plan.bounds, grid)) throw Error('Unsupported board size or shape');
  const ctx = { grid, topology: null, referenceMode: 'grid' as const, puzzle: { problem, answer: createEmptyElements() } };
  if (plan?.shared) {
    const view = inputProjection(ctx, plan.shared, 'constraints' in source ? source.inputs : undefined);
    const puzzle: ProgramProblem = view.data;
    return { plan, result: view.result, request: { op: 'analyze', constraints, puzzle },
      answerCells: puzzle.cells, limits: undefined };
  }
  const names = [...declared];
  if (!names.every(nativeLayer)) throw Error('Missing installed input layout');
  const outputs = new Set(names);
  const b = requireBoard(lattice(ctx));
  const { h, w, rows } = b;
  if (rows.some(row => row.length !== w) || b.cells.size !== h * w) throw Error('Incomplete rectangular board');
  const keys = rows.flat();
  if (plan?.hexRooms) {
    onlyMarks(problem, ['lines']);
    const sides = requireBoard(hexRoomTargets(b, problem.lines));
    const { active } = faceMesh('hex-rooms', h, w);
    // Engine expects null clues at the padded corners. Kit treats them as
    // excluded for both answer input and result projection.
    const answerCells = keys.map((_, i) => active.has(i) ? null : 'unused');
    const puzzle: ProgramProblem = { h, w, cells: keys.map(() => null), variants,
      borders: sides.map(side => Number(side.lineId !== undefined)) };
    const result = (data: unknown) => restoreSolution({
      outputs, plan, cells: answerCells, keys, black: new Set(), settings: puzzle, lamps, bridges: false,
      routes: () => { throw Error('Unexpected path on a room board'); },
    }, data);
    return { plan, request: { op: 'analyze', constraints, puzzle }, result, limits: undefined, answerCells };
  }
  if (plan?.partition && !matchesPartition(plan.partition, grid)) throw Error('Unexpected fixed partition');
  const bounds = plan && validateBoardInput(plan, problem, keys);
  const edges = requireBoard(borders(ctx, b, problem));
  const layout = lineLayout(ctx, rows, edges, plan?.cellOrder);
  const { pairs } = layout;
  const labels = requireBoard(cellLabels(b, problem)), black = requireBoard(blackCells(b, problem));
  if (plan?.ring === 'missing-segments' && !fitsSegmentKey(labels.values())) throw Error('Too many segment patterns');
  const marks = new Map<string, Clue>();
  const colored = new Set<string>();
  function mark(id: string, clue: Clue) {
    if (!b.cells.has(id)) throw Error('Missing clue cell');
    const prior = marks.get(id);
    if (plan?.numeric?.overlay === 'black' && (clue === 'white' || clue === 'black')) {
      if (colored.has(id)) throw Error('Duplicate area color');
      colored.add(id);
      // The provider writes a numbered white clue as just its number.
      if (clue === 'white' && typeof prior === 'number') return;
    }
    if (prior === undefined) marks.set(id, clue);
    else {
      const overlay = plan?.numeric?.overlay;
      const separator = overlaySeparator(overlay, clue);
      if (!separator || (typeof prior !== 'number' && (prior !== 'question' || overlay === 'chain')))
        throw Error('Conflicting clue');
      marks.set(id, String(clue) + separator + (prior === 'question' ? '?' : prior));
    }
  }
  if (tools.has('clone-arrow')) {
    if (!plan?.areaArrow) throw Error('Unsupported area arrow tools');
    for (const clue of Object.values(problem.numbers)) mark(clue.cellId, areaArrowKey(clue));
  } else if (plan?.ring) {
    // Board input has been restricted to unique, centered cell labels.
    for (const [id, label] of labels) {
      if (plan.ring === 'quadrant-hints' && !allowedInQuadrant(cellQuadrant(b, id), label))
        throw Error('Clue in the wrong quadrant');
      const values = requireBoard(readRingInput(label, plan.ring));
      mark(id, (isTextRing(plan.ring) ? 'text:' : 'seq:') + values.join(','));
    }
  } else if (tools.has('ring-runs')) {
    for (const [id, run] of requireBoard(ringClues(b, labels, problem))) mark(id, 'seq:' + run.join(','));
  } else if (tools.has('arrow-number')) {
    for (const [id, { ray, value }] of requireBoard(arrowCounts(b, problem))) {
      if (!ray.name || value === '?') throw Error('Incomplete arrow');
      mark(id, ray.name + ':' + value);
    }
  } else {
    const prefix = roomHint(plan?.numeric);
    const number = !!plan?.numeric || plan?.number === 'corner-count' || Array.from(tools).some(tool => numeric.has(tool));
    for (const [id, value] of labels) {
      if (prefix) {
        if (!plan?.numeric || Number(value) > gridDigitMax(plan.numeric, h, w)) throw Error('Room hint out of range');
        mark(id, prefix + ':' + value);
      } else if (value === '1+' && tools.has('one-plus')) mark(id, 'one-plus');
      else if (value === '?' && tools.has('question')) mark(id, 'question');
      else if ((value === '○' || value === '?') && tools.has('circle') && plan?.answer !== 'number') mark(id, 'circle');
      else if (number && /^(?:0|[1-9]\d*)$/.test(value) && Number(value) <= 65535) mark(id, Number(value));
      else throw Error('Unsupported number');
    }
  }
  const fixedSymbols = plan?.relation && !plan.symbolReading && !plan.vertices.length
    ? plan.fixed.filter(t => fixedAppearance(t).symbolType) : undefined;
  for (const symbol of Object.values(problem.symbols)) {
    if (plan?.ring === 'boundary-runs' || (symbol.pointType === 'vertex' && plan?.vertices.length)) continue;
    if (plan?.relation && (symbol.pointType !== 'cell' || symbol.layer !== 'problem')) throw Error('Invalid cell clue');
    if (plan?.answer === 'number' && plan.digits.sites) {
      const token = siteMark(plan.digits.sites, symbol);
      if (!token) throw Error('Invalid number site');
      mark(symbol.cellId, token);
      continue;
    }
    if (fixedSymbols) {
      const choices = fixedSymbols.filter(t => symbol.symbolType === fixedAppearance(t).symbolType);
      if (choices.length !== 1 || symbol.rotation !== 0 ||
          symbol.directions !== undefined || symbol.directionAngles !== undefined) throw Error('Invalid fixed symbol');
      mark(symbol.cellId, choices[0]);
      continue;
    }
    if (symbol.pointType && symbol.pointType !== 'cell') throw Error('Unsupported symbol target');
    if (plan?.symbolReading) {
      const hint = placedCellHint(symbol, plan.symbolReading);
      if (symbol.pointType !== 'cell' || symbol.layer !== 'problem' || !hint) throw Error('Unsupported cell symbol');
      mark(symbol.cellId, hint.token);
      continue;
    }
    const light = ['circle', 'circle-empty', 'circle-unshade'].includes(symbol.symbolType);
    const dark = ['circle-filled', 'circle-shade'].includes(symbol.symbolType);
    if ((plan?.ring === 'one-more-hint' || plan?.answer === 'number') && (symbol.layer !== 'problem' || symbol.rotation !== 0))
      throw Error('Invalid excluded cell');
    if (symbol.symbolType === 'line-d2' && symbol.pointType === 'cell' && plan?.fixed.includes('unused')) mark(symbol.cellId, 'unused');
    else if (symbol.symbolType === 'cross' && symbol.pointType === 'cell' && plan?.fixed.includes('cross')) mark(symbol.cellId, 'cross');
    else if (light && tools.has('white')) mark(symbol.cellId, 'white');
    else if (dark && tools.has('black')) mark(symbol.cellId, 'black');
    else if (light && tools.has('circle')) mark(symbol.cellId, 'circle');
    else throw Error('Unsupported symbol');
  }
  const sites = new Set<string>();
  if (plan?.fixed.includes('gray')) for (const s of Object.values(problem.surfaces)) {
    if (s.color.toLowerCase() !== grayClueColor) continue;
    if (!b.cells.has(s.cellId)) throw Error('Unresolved background');
    if (plan.background) sites.add(s.cellId);
    else mark(s.cellId, 'gray');
  }
  for (const id of black) {
    if (tools.has('wall')) {
      if (!labels.has(id)) mark(id, 'wall');
    } else if (tools.has('sea')) mark(id, 'sea');
    else if (tools.has('unused')) mark(id, 'unused');
    else throw Error('Unsupported fixed shading');
  }
  for (const { cellId, horizontal, vertical } of Object.values(problem.clueCells ?? {})) {
    if (!tools.has('split-counts') || [horizontal, vertical].some(n =>
        n != null && (!Number.isInteger(n) || n < 1 || n > 45))) throw Error('Invalid split sums');
    mark(cellId, horizontal == null && vertical == null ? 'unused' : `seq:${vertical ?? '?'},${horizontal ?? '?'}`);
  }
  const puzzle: ProgramProblem = { h, w, cells: keys.map(id => marks.get(id) ?? null) };
  // Sight clues stay separate in the provider input. Only the answer
  // projection needs their fixed color, including cells without circles.
  if (plan?.symbolReading === 'bend-arrows' && problem.ruleParameters?.shape)
    puzzle.shape = problem.ruleParameters.shape;
  const answerCells = bounds ? puzzle.cells.slice() : digitCells(plan, puzzle.cells);
  if (bounds) {
    puzzle.bounds = bounds;
    for (const { cell } of bounds) answerCells[cell] ??= 'white';
  }
  if (plan?.ring === 'one-more-hint' && !puzzle.cells.includes(null)) throw Error('No active cells');
  if (plan?.cluePair && !pairedHintsMatch(plan.cluePair, h, w, puzzle.cells)) throw Error('Asymmetric clues');
  if (!validLandmarks(plan?.symbolReading, puzzle.cells)) throw Error('Duplicate endpoint or star');
  if (plan?.symbolReading === 'toward-star' && !validSteps(puzzle.cells, h, w)) throw Error('Invalid directions or target');
  if (variants) puzzle.variants = variants;
  if ([...sites].some(id => !acceptsBackground(plan?.background, marks.get(id))))
    throw Error('Missing number for a colored clue');
  if (plan?.background) puzzle.background = keys.map(id => sites.has(id));
  const background = withTargets(plan?.background, h, w, puzzle.background);
  if (plan?.sheets && problem.ruleParameters?.sheets) puzzle.sheets = copySheets(problem.ruleParameters.sheets);
  if (plan?.grids?.sheets === 'distribute-hints' && !validDestinations(h, puzzle.sheets, puzzle.background))
    throw Error('Each destination needs a different clue in the diagram');
  if (plan?.list && problem.ruleParameters?.list) puzzle.list = [...problem.ruleParameters.list];
  if (plan?.list === 'stationDistances' &&
      (!puzzle.list || !enoughStations(puzzle.list, puzzle.cells.filter(c => c === stationToken).length)))
    throw Error('Expected at least two stations and one for each city');
  if (plan?.ring === 'assigned-runs' && plan.list && sites.size !== puzzle.list?.length)
    throw Error('Expected one clue for each gray site');
  for (const field of countKeys(plan?.count)) puzzle[field] = problem.ruleParameters?.[field] ?? boardCounts[field].initial;
  if (plan?.background === 'reserved' && puzzle.cells.some((value, i) => value !== null && !puzzle.background?.[i]))
    throw Error('Missing reserved clue cell');
  if (isFaceFormat(plan?.ring)) {
    const mesh = faceMesh(plan.ring, h, w);
    for (const [i, value] of puzzle.cells.entries()) {
      if (mesh.active.has(i)) continue;
      if (value !== null) throw Error('Clue outside mesh');
      puzzle.cells[i] = 'unused';
    }
  }
  if (plan?.ring === 'inner-board-runs') {
    const windows = pairWindows(h, w);
    for (let i = 0; i < keys.length; i++) {
      if (panelAt(windows, Math.floor(i / w), i % w) >= 0) continue;
      if (puzzle.cells[i] !== null || puzzle.background?.[i]) throw Error('Clue between panels');
      puzzle.cells[i] = 'unused';
    }
  }
  if (plan?.ring === 'boundary-runs') puzzle.boundaryRuns = projectBoundaryRuns(grid, problem, rows, edges);
  if (plan?.vertices.length) puzzle.vertexClues = projectVertexClues(grid, problem, plan.vertices);
  else if ([...tools].some(isVertexTool)) throw Error('Unsupported vertex tools');
  if (plan?.guide) puzzle.guides = projectGuides(plan.guide, rows, problem.specials);
  if (plan?.outlines) {
    const groups = Object.entries(problem.cages).map(([id, cage]) => {
      if (id !== cage.id || cage.layer !== 'problem' || cage.label !== undefined || !Array.isArray(cage.cells) ||
          cage.style !== 'solid' || cage.color !== '#000000') throw Error('Invalid outline');
      return cage.cells;
    });
    puzzle.outlines = outlineSlots(rows, groups);
    if (plan.ring === 'printed-runs' && puzzle.outlines.some(pair =>
      pair.length !== 2 || pair.some(slot => puzzle.cells[slot] !== null))) throw Error('Invalid plate');
  }
  if (plan?.typedEdges) puzzle.edgeClues = projectBoundaryClues(problem, edges, pairs, plan.pairMode);
  else if ([...tools].some(isBoundaryTool)) throw Error('Unsupported boundary tools');
  else if (tools.has('region')) {
    const map = problem.roomMap;
    if (map && Object.keys(map).length) requireBoard(getLitsMappedRooms(ctx, b));
    const walls = numberedRooms ? requireBoard(numberRooms(ctx, b, black)).blocked : edges.blocked;
    const dividers = pairs.map(([a, c]) => Number(walls.has(pair(a, c)) || !!map && map[a] !== map[c]));
    if (!plan?.optionalRooms || dividers.some(Boolean)) puzzle.borders = dividers;
  } else if (edges.blocked.size) throw Error('Unsupported room boundary');
  for (const kind of ['outside-sum', 'outside-runs', 'outside-number-zero', 'outside-symbol'] as const) if (tools.has(kind)) {
    const reading = kind === 'outside-symbol' ? requireBoard(plan?.outsideSymbol) : plan?.runCount ?? kind;
    const outside = requireBoard(outsideClues(problem, reading, h, w));
    const rim = Array<Clue>(2 * (w+h)).fill(null);
    for (const side of perimeterSides) {
      for (const [index, run] of outside.sides[side]) {
        const slot = requireBoard(outsideSlot(h, w, side, index));
        if (reading === 'position-sum' || reading === 'question-count') {
          rim[slot] = run[0] === '?' ? 'question' : run[0];
          continue;
        }
        if (kind === 'outside-sum' && marks.has(side === 'left' ? rows[index][0] : rows[0][index])) throw Error('Blocked outside sum');
        if (kind === 'outside-number-zero' || run[0] !== 0) rim[slot] = kind === 'outside-runs' ? 'seq:' + run.join(',') : run[0];
      }
    }
    puzzle.outside = rim;
  }
  const limits = plan?.answer === 'number' ? digitLimits(plan.digits, { ...puzzle, cells: answerCells }) : undefined;
  if (limits && plan?.numeric?.clueFrame !== 'black') {
    for (const [i, clue] of answerCells.entries()) {
      if (typeof clue !== 'number' || clue <= limits[i]) continue;
      if (plan?.symbolReading === 'wall-arrows')
        throw new RoomDigitOverflow(b, keys[i], 'problem', clue, limits[i]);
      throw Error('Given exceeds its range');
    }
  }

  const bridges = tools.has('bridge-count');
  function result(data: unknown) {
    return restoreSolution({
      outputs, plan, cells: answerCells, keys, black, limits, background, lineDigits: puzzle.lineDigits,
      settings: puzzle,
      lamps, bridges,
      routes: layer => plan?.joinMarks ? markedRoutes(grid, puzzle.vertexClues) :
        layout.routes(layer, bridges ? labels : undefined),
    }, data);
  }
  return { plan, request: { op: 'analyze', constraints, puzzle }, result, limits, answerCells };
}

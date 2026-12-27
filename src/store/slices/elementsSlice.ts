import { pencilTips } from '../../constraints/helpers/pencilMarks';
import { boxMark } from '../../constraints/helpers/boxMarks';
import { isArrowPuzzle } from '../../constraints/schemas/arrowClues';
import { curveClues, curveModels } from '../../constraints/helpers/curves';
import { shipPart } from '../../constraints/helpers/fleet';
import { shapeBank } from '../../constraints/helpers/shapeBank';
import { growthMark, validGrowth } from '../../constraints/helpers/growth';
import { contactValue, guideDirection, guideSymbol, mazeCode, mazeSymbol, pointSites, validCountDirection } from '../../constraints/helpers/fillMarks';
import { coffeeCircles, hasCirclePaths } from '../../constraints/helpers/circlePaths';
import { contactClue, countedArrow, fillQuota, symbolFill } from '../../constraints/schemas/coloring';
import { vertexRows } from '../../constraints/helpers/vertexRows';
import { readVertexSymbol } from '../../utils/vertexClueSymbols';
import { circleClue } from '../../utils/circleClues';
import { hasFace, isFaceFormat, workspaceFace } from '../../constraints/helpers/faceMesh.js';
import { edgeChoice } from '../../constraints/helpers/edgeChoice';
import { hexRoomSide, hexRoomTargets } from '../../constraints/helpers/hexRoomBorders.js';
import { onPanel } from '../../constraints/helpers/gridWindows.js';
import { allowedInQuadrant, cellQuadrant } from '../../constraints/helpers/quadrantHints';
import { readBoundaryRun } from '../../constraints/helpers/boundaryRuns';
import { getEdgeIndexById, getVertexIndexById } from '../../utils/gridUtils';
import { pairedSites, relatedNumbers } from './pairedNumbers';
import { neededDigit, usesWhiteDigits } from '../../constraints/helpers/whiteDigits.js';
import { requiredLetters } from '../../constraints/helpers/cellLetters';
import { fitsSegmentKey } from '../../constraints/helpers/segmentClues';
import { cardinalSteps, goalMark } from '../../constraints/helpers/stepHints';
import { arrowValue, isRelationReading } from '../../constraints/helpers/relationMarks';
import { siteMark, siteRole } from '../../constraints/helpers/digitSites';
import { sharesDigit } from '../../constraints/helpers/numberSpec';
import { locksCell, placedCellHint } from '../../constraints/helpers/cellHints';
import { isGridTransfer, transferCell } from '../../constraints/helpers/gridTransfer';
import { acceptsBackground, fixesWhiteCell, lockedByBackground, grayClueColor, needsNumber } from '../../constraints/helpers/cellBackground';
import { copySheets, validSheets } from '../../constraints/helpers/clueSheets';
import { validList } from '../../constraints/helpers/boardLists';
import { countKeys, validCount, type RuleParameters } from '../../constraints/helpers/boardCounts';
import { directionTarget } from '../../utils/directionSymbols';
import { readRingInput, validStoredRing } from '../../constraints/helpers/runValues';
import { readOutsideSymbol } from '../../constraints/helpers/outsideSymbol';
import { allowedSides, isOutsideSymbol, leadingSide, outsideLimit, outsidePositions, sideAxis } from '../../constraints/helpers/perimeter';
import { readRuns, storedRings } from '../../constraints/helpers/runClues';
import { inDomain, inputDomain } from '../../constraints/helpers/numberDomain';
import { entrySymbol, dotTargets } from '../../constraints/helpers/entryClues';
import { abcFits, abcLetters, sumDigitsFit } from '../../constraints/helpers/entryClues';
import { blockEntry, sparseEntry } from '../../constraints/schemas/numberEntries';
import { unusedSquare } from '../../constraints/helpers/divisionClues';
import { divisionStrokes } from '../../constraints/helpers/divisionLayout';
import { terrainProfile, numberedLineProfile, tileProfile, divisionProfile, entryProfile, fillProfile, fixedFillNumber, givenShading, locksGivens, outsideKind, usesRingClues, validAnswerNumber } from '../../constraints/inputProfile';
import { tileOptions, tileValue } from '../../constraints/helpers/answerTiles';
import { samePair } from '../../utils/endpointPairs';
import { joinsVertices, markedSegment, vertexMark, vertexTargets } from '../../constraints/helpers/markedVertices';
import { getLitsBorders, litsBorderKey } from '../../constraints/helpers/litsBorders';
import { isBlackSurface, lattice } from '../../constraints/helpers/lattice';
import { findLineByReferences, resolveLinePoints, resolveBoardPoint } from '../../utils/lineReferences';
import { applyActionToState } from './historySlice';
import { findKakuroClue, isKakuroSum } from '../../utils/kakuro';
import { kakuroCellCorners } from '../../utils/kakuroGeometry';
import type { PuzzleAction } from '../actions';
/**
 * Elements Slice - Puzzle element CRUD operations
 */

import {
  generateId,
  generateSurfaceId,
  generateLineId as generateLineIdCompact,
  generateNumberId,
  generateSymbolId,
  generateCageId,
  generateSpecialId,
  generateBoxLineId,
  resetIdCounters,
} from '../../utils/idGenerator';
import type {
  SurfaceElement,
  VertexSurfaceElement,
  LineElement,
  NumberElement,
  SymbolElement,
  CageElement,
  SpecialElement,
  BoxLineElement,
  LineGroup,
} from '../../types';
import { applyLineEdit, lineGroupEdit, withoutMember } from '../lineGroupHistory';
import { withLitsRoomHistory } from '../litsRoomSync';
import { getVertexSurfaceRegion } from '../../utils/vertexSurfaces';
import { isSymbolSize } from '../../utils/symbolSize';
import { toDataLayer, type DataLayerType } from '../../types';
import type { ElementsSlice, SliceCreator } from './types';
import {
  normalizeChain,
  splitChain,
} from '../../utils/lineMerge';
import {
  createAddSurfaceAction,
  createAddVertexSurfaceAction,
  createRemoveVertexSurfaceAction,
  createRemoveSurfaceAction,
  createAddLineAction,
  createRemoveLineAction,
  createUpdateLineAction,
  createAddNumberAction,
  createBatchAction,
  createRemoveNumberAction,
  createUpdateNumberAction,
  createAddSymbolAction,
  createRemoveSymbolAction,
  createAddCageAction,
  createRemoveCageAction,
  createAddSpecialAction,
  createRemoveSpecialAction,
  createAddBoxLineAction,
  createRemoveBoxLineAction,
} from '../actions';
import { mergeLineOverlaps } from '../../utils/lineOverlap';
import { canEditDataLayer, getEditableDataLayer } from '../../utils/editPolicy';
import {
  getDirectionalClueDisplayValue,
  isDirectionalNumber,
} from '../../utils/numberEntries';

// Import from refactored modules
import { createEmptyElements, createEmptyState } from './elements/state';
import {
  buildLinesWithPosition,
  groupAndNormalizeByConnectivity,
  groupAndNormalizeByCollinearity,
  normalizeLineGroupWithExisting,
  createLineGroupRecords,
  type GeometryContext,
} from './elements/helpers';

type SymbolEdit =
  | Pick<SymbolElement, 'size'>
  | Pick<SymbolElement, 'rotation'>
  | Pick<SymbolElement, 'color'>
  | Pick<SymbolElement, 'symbolType' | 'objectKey'>
  | Pick<SymbolElement, 'directions' | 'directionAngles'>;

export const createElementsSlice: SliceCreator<ElementsSlice> = (set, get) => {
  const canEditLayer = (layer: DataLayerType) => canEditDataLayer(layer, get().isPlayerMode);
  const editGroups = (layer: DataLayerType, groups: Record<string, LineGroup>,
    directions?: ReadonlyMap<string, 'forward' | 'backward'>) => {
    const { puzzle, historyManager } = get();
    const action = lineGroupEdit(puzzle, layer, groups, directions);
    if (!action) return;
    set({ puzzle: applyLineEdit(puzzle, action) });
    historyManager.addAction(action);
  };
  const editingPairs = () => get().currentSchemaId === null && !!get().workspaceNumbers?.answer?.pairSymbols;
  const removePairMarks = (cells: string[]): PuzzleAction[] => {
    const removed = new Set(cells);
    return Object.values(get().puzzle.answer.numbers)
      .filter(n => removed.has(n.cellId)).map(n => createRemoveNumberAction(n.id, n));
  };
  const inGap = (id: string) => {
    const state = get();
    const format = workspaceFace(state);
    if (state.currentSchemaId !== null || (state.workspaceRing !== 'inner-board-runs' && !format)) return false;
    const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' });
    return format ? !hasFace(format, board, id) : !onPanel(board, id);
  };
  const conflictingClue = (id: string, value: string) => {
    if (inGap(id)) return true;
    if (editingPairs() && Object.values(get().puzzle.problem.cages).some(c => c.cells.includes(id))) return true;
    const state = get();
    if (state.currentSchemaId === null && state.workspaceRing === 'quadrant-hints') {
      const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' });
      if (!board || !allowedInQuadrant(cellQuadrant(board, id), value)) return true;
    }
    if (usesWhiteDigits(state.workspaceCount) &&
        neededDigit(value) > (state.puzzle.problem.ruleParameters?.[state.workspaceCount] ?? 0)) return true;
    if (state.workspaceCount === 'lineLetters' &&
        requiredLetters(value) > (state.puzzle.problem.ruleParameters?.lineLetters ?? 0)) return true;
    if (state.workspaceRing === 'missing-segments') {
      const others = Object.values(state.puzzle.problem.numbers).filter(n => n.cellId !== id);
      if (!fitsSegmentKey([value, ...others.map(n => n.value)])) return true;
    }
    return !acceptsBackground(state.workspaceBackground, value) &&
      Object.values(state.puzzle.problem.surfaces).some(s => s.cellId === id);
  };
  const liveCell = (id: string) => {
    const state = get();
    return lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' })?.cells.has(id);
  };
  const updateParameters = (values: RuleParameters) => {
    const before = get().puzzle.problem.ruleParameters;
    const action: PuzzleAction = { type: 'SET_RULE_PARAMETERS', before: { ruleParameters: before },
      after: { ruleParameters: { ...before, ...values } } };
    set(current => applyActionToState(current, action));
    get().historyManager.addAction(action);
    return true;
  };
  const ruleWorkspace = () => get().currentSchemaId === null && !!get().workspaceBounds;
  const tilePuzzle = () => tileProfile(get().currentSchemaId);
  const geometry = () => get().currentSchemaId === 'kouchoku' ? 'kouchoku' : tilePuzzle() === 'slant' ? 'diagonal' : ruleWorkspace() ? get().workspaceGeometry : undefined;
  const cellAnswers = () => {
    const tile = tilePuzzle();
    return tile ? tileOptions(tile).map(t => t.symbol as string) :
      get().currentSchemaId === null ? get().workspaceCellAnswers : undefined;
  };
  const plainPath = (pid: string | null | undefined) => pid === 'curvedata' || pid === 'slalom' || pid === 'loopsp' || pid === 'bdwalk' || pid === 'herugolf';
  const cellLoop = (pid: string | null) => pid === 'yajisoko' || pid === 'firefly' || pid === 'castle' || plainPath(pid);
  const exclusiveEdge = () => {
    const state = get();
    if (state.currentSchemaId === null) return state.workspaceEdgeChoice;
    return terrainProfile(state.currentSchemaId) === 'reflect' || cellLoop(state.currentSchemaId) ||
      hasCirclePaths(state.currentSchemaId) ? 'cell' : undefined;
  };
  const activeRing = () => get().currentSchemaId === null ? get().workspaceRing : undefined;
  // A white number can still be an endpoint for a measured segment.
  const linesFromNumbers = () => activeRing() && get().workspaceLineStarts;
  const exclusiveClues = () => get().currentSchemaId === null && get().workspaceFixedClues;
  const digitSites = () => ruleWorkspace() ? get().workspaceNumbers?.answer?.sites : undefined;
  const overlay = () => get().currentSchemaId === null ? get().workspaceNumbers?.problem?.overlay : undefined;
  const atCell = (symbol: SymbolElement, cellId: string) => symbol.cellId === cellId &&
    resolveBoardPoint(symbol.cellId, symbol.pointType, get())?.type === 'cell';
  const fixedCell = (id: string, forNumber = false) => {
    const { currentSchemaId, puzzle } = get();
    if ((tilePuzzle() || fixedFillNumber(currentSchemaId)) && Object.values(puzzle.problem.numbers)
      .some(n => n.position === 'center' && n.cellId === id)) return true;
    const clue = fillProfile(currentSchemaId)?.clue;
    if ((clue === 'fleet' || clue === 'growth' || clue === 'guide' || clue === 'maze' || clue === 'roadMajority') && Object.values(puzzle.problem.symbols).some(s => atCell(s, id))) return true;
    if (symbolFill(clue) && Object.values(puzzle.problem.symbols)
      .some(s => atCell(s, id) && (clue === 'camps' ? s.symbolType === 'treePine' : circleClue(s.symbolType)))) return true;
    // On a circle the shading is fixed, while the digit is a player entry.
    // Its domain excludes the black mark even when a number is replaced.
    const allowsDigit = forNumber && usesWhiteDigits(get().workspaceCount);
    if (!allowsDigit && exclusiveClues() === 'all' &&
        Object.values(puzzle.problem.numbers).some(n => n.cellId === id && (n.position === 'center' &&
          !(forNumber && sharesDigit(get().workspaceNumbers?.problem, n.value)) ||
          get().workspaceNumbers?.problem?.sight && n.position === 'corner' && n.cornerIndex === 1))) return true;
    if (exclusiveClues()) {
      const background = get().workspaceBackground;
      const marked = Object.values(puzzle.problem.surfaces).some(s => s.cellId === id);
      if (isGridTransfer(background)) {
        const state = get();
        const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' });
        if (!board?.cells.has(id)) return true;
        for (const source of Object.values(puzzle.problem.surfaces)) {
          const target = transferCell(board, background, source.cellId);
          if (!target || target.id === id) return true;
        }
      }
      // inputDomain has already checked membership and resolved the mark.
      if (forNumber && (overlay() === 'gray' || digitSites())) return false;
      const fixedSurface = background ? lockedByBackground(background, marked) : marked;
      const reading = get().workspaceSymbolReading;
      return fixedSurface || (locksCell(reading) &&
        Object.values(puzzle.problem.symbols).some(s => atCell(s, id)));
    }
    return !!givenShading(currentSchemaId) &&
      Object.values(puzzle.problem.surfaces).some(s => s.cellId === id && isBlackSurface(s));
  };
  // One undo restores the old clue and any answer obscured by a new given.
  // The shared store still permits stacked annotations on free drawing boards.
  const clueAction = (cellId: string, addition: PuzzleAction, locks: boolean, slot?: 'background' | 'number' | 'target' | 'sight' | 'required' | 'pathNumber') => {
    const { puzzle: { problem, answer } } = get();
    const changes: PuzzleAction[] = [];
    if (slot !== 'background' && slot !== 'sight') for (const n of Object.values(problem.numbers)) {
      if (n.cellId === cellId && n.position === 'center') changes.push(createRemoveNumberAction(n.id, n));
    }
    if (get().currentSchemaId === 'pencils') for (const s of Object.values(answer.symbols)) {
      if (atCell(s, cellId)) changes.push(createRemoveSymbolAction(s.id, s));
    }
    const allowed = cellAnswers();
    if (locks && allowed) for (const s of Object.values(answer.symbols)) {
      if (allowed.includes(s.symbolType) && atCell(s, cellId))
        changes.push(createRemoveSymbolAction(s.id, s));
    }
    if (locks && slot !== 'required' && (slot === 'pathNumber' || get().workspaceNumbers?.answer || entryProfile(get().currentSchemaId))) for (const n of Object.values(answer.numbers)) {
      // Adding a circle excludes black, but a digit may occupy the same cell as its clue.
      if (usesWhiteDigits(get().workspaceCount) && n.value !== '0') continue;
      if (n.cellId === cellId && n.position === 'center') changes.push(createRemoveNumberAction(n.id, n));
    }
    // A printed island count or ant rank replaces the answer digit.
    // The cell can still be an endpoint of a path.
    if (locks && slot !== 'pathNumber' && !linesFromNumbers()) for (const line of Object.values(answer.lines)) {
      if (line.isFree || line.lineTarget !== 'cell') continue;
      const ends = resolveLinePoints(line, get());
      if (ends?.some(p => p.type === 'cell' && p.id === cellId)) changes.push(createRemoveLineAction(line.id, line));
    }
    for (const s of Object.values(problem.symbols)) {
      if (slot === 'number' && overlay() === 'circle') continue;
      const previousTarget = slot === 'target' && s.pointType === 'cell' && s.symbolType === goalMark.symbolType;
      if (atCell(s, cellId) || previousTarget) changes.push(createRemoveSymbolAction(s.id, s));
    }
    for (const layer of locks ? [problem, answer] : [problem]) {
      if (slot === 'number' && layer === problem) continue;
      for (const s of Object.values(layer.surfaces)) {
        if (s.cellId === cellId) changes.push(createRemoveSurfaceAction(s.id, s));
      }
    }
    return changes.length ? createBatchAction([...changes, addition], 'Replace cell clue') : addition;
  };
  const applyClues = (action: PuzzleAction) => {
    const { historyManager } = get();
    set(state => applyActionToState(state, action));
    historyManager.addAction(action);
  };
  const placeClue = (...args: Parameters<typeof clueAction>) => applyClues(clueAction(...args));
  // Holes are fixed clues. Remove only strokes that would run along
  // their frame, restoring those exact records when the clue is undone.
  const placeDivision = (n: NumberElement, addition: PuzzleAction) => {
    const state = get();
    const kind = divisionProfile(state.currentSchemaId);
    if (!kind) return false;
    const strokes = n.value === unusedSquare ? divisionStrokes(state, kind) : [];
    if (!strokes) return false;
    const removals = strokes.filter(({ edges }) => edges.some(edge => edge.cells.includes(n.cellId)))
      .map(({ line }) => createRemoveLineAction(line.id, line));
    const action = clueAction(n.cellId, addition, kind === 'domino', kind === 'chocolate' ? 'number' : undefined);
    applyClues(removals.length ? createBatchAction([...removals, action], 'Mark unused cell') : action);
    return true;
  };
  const entryAnswer = (cellId: string, addition: PuzzleAction) => {
    const { answer } = get().puzzle;
    const actions = [
      ...Object.values(answer.numbers).filter(n => n.cellId === cellId).map(n => createRemoveNumberAction(n.id, n)),
      ...Object.values(answer.surfaces).filter(s => s.cellId === cellId).map(s => createRemoveSurfaceAction(s.id, s)),
      addition,
    ];
    applyClues(actions.length === 1 ? addition : createBatchAction(actions, 'Replace answer mark'));
  };
  // Appearance edits replace one record in the editable layer, keeping its identity.
  const editSymbol = (id: string, change: SymbolEdit) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) return;
    const before = state.puzzle[layer].symbols[id];
    if (!before || before.id !== id || state.currentSchemaId === 'pencils' || state.currentSchemaId === 'balloon' || tilePuzzle() || geometry() || entryProfile(state.currentSchemaId)) return;
    if ('rotation' in change) {
      if (!Number.isFinite(change.rotation) || before.rotation === change.rotation) return;
      const target = resolveBoardPoint(before.cellId, before.pointType, state);
      if (!target || (layer === 'answer' && target.type === 'cell' && fixedCell(target.id))) return;
    } else if ('size' in change && (!isSymbolSize(change.size) || before.size === change.size)) return;
    const after = { ...before, ...change };
    set({ puzzle: { ...state.puzzle, [layer]: { ...state.puzzle[layer],
      symbols: { ...state.puzzle[layer].symbols, [id]: after },
    } } });
    state.historyManager.addAction(createBatchAction([
      createRemoveSymbolAction(id, before), createAddSymbolAction(after),
    ], 'rotation' in change ? 'Rotate symbol' : 'size' in change ? 'Resize symbol' : 'Edit arrow'));
  };
  const fixedNumber = (id: string) => {
    const { currentSchemaId, puzzle } = get();
    const writableQuestion = entryProfile(currentSchemaId) === 'directions' || numberedLineProfile(currentSchemaId) === 'armyants';
    return fixedCell(id, true) || (locksGivens(currentSchemaId) &&
      Object.values(puzzle.problem.numbers).some(n => n.cellId === id && n.position === 'center' &&
        !(writableQuestion && n.value === '?')));
  };

  return {
    puzzle: createEmptyState(),

  addVertexSurface: (element) => {
    if (!canEditLayer(element.layer)) return '';
    const state = get();
    const topology = state.topology;
    if (!topology || !getVertexSurfaceRegion(topology, element.vertexId)) return '';
    const fullElement: VertexSurfaceElement = { ...element, id: generateSurfaceId() };
    set(state => ({ puzzle: { ...state.puzzle, [element.layer]: {
      ...state.puzzle[element.layer],
      vertexSurfaces: { ...state.puzzle[element.layer].vertexSurfaces, [fullElement.id]: fullElement },
    } } }));
    get().historyManager.addAction(createAddVertexSurfaceAction(fullElement));
    return fullElement.id;
  },

  removeVertexSurface: (id) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) return;
    const element = state.puzzle[layer].vertexSurfaces?.[id];
    if (!element) return;
    set(state => {
      const vertexSurfaces = { ...state.puzzle[layer].vertexSurfaces };
      delete vertexSurfaces[id];
      return { puzzle: { ...state.puzzle, [layer]: { ...state.puzzle[layer], vertexSurfaces } } };
    });
    get().historyManager.addAction(createRemoveVertexSurfaceAction(id, element));
  },

  // Surface operations
  addSurface: (element) => {
    if (get().currentSchemaId === 'railpool' || isArrowPuzzle(get().currentSchemaId) || plainPath(get().currentSchemaId) || get().currentSchemaId === 'pencils') return '';
    const division = divisionProfile(get().currentSchemaId);
    if (division === 'chocolate' || get().currentSchemaId === 'balloon') {
      if (element.layer !== 'problem' || !canEditLayer(element.layer) || !liveCell(element.cellId) ||
          typeof element.color !== 'string' || element.color.toLowerCase() !== grayClueColor ||
          element.displayMode !== undefined && element.displayMode !== 'fill') return '';
      const id = generateSurfaceId();
      placeClue(element.cellId, createAddSurfaceAction({ ...element, id }), false,
        division === 'chocolate' ? 'background' : undefined);
      return id;
    }
    if (tilePuzzle() || division && division !== 'domino') return '';
    const entry = entryProfile(get().currentSchemaId);
    if (entry || division === 'domino') {
      const { cellId } = element;
      const allowed = blockEntry(entry) || division === 'domino'
        ? (element.displayMode === undefined || element.displayMode === 'fill') && typeof element.color === 'string' && isBlackSurface(element)
        : entry && sparseEntry(entry) && element.displayMode === 'dot';
      if (!allowed || element.layer !== 'answer' || !canEditLayer(element.layer) ||
          !liveCell(cellId) || fixedNumber(cellId) ||
          Object.values(get().puzzle.problem.symbols).some(s => atCell(s, cellId))) return '';
      const id = generateSurfaceId();
      entryAnswer(cellId, createAddSurfaceAction({ ...element, id }));
      return id;
    }
    // A stale target can otherwise leave an invisible mark that prevents checking.
    if (fillProfile(get().currentSchemaId) && (element.layer !== 'answer' || !liveCell(element.cellId))) return '';
    if (inGap(element.cellId) || (ruleWorkspace() && !resolveBoardPoint(element.cellId, 'cell', get()))) return '';
    if (element.layer === 'answer' && (fixedCell(element.cellId) || ruleWorkspace() && get().workspaceEdgeChoice)) return '';
    if (element.layer === 'problem' && (activeRing() === 'one-more-hint' || isFaceFormat(activeRing()) ||
        get().currentSchemaId === null && get().workspaceHexRooms)) return '';
    const id = generateSurfaceId();
    const fullElement: SurfaceElement = { ...element, id };
    const kurarin = get().currentSchemaId === 'kurarin';
    if (kurarin || get().currentSchemaId === 'shugaku') {
      if (!isBlackSurface(fullElement)) return '';
      const answer = get().puzzle.answer;
      const occupied = Object.values(answer.surfaces).find(s => s.cellId === element.cellId);
      if (occupied) return occupied.id;
      const previous = Object.values(answer.lines).filter(l => l.from === element.cellId || l.to === element.cellId);
      const add = createAddSurfaceAction(fullElement);
      applyClues(previous.length ? createBatchAction([
        ...previous.map(l => createRemoveLineAction(l.id, l)), add,
      ], kurarin ? 'Replace loop segments with shading' : 'Replace futon with passage') : add);
      return id;
    }
    if (geometry() && (geometry() !== 'triangle' || element.layer !== 'problem' ||
        !liveCell(element.cellId) || !isBlackSurface(fullElement))) return '';
    if (exclusiveClues() && element.layer === 'problem' && canEditLayer(element.layer)) {
      if (overlay()) {
        if (overlay() !== 'gray' || element.color.toLowerCase() !== grayClueColor || element.displayMode === 'dot') return '';
        placeClue(element.cellId, createAddSurfaceAction(fullElement), false, 'background');
        return id;
      }
      const mode = get().workspaceBackground;
      if (mode) {
        if (element.color.toLowerCase() !== grayClueColor || element.displayMode === 'dot') return '';
        const state = get();
        const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' });
        if (!board?.cells.has(element.cellId)) return '';
        if (isGridTransfer(mode)) {
          const target = transferCell(board, mode, element.cellId);
          if (!target) return '';
          const covered = Object.values(state.puzzle.answer.surfaces).filter(s => s.cellId === target.id);
          const source = clueAction(element.cellId, createAddSurfaceAction(fullElement), true, 'background');
          applyClues(covered.length ? createBatchAction([
            ...covered.map(s => createRemoveSurfaceAction(s.id, s)), source,
          ], 'Place matching run clue') : source);
          return id;
        }
        if (needsNumber(mode)) {
          const numbers = Object.values(state.puzzle.problem.numbers).filter(n =>
            n.cellId === element.cellId && n.position === 'center');
          if (numbers.length !== 1 || !acceptsBackground(mode, numbers[0].value)) return '';
        }
      }
      placeClue(element.cellId, createAddSurfaceAction(fullElement), !mode || fixesWhiteCell(mode), mode && 'background');
      return id;
    }
    if (!canEditLayer(fullElement.layer)) {
      return '';
    }

    set((state) => {
      const layer = fullElement.layer;
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            surfaces: {
              ...state.puzzle[layer].surfaces,
              [id]: fullElement,
            },
          },
        },
      };
    });

    get().historyManager.addAction(createAddSurfaceAction(fullElement));
    return id;
  },

  removeSurface: (id) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const element = state.puzzle[layer].surfaces[id];
    if (element && layer === 'problem' && activeRing() && state.workspaceBackground === 'allowed') {
      if (!liveCell(element.cellId) || element.id !== id) return;
      const covered = Object.values(state.puzzle.answer.surfaces).filter(s => s.cellId === element.cellId);
      if (covered.length) {
        applyClues(createBatchAction([...covered.map(s => createRemoveSurfaceAction(s.id, s)),
          createRemoveSurfaceAction(id, element)], 'Remove allowed cell and answer'));
        return;
      }
    }
    if (element && layer === 'problem' && activeRing() && state.workspaceBackground === 'reserved') {
      if (!liveCell(element.cellId) || element.id !== id) return;
      const linked = Object.values(state.puzzle.problem.numbers).filter(n =>
        n.cellId === element.cellId && n.position === 'center');
      if (linked.length > 1) return;
      if (linked.length === 1) {
        const number = linked[0];
        applyClues(createBatchAction([createRemoveNumberAction(number.id, number),
          createRemoveSurfaceAction(id, element)], 'Release reserved cell'));
        return;
      }
    }
    if (element) {
      set((state) => {
        const dataLayer = toDataLayer(state.activeLayer);
        const newSurfaces = { ...state.puzzle[dataLayer].surfaces };
        delete newSurfaces[id];
        return {
          puzzle: {
            ...state.puzzle,
            [dataLayer]: {
              ...state.puzzle[dataLayer],
              surfaces: newSurfaces,
            },
          },
        };
      });

      get().historyManager.addAction(createRemoveSurfaceAction(id, element));
    }
  },

  // Line operations
  addLine: (element) => {
    const curveWall = get().currentSchemaId === 'curvedata' && element.layer === 'problem';
    if (get().currentSchemaId === 'hebiichigo' || (!curveWall && cellLoop(get().currentSchemaId) &&
        (element.layer !== 'answer' || element.isFree || element.directed || element.boundaryClue || element.lineTarget !== 'cell'))) return '';
    if (tilePuzzle()) return '';
    if (!canEditLayer(element.layer)) {
      return '';
    }
    const state = get();
    const lines = state.puzzle[element.layer].lines;
    if (state.currentSchemaId === 'evolmino') {
      if (element.layer !== 'problem' || element.directed !== undefined && element.directed !== 'midpoint' ||
          element.arrowDirection !== undefined && element.arrowDirection !== 'forward') return '';
      let id: string;
      do { id = generateLineIdCompact(); } while (Object.hasOwn(lines, id));
      const line = { ...element, id, directed: 'midpoint' as const, arrowDirection: 'forward' as const };
      const problem = { ...state.puzzle.problem, lines: { ...lines, [id]: line } };
      if (!validGrowth({ grid: state.grid, topology: state.topology, useTopology: state.useTopology,
          puzzle: { ...state.puzzle, problem } })) return '';
      applyClues(createAddLineAction(line));
      return id;
    }
    const balloon = state.currentSchemaId === 'balloon';
    if (curveWall || balloon || state.currentSchemaId === 'pencils') {
      const ctx = { ...state, referenceMode: state.useTopology ? 'topology' as const : 'grid' as const };
      const board = lattice(ctx);
      const sides = board && getLitsBorders(ctx, board);
      if (!sides) return '';
      const sideOf = (line: LineElement) => {
        const center = line.lineTarget === 'cell';
        if ((curveWall ? line.layer !== 'problem' || center : line.layer !== 'answer') ||
            line.isFree || line.directed !== undefined || line.boundaryClue || line.style !== 'solid' ||
            line.arrowDirection !== undefined || line.strokeId !== undefined || line.fromX !== undefined ||
            line.fromY !== undefined || line.toX !== undefined || line.toY !== undefined ||
            (!center && line.lineTarget !== 'edge' && line.lineTarget !== 'wall')) return null;
        const ends = resolveLinePoints(line, state);
        if (!ends || ends.some(p => p.type !== (center ? 'cell' : 'vertex'))) return null;
        const side = (center ? sides.between : sides.byEndpoints).get(litsBorderKey(ends[0].id, ends[1].id));
        return side?.cells.length === 2 && (line.edgeId === undefined || side.id === line.edgeId) ? side : null;
      };
      let id: string;
      do { id = generateLineIdCompact(); } while (Object.hasOwn(lines, id));
      const side = sideOf({ ...element, id });
      if (!side) return '';
      // A knot lies on an outline. Only Pencils replaces the opposite
      // stroke when switching between these two tools on the same side.
      let old: LineElement | undefined;
      for (const [key, line] of Object.entries(lines)) {
        const previous = sideOf(line);
        if (!previous || key !== line.id) return '';
        if (previous.id !== side.id || balloon && (line.lineTarget === 'cell') !== (element.lineTarget === 'cell')) continue;
        if (old) return '';
        old = line;
      }
      if (old && (old.lineTarget === 'cell') === (element.lineTarget === 'cell')) return old.id;
      const add = createAddLineAction({ ...element, id, edgeId: side.id });
      applyClues(old ? createBatchAction([createRemoveLineAction(old.id, old), add], 'Change pencil side') : add);
      return id;
    }
    const kurarin = state.currentSchemaId === 'kurarin';
    if (kurarin || state.currentSchemaId === 'shugaku') {
      const { from, to } = element;
      if (element.fromX !== undefined || element.fromY !== undefined || element.toX !== undefined ||
          element.toY !== undefined || element.arrowDirection !== undefined || element.strokeId !== undefined) return '';
      if (element.layer !== 'answer' || element.isFree || element.directed || element.boundaryClue ||
          element.style !== 'solid' || element.lineTarget !== 'cell' || element.fromType !== 'cell' ||
          element.toType !== 'cell' || from === undefined || to === undefined || from === to ||
          fixedCell(from) || fixedCell(to)) return '';
      const ctx = { ...state, referenceMode: state.useTopology ? 'topology' as const : 'grid' as const };
      const board = lattice(ctx);
      const side = board && getLitsBorders(ctx,board)?.between.get(litsBorderKey(from,to));
      if (!side || element.edgeId !== undefined && element.edgeId !== side.id) return '';
      for (const line of Object.values(lines)) {
        if (line.from === from && line.to === to || kurarin && line.from === to && line.to === from) return line.id;
        if (!kurarin && (line.from === from || line.from === to || line.to === from || line.to === to)) return '';
      }
      let id: string;
      do { id = generateLineIdCompact(); } while (Object.hasOwn(lines, id));
      const replace = Object.values(state.puzzle.answer.surfaces).filter(s => s.cellId === from || s.cellId === to)
        .map(s => createRemoveSurfaceAction(s.id,s));
      const add = createAddLineAction({ ...element, id });
      applyClues(replace.length ? createBatchAction([...replace, add], kurarin ? 'Place loop segment' : 'Place futon') : add);
      return id;
    }
    const division = divisionProfile(state.currentSchemaId);
    if (division) {
      // Store one mark per side, even for collinear drags. This keeps
      // independent erasure possible on both sides of a junction.
      let id: string;
      do { id = generateLineIdCompact(); } while (Object.hasOwn(lines, id));
      const line = { ...element, id };
      const strokes = divisionStrokes(state, division, line);
      const path = strokes?.pop()?.edges;
      if (!path || path.length !== 1) return '';
      const existing = strokes?.find(item => item.edges.some(edge => edge.id === path[0].id));
      if (existing?.line.layer === line.layer) return existing.line.id;
      const addition = createAddLineAction({ ...line, edgeId: path[0].id });
      if (existing) {
        if (line.layer !== 'problem' || existing.edges.length !== 1) return '';
        applyClues(createBatchAction([
          createRemoveLineAction(existing.line.id, existing.line), addition,
        ], 'Set a given border'));
      } else applyClues(addition);
      return id;
    }
    const geometryKind = geometry();
    if (geometryKind) {
      if (!joinsVertices(geometryKind)) return '';
      const targets = vertexTargets(state, geometryKind);
      if (!targets) return '';
      const key = markedSegment(element, targets.marked);
      if (key === undefined) return '';
      const existing = Object.values(lines).filter(line => samePair(markedSegment(line, targets.marked), key));
      if (existing.length) return existing.length === 1 ? existing[0].id : '';
      // One annotation per pair. Adjacent, collinear segments have distinct
      // meanings when the middle mark allows a straight continuation.
      let id: string;
      do { id = generateLineIdCompact(); } while (Object.hasOwn(lines, id));
      applyClues(createAddLineAction({ ...element, id }));
      return id;
    }
    const edgeTarget = element.layer === 'answer' && exclusiveEdge();
    if (edgeTarget) {
      const choice = edgeChoice(state, edgeTarget, element);
      if (!choice) return '';
      if (choice.mark) {
        const { mark, edge } = choice;
        let id: string;
        do { id = generateLineIdCompact(); } while (Object.hasOwn(lines, id));
        applyClues(createBatchAction([createRemoveSymbolAction(mark.id, mark),
          createAddLineAction({ ...element, id, edgeId: edge.id })], 'Replace cross with line'));
        return id;
      }
    }
    if (state.currentSchemaId === null && state.workspaceHexRooms) {
      const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' });
      const sides = hexRoomTargets(board, lines);
      if (!sides || !hexRoomSide(sides, element)) return '';
    }
    if (!element.isFree) {
      const context = { grid: state.grid, topology: state.topology, useTopology: state.useTopology };
      const points = resolveLinePoints({ ...element, id: '' }, context);
      if (!points) return '';
      if (element.layer === 'answer' && !linesFromNumbers() &&
          points.some(point => point.type === 'cell' && fixedCell(point.id))) return '';
      const candidate = { ...element, lineTarget: element.lineTarget ??
        (points.every(p => p.type === 'vertex') ? 'edge' as const : 'cell' as const) };
      const existing = findLineByReferences(lines, candidate, context);
      if (existing) return existing.id;
    }
    let id: string;
    do { id = generateLineIdCompact(); } while (Object.hasOwn(lines, id));
    let normalizedElement: LineElement = { ...element, id };
    const merged = mergeLineOverlaps(normalizedElement, state.puzzle[element.layer].lines, state.grid, state.topology, state.puzzle[element.layer].lineGroups, state.useTopology);
    if (merged.removed.length === 1 && merged.line === merged.removed[0]) return merged.line.id;
    normalizedElement = merged.line;
    id = normalizedElement.id;
    set((state) => {
      const layer = normalizedElement.layer;
      const lines = { ...state.puzzle[layer].lines };
      merged.removed.forEach(line => delete lines[line.id]);
      lines[id] = normalizedElement;
      return { puzzle: { ...state.puzzle, [layer]: { ...state.puzzle[layer], lines } } };
    });
    const addition = createAddLineAction(normalizedElement);
    get().historyManager.addAction(withLitsRoomHistory(merged.removed.length ? createBatchAction([
      ...merged.removed.map(line => createRemoveLineAction(line.id, line)), addition,
    ], 'Merge overlapping lines') : addition, state.puzzle, get().puzzle));
    return id;
  },

  removeLine: (id) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const lineElement = state.puzzle[layer].lines[id];

    if (lineElement?.id !== id || lineElement.layer !== layer) return;
    const { lineGroups, lines } = state.puzzle[layer];
    const remaining = { ...lines };
    delete remaining[id];
    const removal = createRemoveLineAction(id, lineElement);
    const groupEdit = lineGroups && lineGroupEdit(state.puzzle, layer, withoutMember(lineGroups, id));
    const next = groupEdit ? applyLineEdit(state.puzzle, groupEdit) : state.puzzle;
    const action = groupEdit ? createBatchAction([groupEdit, removal], 'Remove grouped line') : removal;
    set({ puzzle: { ...next, [layer]: { ...next[layer], lines: remaining } } });
    state.historyManager.addAction(withLitsRoomHistory(action, state.puzzle, get().puzzle));
  },

  updateLine: (id, updates) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const element = state.puzzle[layer].lines[id];
    if (element?.id === id && element.layer === layer) {
      const newElement: LineElement = { ...element, ...updates, id, layer };
      const division = divisionProfile(state.currentSchemaId);
      if (division) {
        const strokes = divisionStrokes(state, division, newElement, id);
        const path = strokes?.pop()?.edges;
        if (!path || path.length !== 1 || strokes?.some(s => s.edges.some(e => e.id === path[0].id))) return;
      }
      if ((Object.keys(updates) as (keyof LineElement)[]).every(key => newElement[key] === element[key])) return;
      set((state) => {
        const dataLayer = toDataLayer(state.activeLayer);
        return {
          puzzle: {
            ...state.puzzle,
            [dataLayer]: {
              ...state.puzzle[dataLayer],
              lines: {
                ...state.puzzle[dataLayer].lines,
                [id]: newElement,
              },
            },
          },
        };
      });
      get().historyManager.addAction(withLitsRoomHistory(createUpdateLineAction(id, element, newElement, layer), state.puzzle, get().puzzle));
    }
  },

  // Edge operations (deprecated - use addLine with lineTarget='edge')
  addEdge: (element) => {
    if (!canEditLayer(element.layer)) {
      return '';
    }
    return get().addLine({ ...element, lineTarget: 'edge' });
  },

  removeEdge: (id) => {
    get().removeLine(id);
  },

  // Wall operations (deprecated - use addLine with lineTarget='wall')
  addWall: (element) => {
    if (!canEditLayer(element.layer)) {
      return '';
    }
    return get().addLine({ ...element, lineTarget: 'wall' });
  },

  removeWall: (id) => {
    get().removeLine(id);
  },

  setClusterSize: size => get().setRuleCount('clusterSize', size),

  setRuleSheets: sheets => {
    const state = get();
    if (!state.workspaceSheets || state.currentSchemaId !== null || state.isSolverMode || state.isSolving ||
        getEditableDataLayer(state.activeLayer, state.isPlayerMode) !== 'problem' ||
        !validSheets(state.workspaceSheets, sheets, state.grid.rows)) return false;
    if (JSON.stringify(sheets) === JSON.stringify(state.puzzle.problem.ruleParameters?.sheets)) return true;
    return updateParameters({ sheets: copySheets(sheets) });
  },

  setCurveFigures: curves => {
    const state = get();
    if (state.currentSchemaId !== 'curvedata' || state.isSolverMode || state.isSolving || state.isPlayerMode ||
        getEditableDataLayer(state.activeLayer, state.isPlayerMode) !== 'problem') return false;
    const previous = state.puzzle.problem.ruleParameters;
    // Removing a diagram also needs a reference update. Only that dedicated
    // action may shorten this list.
    if (!Array.isArray(curves) || curves.length < (previous?.curves?.length ?? 0)) return false;
    const models = curveModels({ ...previous, curves });
    if (!models) return false;
    const figures = models.map(m => m.figure);
    if (JSON.stringify(previous?.curves) === JSON.stringify(figures)) return true;
    return updateParameters({ curves:figures });
  },

  removeCurveFigure: index => {
    const state = get();
    if (state.currentSchemaId !== 'curvedata' || state.isSolverMode || state.isSolving || state.isPlayerMode ||
        getEditableDataLayer(state.activeLayer, state.isPlayerMode) !== 'problem' || !Number.isSafeInteger(index)) return false;
    const { problem } = state.puzzle;
    const before = problem.ruleParameters;
    const board = lattice({ ...state, referenceMode:state.useTopology ? 'topology' : 'grid' });
    const clues = board && curveClues(board,problem);
    if (!clues || !clues.models[index]) return false;
    const curves = clues.models.filter((_,i) => i !== index).map(m => m.figure);
    const actions: PuzzleAction[] = [{ type: 'SET_RULE_PARAMETERS', before: { ruleParameters: before },
      after: { ruleParameters: { ...before, curves } } }];
    // The label is a one-based diagram number. Keep cell and annotation
    // IDs unchanged and restore the list and labels in one undo step.
    for (const mark of Object.values(problem.numbers)) {
      const n = clues.labels.get(mark.cellId);
      if (n === index + 1) return false;
      if (n !== undefined && n > index + 1)
        actions.push(createUpdateNumberAction(mark.id, mark.value, String(n-1), 'problem'));
    }
    applyClues(createBatchAction(actions,'Remove diagram'));
    return true;
  },

  setShapeBank: bank => {
    const state = get();
    if ((state.currentSchemaId !== 'statuepark' && state.currentSchemaId !== 'battleship') || state.isSolverMode || state.isSolving || state.isPlayerMode ||
        getEditableDataLayer(state.activeLayer, state.isPlayerMode) !== 'problem' ||
        !shapeBank({ ...state.puzzle.problem.ruleParameters, shapeBank: bank })) return false;
    const previous = state.puzzle.problem.ruleParameters?.shapeBank ?? [];
    if (previous.length === bank.length && bank.every((value,i) => previous[i] === value)) return true;
    return updateParameters({ shapeBank: [...bank] });
  },

  setSeparateString: separate => {
    const state = get();
    if (state.currentSchemaId !== 'balloon' || state.isSolverMode || state.isSolving || state.isPlayerMode ||
        typeof separate !== 'boolean' || getEditableDataLayer(state.activeLayer, state.isPlayerMode) !== 'problem') return false;
    return (state.puzzle.problem.ruleParameters?.separateString ?? false) === separate ||
      updateParameters({ separateString: separate });
  },

  setUnlimitedFloors: unlimited => {
    const state = get();
    if (state.currentSchemaId !== 'bdwalk' || state.isSolverMode || state.isSolving || state.isPlayerMode ||
        typeof unlimited !== 'boolean' || getEditableDataLayer(state.activeLayer, state.isPlayerMode) !== 'problem') return false;
    return (state.puzzle.problem.ruleParameters?.unlimitedFloors ?? false) === unlimited ||
      updateParameters({ unlimitedFloors: unlimited });
  },

  setRuleShape: shape => {
    const state = get();
    if (state.workspaceSymbolReading !== 'bend-arrows' || state.currentSchemaId !== null ||
        state.isSolverMode || state.isSolving || (shape !== 'sashigane' && shape !== 'l-route') ||
        getEditableDataLayer(state.activeLayer, state.isPlayerMode) !== 'problem') return false;
    const { numbers, ruleParameters } = state.puzzle.problem;
    if (shape === 'l-route' && Object.keys(numbers).length) return false;
    return ruleParameters?.shape === shape || updateParameters({ shape });
  },

  setRuleList: entries => {
    const state = get();
    if (!state.workspaceList || state.currentSchemaId !== null ||
        !validList(state.workspaceList, entries, state.grid.rows * state.grid.cols) ||
        getEditableDataLayer(state.activeLayer, state.isPlayerMode) !== 'problem') return false;
    const before = state.puzzle.problem.ruleParameters;
    if (before?.list?.length === entries.length && entries.every((e, i) => e === before.list?.[i])) return true;
    return updateParameters({ list: [...entries] });
  },

  setRuleCount: (key, size) => {
    const state = get();
    const clue = fillProfile(state.currentSchemaId)?.clue;
    const count = state.currentSchemaId === null
      ? state.workspaceCount ?? (state.workspaceClusterSize ? 'clusterSize' : undefined)
      : entryProfile(state.currentSchemaId) === 'abc' ? 'abcSize' :
        entryProfile(state.currentSchemaId) === 'sums' ? 'sumDigits' : fillQuota(clue) ? 'clusterSize' : undefined;
    const { rows, cols } = state.grid;
    if (!countKeys(count).includes(key) || (clue === 'stars' && size > Math.min(rows, cols)) ||
        (clue === 'shoals' && size > rows * cols) ||
        !validCount(key, size, state.grid.rows * state.grid.cols) ||
        getEditableDataLayer(state.activeLayer, state.isPlayerMode) !== 'problem') return false;
    const before = state.puzzle.problem.ruleParameters;
    if (key === 'sumDigits' && !sumDigitsFit(state.puzzle, size)) return false;
    if (key === 'abcSize') {
      const letters = abcLetters({ ...state.puzzle.problem, ruleParameters: { ...before, abcSize: size } }, rows, cols);
      if (!abcFits(state.puzzle, letters)) return false;
    }
    if (before?.[key] === size) return true;
    const parameter: PuzzleAction = { type: 'SET_RULE_PARAMETERS', before: { ruleParameters: before },
      after: { ruleParameters: { ...before, [key]: size } } };
    // A smaller range cannot silently erase a clue. Preserve the cell color
    // when a symbol falls outside the range and restore both on undo.
    if (key === 'lineLetters' && Object.values(state.puzzle.problem.numbers)
      .some(n => requiredLetters(n.value) > size)) return false;
    const changes: PuzzleAction[] = [];
    if (usesWhiteDigits(key) && Object.values(state.puzzle.problem.numbers)
      .some(n => neededDigit(n.value) > size)) return false;
    if (key === 'lineDigits' || key === 'lineLetters' || usesWhiteDigits(key)) {
      const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' });
      const seen = new Set<string>();
      for (const [id, n] of Object.entries(state.puzzle.answer.numbers)) {
        const domain = inputDomain(state, 'answer', n.cellId);
        if (!domain || !inDomain(domain, n.value) || n.id !== id || n.layer !== 'answer' || n.position !== 'center' ||
            !board?.cells.has(n.cellId) || seen.has(n.cellId)) return false;
        seen.add(n.cellId);
        const value = key === 'lineLetters' ? requiredLetters(n.value) : Number(n.value);
        if (value > size) changes.push(createUpdateNumberAction(id, n.value, '?', 'answer'));
      }
    }
    const action = changes.length ? createBatchAction([parameter, ...changes], 'Change digit range') : parameter;
    set(current => applyActionToState(current, action));
    state.historyManager.addAction(action);
    return true;
  },

  setRingClue: (cellId, text) => {
    const state = get();
    if ((!activeRing() && !usesRingClues(state.currentSchemaId)) ||
        getEditableDataLayer(state.activeLayer, state.isPlayerMode) !== 'problem') return false;
    const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' });
    if (!board?.cells.has(cellId) || inGap(cellId)) return false;
    const { problem } = state.puzzle;
    const stored = storedRings(problem).get(cellId);
    if (stored === null) return false;
    if (stored) {
      if (activeRing()) return false;
      const values = readRuns(text, 'ring-runs', 8);
      if (!values && text.trim()) return false;
      const { key, clue } = stored;
      if (values && stored.values?.join(',') === values.join(',')) return true;
      const next = { ...problem.tapaClues };
      if (!values) delete next[key];
      else if (clue.values === undefined) next[key] = { ...clue, value: values.join(',') };
      else next[key] = { ...clue, values };
      const action: PuzzleAction = { type: 'SET_RING_CLUES',
        before: { tapaClues: problem.tapaClues }, after: { tapaClues: next } };
      set(current => applyActionToState(current, action));
      state.historyManager.addAction(action);
      return true;
    }

    const values = readRingInput(text, activeRing());
    if (!values && text.trim()) return false;
    const existing = Object.values(problem.numbers).filter(n => n.cellId === cellId && n.position === 'center');
    if (existing.length > 1) return false;
    const [number] = existing;
    if (!values) { if (number) state.removeNumber(number.id); return true; }
    const value = values.join(',');
    if (activeRing() && conflictingClue(cellId, value)) return false;
    if (!number) return !!state.addNumber({ cellId, value, position: 'center', size: 'medium', layer: 'problem', color: '#000000' });
    if (number.value !== value) state.updateNumber(number.id, value);
    return true;
  },

  setOutsideClue: (axis, index, text, side = leadingSide(axis)) => {
    const state = get();
    const kind = outsideKind(state.currentSchemaId) ?? (state.currentSchemaId === null ? state.workspaceOutside : undefined);
    const { rows, cols, gridType } = state.grid;
    if (!kind || !allowedSides(kind).includes(side) || sideAxis(side) !== axis ||
        gridType !== 'square' || getEditableDataLayer(state.activeLayer, state.isPlayerMode) !== 'problem' ||
        !Number.isInteger(index) || index < 0 || index >= outsidePositions(kind, axis === 'row' ? rows : cols)) return false;
    const length = axis === 'row' ? cols : rows;
    const symbol = isOutsideSymbol(kind) ? readOutsideSymbol(kind, text, length, side) : null;
    const values = isOutsideSymbol(kind) ? (symbol ? [] : null) : readRuns(text, kind, outsideLimit(kind, length, axis === 'row' ? rows : cols));
    if (!values && text.trim()) return false;
    if (kind === 'first-letter' && symbol && !abcLetters(state.puzzle.problem, rows, cols).includes(symbol)) return false;
    if (kind === 'block-sum' && (rows !== cols || rows < 3)) return false;
    if (fillProfile(state.currentSchemaId)?.clue === 'coral' && values?.includes('?')) return false;
    const field = axis === 'row' ? 'rowClues' : 'colClues';
    const old = state.puzzle.problem[field];
    if (kind === 'line-count' && values && Object.values(old ?? {}).some(clue =>
      clue?.[axis] === index && (clue.side ?? leadingSide(axis)) !== side && clue.values[0] !== values[0])) return false;
    // A single pivot can move to another column in one undoable edit.
    const move = kind === 'balanced-counts' && !!symbol;
    const entries = Object.entries(old ?? {}).filter(([, clue]) => (move || clue?.[axis] === index) &&
      (clue.side === undefined ? leadingSide(axis) : clue.side) === side);
    if (entries.length > 1) return false;
    if (!values && !entries.length) return true;
    const updated = { ...old };
    let key = entries[0]?.[0];
    if (key === undefined) {
      do { key = generateId(); } while (Object.hasOwn(updated, key));
    }
    if (values) updated[key] = { [axis]: index, values, ...(symbol && { text: symbol }),
      ...(side !== leadingSide(axis) && { side }) };
    else delete updated[key];
    const action: PuzzleAction = { type: 'SET_OUTSIDE_CLUES', before: { [field]: old }, after: { [field]: updated } };
    set(current => applyActionToState(current, action));
    get().historyManager.addAction(action);
    return true;
  },

  setKakuroClue: (cellId, values) => {
    const state = get();
    if (getEditableDataLayer(state.activeLayer, state.isPlayerMode) !== 'problem' ||
        !kakuroCellCorners(state, cellId)) return;
    if (values && (!isKakuroSum(values.horizontal) || !isKakuroSum(values.vertical))) return;
    const before = state.puzzle.problem.clueCells;
    const existing = findKakuroClue(before, cellId);
    if ((!values && !existing) || (values && existing &&
        existing.horizontal === values.horizontal && existing.vertical === values.vertical)) return;
    const after = { ...before };
    for (const [id, clue] of Object.entries(after)) if (clue.cellId === cellId) delete after[id];
    if (values) {
      let id = existing?.id;
      if (id === undefined) {
        do { id = generateId(); } while (Object.hasOwn(after, id));
      }
      after[id] = { id, cellId, ...values };
    }
    const actions: PuzzleAction[] = [];
    // A clue cell is a wall, so remove any old answer/problem digits atomically.
    if (values) for (const layer of ['problem', 'answer'] as const) {
      for (const number of Object.values(state.puzzle[layer].numbers)) {
        if (number.cellId === cellId) actions.push(createRemoveNumberAction(number.id, number));
      }
    }
    actions.push({ type: 'SET_KAKURO_CLUES', before, after });
    const action = createBatchAction(actions, 'Edit Kakuro clue');
    set(current => applyActionToState(current, action));
    get().historyManager.addAction(action);
  },

  // Number operations
  addNumber: (element) => {
    if (geometry() && (geometry() !== 'triangle' || element.layer !== 'problem' || !liveCell(element.cellId))) return '';
    if (ruleWorkspace() && get().workspaceEdgeChoice && (element.layer === 'answer' || !liveCell(element.cellId))) return '';
    if (digitSites() && (!get().workspaceNumbers?.[element.layer] || !liveCell(element.cellId))) return '';
    if (ruleWorkspace() && isRelationReading(get().workspaceSymbolReading) &&
        (!get().workspaceNumbers?.[element.layer] || !liveCell(element.cellId))) return '';
    const domain = inputDomain(get(), element.layer, element.cellId, element.position);
    const fill = fillProfile(get().currentSchemaId);
    const entry = entryProfile(get().currentSchemaId);
    const division = divisionProfile(get().currentSchemaId);
    if (get().currentSchemaId === 'coffeemilk') return '';
    const sightPuzzle = get().currentSchemaId;
    if (sightPuzzle === 'railpool' && (element.sightOrder !== undefined || element.clueShade !== undefined)) return '';
    if (sightPuzzle === 'yajisoko' && (element.sightOrder !== undefined || element.clueShade !== undefined ||
        boxMark(element.value, element.direction) === undefined)) return '';
    if (isArrowPuzzle(sightPuzzle) && (!domain || !liveCell(element.cellId) || element.angle !== undefined ||
        element.candidates || (element.layer === 'answer' ? sightPuzzle !== 'hebiichigo' || element.direction !== undefined :
        element.direction !== undefined && ![0,1,2,3,4].includes(element.direction)))) return '';
    const numbered = numberedLineProfile(get().currentSchemaId);
    if ((sightPuzzle === 'castle' || numbered === 'pencils' || numbered === 'balloon' || plainPath(numbered)) &&
        (element.layer !== 'problem' || element.position !== 'center' || element.sightOrder !== undefined)) return '';
    if (numbered && (!domain || !liveCell(element.cellId) || element.direction !== undefined ||
        element.angle !== undefined || element.candidates)) return '';
    if ((get().currentSchemaId === 'railpool' || tilePuzzle() || division || terrainProfile(get().currentSchemaId) === 'reflect') && (element.layer !== 'problem' || !domain || !liveCell(element.cellId) ||
        element.direction !== undefined || element.angle !== undefined || element.candidates)) return '';
    if ((entry === 'signs' || entry === 'directions') && (element.direction !== undefined || element.angle !== undefined ||
        element.candidates || element.sightOrder !== undefined)) return '';
    if (entry && (!domain || element.direction || element.angle || !liveCell(element.cellId))) return '';
    if (fill && (element.layer !== 'problem' || !domain || element.angle != null || !liveCell(element.cellId) ||
        (countedArrow(fill.clue)
          ? !validCountDirection(element.direction, element.value)
          : (element.direction ?? 0) !== 0))) return '';
    if (element.clueShade !== undefined && ((fill?.clue !== 'dual' && sightPuzzle !== 'castle') ||
        (element.clueShade !== 'black' && element.clueShade !== 'white'))) return '';
    const sight = domain?.sight && element.layer === 'problem' && element.position === 'corner' && element.cornerIndex === 1;
    if (domain && ((!sight && element.position !== 'center') || !inDomain(domain, element.value))) return '';
    if (element.sightOrder !== undefined || (domain?.sight && !liveCell(element.cellId))) return '';
    if (findKakuroClue(get().puzzle.problem.clueCells, element.cellId)) return '';
    const ring = activeRing();
    if (ring && (element.layer === 'answer' ? !domain || !liveCell(element.cellId) :
        element.position !== 'center' || !validStoredRing(element.value, ring) ||
        conflictingClue(element.cellId, element.value))) return '';
    if (element.layer === 'problem' && element.position === 'center' && (activeRing() || usesRingClues(get().currentSchemaId)) &&
        storedRings(get().puzzle.problem).has(element.cellId)) return '';
    if (element.layer === 'answer' &&
      (fixedNumber(element.cellId) || !validAnswerNumber(get().currentSchemaId, element.value))) return '';
    const id = generateNumberId();
    const fullElement: NumberElement = { ...element, id };
    if (!canEditLayer(fullElement.layer)) {
      return '';
    }
    const layer = fullElement.layer;
    if (sight) {
      // One independent corner per cell. Preserve the list order across
      // edits, serialization and undo, even if record iteration changes.
      let next = 0;
      for (const n of Object.values(get().puzzle.problem.numbers)) {
        if (n.position !== 'corner') continue;
        if (n.cellId === element.cellId || n.sightOrder === undefined) return '';
        next = Math.max(next, n.sightOrder + 1);
      }
      if (!Number.isSafeInteger(next)) return '';
      fullElement.sightOrder = next;
      placeClue(element.cellId, createAddNumberAction(fullElement), true, 'sight');
      return id;
    }
    if (tilePuzzle()) {
      placeClue(element.cellId, createAddNumberAction(fullElement), true);
      return id;
    }
    if (division) return placeDivision(fullElement, createAddNumberAction(fullElement)) ? id : '';
    if (isArrowPuzzle(sightPuzzle)) {
      const action = createAddNumberAction(fullElement);
      if (layer === 'problem') placeClue(element.cellId, action, sightPuzzle === 'hebiichigo', 'pathNumber');
      else entryAnswer(element.cellId, action);
      return id;
    }
    if (sightPuzzle === 'railpool' || numbered === 'pencils' || numbered === 'balloon' || plainPath(numbered)) {
      placeClue(element.cellId, createAddNumberAction(fullElement), false, 'pathNumber');
      return id;
    }
    if (numbered === 'armyants') {
      const action = createAddNumberAction(fullElement);
      if (layer === 'problem') placeClue(element.cellId, action, element.value !== '?', 'pathNumber');
      else entryAnswer(element.cellId, action);
      return id;
    }
    if (numbered === 'keywest') {
      const action = createAddNumberAction(fullElement);
      if (layer === 'problem') placeClue(element.cellId, action, true, 'pathNumber');
      else entryAnswer(element.cellId, action);
      return id;
    }
    if (entry) {
      const action = createAddNumberAction(fullElement);
      if (layer === 'problem') placeClue(element.cellId, action, entry !== 'directions' || element.value !== '?');
      else entryAnswer(element.cellId, action);
      return id;
    }
    if (layer === 'problem' && ring && get().workspaceCluePair) {
      const sites = pairedSites(get(), element.cellId);
      if (!sites) return '';
      const actions = sites.map(cellId => {
        const next = cellId === element.cellId ? fullElement : { ...element, cellId, id: generateNumberId() };
        return clueAction(cellId, createAddNumberAction(next), true);
      });
      applyClues(createBatchAction(actions, 'Place paired clue'));
      return id;
    }
    if (fill) {
      if (fill.clue === 'dual' && fullElement.clueShade === undefined) {
        const prior = Object.values(get().puzzle.problem.numbers).find(n => n.cellId === element.cellId);
        fullElement.clueShade = prior?.clueShade ?? 'white';
      }
      placeClue(element.cellId, createAddNumberAction(fullElement), fixedFillNumber(get().currentSchemaId));
      return id;
    }
    if (layer === 'problem' && exclusiveClues() && element.position === 'center') {
      // A number reserves its cell. Removing the number alone must
      // leave that reservation in place. Undo covers the entire edit.
      if (ring && get().workspaceBackground === 'reserved') {
        if (!liveCell(element.cellId)) return '';
        const marks = Object.values(get().puzzle.problem.surfaces).filter(s => s.cellId === element.cellId);
        if (marks.length > 1 || marks.some(s => s.color.toLowerCase() !== grayClueColor || s.displayMode === 'dot')) return '';
        const number = clueAction(element.cellId, createAddNumberAction(fullElement), true, 'number');
        applyClues(marks.length ? number : createBatchAction([
          createAddSurfaceAction({ id: generateSurfaceId(), cellId: element.cellId, color: grayClueColor,
            layer: 'problem', displayMode: 'fill' }),
          number,
        ], 'Reserve numbered cell'));
        return id;
      }
      placeClue(element.cellId, createAddNumberAction(fullElement),
        exclusiveClues() === 'all' && !sharesDigit(get().workspaceNumbers?.problem, element.value),
        (get().workspaceBackground || overlay()) && 'number');
      return id;
    }
    const replaced = Object.values(get().puzzle[layer].numbers).filter(num =>
      fullElement.position === 'center' && num.position === 'center' &&
      num.cellId === fullElement.cellId &&
      (domain !== undefined || isDirectionalNumber(fullElement) || isDirectionalNumber(num)),
    );
    set((state) => {
      const newNumbers = { ...state.puzzle[layer].numbers, [id]: fullElement };
      for (const previous of replaced) delete newNumbers[previous.id];
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: { ...state.puzzle[layer], numbers: newNumbers },
        },
      };
    });
    const addition = createAddNumberAction(fullElement);
    // A replacement must restore the previous center entry in the same undo step,
    // without starting/ending a group owned by the surrounding pointer gesture.
    get().historyManager.addAction(replaced.length ? createBatchAction([
      ...replaced.map(previous => createRemoveNumberAction(previous.id, previous)),
      addition,
    ], 'Replace number') : addition);
    return id;
  },

  removeNumber: (id) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const element = state.puzzle[layer].numbers[id];
    if (element && layer === 'problem' && activeRing() && state.workspaceCluePair) {
      const group = relatedNumbers(state, element);
      if (group) applyClues(createBatchAction(group.map(n => createRemoveNumberAction(n.id, n)), 'Remove paired clue'));
      return;
    }
    if (element && layer === 'problem' && activeRing() && needsNumber(state.workspaceBackground) &&
        element.position === 'center') {
      const linked = Object.values(state.puzzle.problem.surfaces).filter(s => s.cellId === element.cellId);
      if (linked.length > 1) return;
      if (linked.length) {
        const action = createBatchAction([createRemoveNumberAction(id, element),
          createRemoveSurfaceAction(linked[0].id, linked[0])], 'Remove colored clue');
        set(current => applyActionToState(current, action));
        state.historyManager.addAction(action);
        return;
      }
    }
    if (element) {
      set((state) => {
        const dataLayer = toDataLayer(state.activeLayer);
        const newNumbers = { ...state.puzzle[dataLayer].numbers };
        delete newNumbers[id];
        return {
          puzzle: {
            ...state.puzzle,
            [dataLayer]: {
              ...state.puzzle[dataLayer],
              numbers: newNumbers,
            },
          },
        };
      });
      get().historyManager.addAction(createRemoveNumberAction(id, element));
    }
  },

  updateNumber: (id, value, appearance) => {
    const state = get();
    if (state.activeLayer === 'answer' && !validAnswerNumber(state.currentSchemaId, value)) return;
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const element = state.puzzle[layer].numbers[id];
    const domain = inputDomain(state, layer, element?.cellId, element?.position);
    const fill = fillProfile(state.currentSchemaId);
    const division = divisionProfile(state.currentSchemaId);
    if (numberedLineProfile(state.currentSchemaId) && (!element || element.id !== id || element.layer !== layer ||
        !domain || !liveCell(element.cellId))) return;
    if ((state.currentSchemaId === 'railpool' || tilePuzzle() || division || terrainProfile(state.currentSchemaId) === 'reflect') && (!element || element.id !== id || element.layer !== layer || !domain ||
        !liveCell(element.cellId) || layer !== 'problem')) return;
    if (fill && (!element || layer !== 'problem' || !domain || !liveCell(element.cellId))) return;
    const sightPuzzle = isArrowPuzzle(state.currentSchemaId);
    if (state.currentSchemaId === 'yajisoko' && (layer !== 'problem' ||
        boxMark(value, appearance?.direction ?? element?.direction) === undefined)) return;
    if (sightPuzzle && (!element || element.id !== id || element.layer !== layer || !domain || !liveCell(element.cellId))) return;
    if (appearance?.direction !== undefined && (sightPuzzle ?
        layer !== 'problem' || ![0,1,2,3,4].includes(appearance.direction) : !countedArrow(fill?.clue))) return;
    if (countedArrow(fill?.clue) && !validCountDirection(appearance?.direction ?? element?.direction, value)) return;
    if (appearance?.clueShade !== undefined && ((fill?.clue !== 'dual' && state.currentSchemaId !== 'castle') ||
        (appearance.clueShade !== 'black' && appearance.clueShade !== 'white'))) return;
    const sight = domain?.sight && element?.position === 'corner' && element.cornerIndex === 1;
    if (domain && (!element || (!sight && element.position !== 'center') || !inDomain(domain, value) ||
        (domain.sight || entryProfile(state.currentSchemaId)) && !liveCell(element.cellId))) return;
    const ring = activeRing();
    if (ring && (layer === 'answer' ? !domain || !element || !liveCell(element.cellId) :
        !validStoredRing(value, ring) || (element && conflictingClue(element.cellId, value)))) return;
    if (element && layer === 'answer' && fixedNumber(element.cellId)) return;
    if (element) {
      const updatedElement = {
        ...element,
        value,
        ...(appearance?.direction !== undefined && { direction: appearance.direction }),
        ...(appearance && (appearance.clueShade || state.currentSchemaId === 'castle' && 'clueShade' in appearance) &&
          { clueShade: appearance.clueShade }),
        color: appearance?.color ?? element.color,
        size: appearance?.size ?? element.size,
      };
      const appearanceChanged = updatedElement.color !== element.color || updatedElement.size !== element.size ||
        updatedElement.clueShade !== element.clueShade || updatedElement.direction !== element.direction;
      if (element.value === value && !appearanceChanged) return;
      if (sightPuzzle && layer === 'problem') {
        placeClue(element.cellId, createAddNumberAction(updatedElement), state.currentSchemaId === 'hebiichigo', 'pathNumber');
        return;
      }
      if (layer === 'problem' && (entryProfile(state.currentSchemaId) === 'directions' ||
          numberedLineProfile(state.currentSchemaId) === 'armyants')) {
        // A question is editable in play. Changing it to a fixed
        // clue must remove the previous answer atomically.
        placeClue(element.cellId, createAddNumberAction(updatedElement), value !== '?',
          numberedLineProfile(state.currentSchemaId) === 'armyants' ? 'pathNumber' : undefined);
        return;
      }
      if (division) {
        placeDivision(updatedElement, createAddNumberAction(updatedElement));
        return;
      }
      if (layer === 'problem' && ring && state.workspaceCluePair) {
        const group = relatedNumbers(state, element);
        if (!group) return;
        const actions = group.flatMap(n => [
          createRemoveNumberAction(n.id, n),
          createAddNumberAction({ ...n, value, color: updatedElement.color, size: updatedElement.size }),
        ]);
        applyClues(createBatchAction(actions, 'Update paired clue'));
        return;
      }
      set((state) => {
        return {
          puzzle: {
            ...state.puzzle,
            [layer]: {
              ...state.puzzle[layer],
              numbers: {
                ...state.puzzle[layer].numbers,
                [id]: updatedElement,
              },
            },
          },
        };
      });
      // Paint may apply its selected brush along with the value. Restore both
      // in one undo step without ending a surrounding pointer history group.
      get().historyManager.addAction(appearanceChanged ? createBatchAction([
        createRemoveNumberAction(id, element),
        createAddNumberAction(updatedElement),
      ], 'Edit number') : createUpdateNumberAction(id, element.value, value, layer));
    }
  },

  // Symbol operations
  addSymbol: (element) => {
    if (get().currentSchemaId === 'hebiichigo' || (cellLoop(get().currentSchemaId) &&
        (element.layer !== 'answer' || element.pointType !== 'edge' || element.symbolType !== 'cross'))) return '';
    if (divisionProfile(get().currentSchemaId)) return '';
    if (!canEditLayer(element.layer)) return '';
    const target = resolveBoardPoint(element.cellId, element.pointType, get());
    if (ruleWorkspace() && !target) return '';
    const tile = tilePuzzle();
    if (get().currentSchemaId === 'balloon') return '';
    if (get().currentSchemaId === 'pencils') {
      const { cellId, layer, symbolType } = element;
      if (element.pointType !== 'cell' || target?.type !== 'cell' || !liveCell(cellId) ||
          element.rotation !== 0 || element.directions || element.directionAngles ||
          !pencilTips.some(t => t.symbol === symbolType)) return '';
      const { problem, answer } = get().puzzle;
      if (layer === 'answer' && (Object.values(problem.numbers).some(n => n.cellId === cellId) ||
          Object.values(problem.symbols).some(s => atCell(s, cellId)))) return '';
      const symbols = layer === 'problem' ? problem.symbols : answer.symbols;
      const previous = Object.values(symbols).filter(s => atCell(s, cellId));
      if (previous.length > 1) return '';
      const [old] = previous;
      if (old?.symbolType === symbolType) return old.id;
      const id = old?.id ?? generateSymbolId();
      const add = createAddSymbolAction({ ...element, id });
      if (layer === 'problem') placeClue(cellId, add, false, 'pathNumber');
      else applyClues(old ? createBatchAction([createRemoveSymbolAction(id, old), add], 'Turn pencil tip') : add);
      return id;
    }
    const diagonal = get().currentSchemaId === 'nanameguri';
    if (diagonal && (element.layer !== 'problem' || !target || !liveCell(element.cellId) ||
        tileValue('diagonal', element) === undefined)) return '';
    if (tile && (!target || (element.layer === 'problem' ? tile !== 'slant' :
      tileValue(tile, element) === undefined || !liveCell(element.cellId)))) return '';
    const sites = digitSites();
    if (sites) {
      const mark = siteMark(sites, element);
      if (!mark || !liveCell(element.cellId)) return '';
      const id = generateSymbolId();
      placeClue(element.cellId, createAddSymbolAction({ ...element, id }), siteRole(sites, mark) === 'unused');
      return id;
    }
    const pointType = element.pointType ?? target?.type;
    const entry = entryProfile(get().currentSchemaId);
    if (entry) {
      const mark = entrySymbol(entry, element);
      if (!target || !mark) return '';
      if (pointType === 'cell') {
        if (!liveCell(element.cellId)) return '';
        const id = generateSymbolId();
        // A required Sukoro cell can retain a digit but never a blank mark.
        placeClue(element.cellId, createAddSymbolAction({ ...element, id }), true, mark === 'required' ? 'required' : undefined);
        return id;
      }
      const state = get();
      const ctx = { ...state, referenceMode: state.useTopology ? 'topology' as const : 'grid' as const };
      const b = lattice(ctx);
      if (pointType !== 'edge' || !b || !dotTargets(ctx, b)?.has(element.cellId)) return '';
      const previous = Object.values(state.puzzle.problem.symbols).filter(s =>
        s.pointType === 'edge' && s.cellId === element.cellId);
      if (previous.length > 1) return '';
      const old = previous[0];
      if (old?.symbolType === element.symbolType) return old.id;
      const id = old?.id ?? generateSymbolId();
      const add = createAddSymbolAction({ ...element, id });
      applyClues(old ? createBatchAction([createRemoveSymbolAction(id, old), add], 'Replace edge dot') : add);
      return id;
    }
    const fill = fillProfile(get().currentSchemaId);
    if (fill) {
      if (element.layer !== 'problem' || !target) return '';
      if (fill.clue === 'growth') {
        const { symbolType, cellId } = element;
        if (pointType !== 'cell' || !liveCell(cellId) || element.rotation !== 0 || element.directions ||
            element.directionAngles || symbolType !== growthMark.black && symbolType !== growthMark.unused) return '';
        const { problem, answer } = get().puzzle;
        const matches = Object.values(problem.symbols).filter(s => s.pointType === 'cell' && s.cellId === cellId);
        if (matches.length > 1) return '';
        const [old] = matches;
        if (old?.symbolType === symbolType) return old.id;
        const id = old?.id ?? generateSymbolId();
        const actions: PuzzleAction[] = old ? [createRemoveSymbolAction(old.id, old)] : [];
        for (const mark of Object.values(answer.surfaces)) {
          if (mark.cellId === cellId) actions.push(createRemoveSurfaceAction(mark.id,mark));
        }
        if (symbolType === growthMark.unused) for (const line of Object.values(problem.lines)) {
          if (line.from === cellId || line.to === cellId) actions.push(createRemoveLineAction(line.id,line));
        }
        actions.push(createAddSymbolAction({ ...element, id, pointType }));
        applyClues(actions.length === 1 ? actions[0] : createBatchAction(actions, 'Set growth cell'));
        return id;
      }
      if (contactClue(fill.clue) || fill.clue === 'guide') {
        if (!pointType || element.rotation !== 0 || element.directions || element.directionAngles) return '';
        const state = get();
        const ctx = { ...state, referenceMode: state.useTopology ? 'topology' as const : 'grid' as const };
        const b = lattice(ctx);
        if (!b) return '';
        const guide = fill.clue === 'guide';
        const star = guide && element.symbolType === guideSymbol.star;
        if (guide) {
          if (pointType !== 'cell' || !b.cells.has(element.cellId) ||
              (!star && guideDirection(element.symbolType) < 0)) return '';
        } else {
          if (!contactValue(fill.clue, pointType, element.symbolType) ||
              !pointSites(ctx, b)?.[pointType]?.has(element.cellId)) return '';
        }
        // Moving the star keeps both arrow records, even on the two
        // affected cells. A color change only touches this kind of point.
        const matches = Object.values(state.puzzle.problem.symbols).filter(s => s.pointType === pointType &&
          (star ? s.symbolType === guideSymbol.star : s.cellId === element.cellId && (!guide || s.symbolType !== guideSymbol.star)));
        if (matches.length > 1) return '';
        const [old] = matches;
        if (old && old.cellId === element.cellId && old.symbolType === element.symbolType) return old.id;
        if (old && star && !b.cells.has(old.cellId)) return '';
        const id = old?.id ?? generateSymbolId();
        const actions: PuzzleAction[] = old ? [createRemoveSymbolAction(old.id, old)] : [];
        if (guide || fill.clue === 'roadMajority' && pointType === 'cell') for (const mark of Object.values(state.puzzle.answer.surfaces)) {
          if (mark.cellId === element.cellId) actions.push(createRemoveSurfaceAction(mark.id, mark));
        }
        actions.push(createAddSymbolAction({ ...element, pointType, id }));
        applyClues(actions.length === 1 ? actions[0] : createBatchAction(actions, 'Replace point clue'));
        return id;
      }
      if (fill.clue === 'maze') {
        const next = element.symbolType;
        if (!mazeCode(next) || pointType !== 'cell' || !liveCell(element.cellId) ||
            element.rotation !== 0 || element.directions || element.directionAngles) return '';
        const problem = get().puzzle.problem;
        const movesStart = next === mazeSymbol.start || next === mazeSymbol.both;
        const movesGoal = next === mazeSymbol.goal || next === mazeSymbol.both;
        const actions: PuzzleAction[] = [];
        let moving: string | undefined;
        let start = false, goal = false;
        const occupied = new Set<string>();
        for (const [id, s] of Object.entries(problem.symbols)) {
          if (s.id !== id || s.layer !== 'problem' || s.pointType !== 'cell' || !atCell(s, s.cellId) ||
              !mazeCode(s.symbolType) || occupied.has(s.cellId)) return '';
          occupied.add(s.cellId);
          const wasStart = s.symbolType === mazeSymbol.start || s.symbolType === mazeSymbol.both;
          const wasGoal = s.symbolType === mazeSymbol.goal || s.symbolType === mazeSymbol.both;
          if (wasStart && start || wasGoal && goal) return '';
          start ||= wasStart;
          goal ||= wasGoal;
          if (s.cellId === element.cellId || !(movesStart && wasStart || movesGoal && wasGoal)) continue;
          actions.push(createRemoveSymbolAction(id, s));
          // Splitting S/G leaves the other endpoint in its current cell.
          if (wasStart && wasGoal && next !== mazeSymbol.both) {
            actions.push(createAddSymbolAction({ ...s, symbolType: movesStart ? mazeSymbol.goal : mazeSymbol.start }));
          } else if (s.symbolType === next) moving = id;
        }
        const id = moving ?? generateSymbolId();
        const add = createAddSymbolAction({ ...element, pointType, id });
        actions.push(clueAction(element.cellId, add, true));
        applyClues(actions.length === 1 ? actions[0] : createBatchAction(actions, 'Move maze endpoint'));
        return id;
      }
      if (symbolFill(fill.clue)) {
        if ((fill.clue === 'park' || fill.clue === 'fleet') && (element.rotation !== 0 || element.directions || element.directionAngles)) return '';
        const valid = fill.clue === 'fleet' ? !!shipPart(element.symbolType) :
          fill.clue === 'camps' ? element.symbolType === 'treePine' : !!circleClue(element.symbolType);
        if (pointType !== 'cell' || !valid || !liveCell(element.cellId)) return '';
        const id = generateSymbolId();
        placeClue(element.cellId, createAddSymbolAction({ ...element, pointType, id }), true);
        return id;
      }
      if (fill.clue !== 'vertex' || element.pointType !== 'vertex' || typeof readVertexSymbol(element.symbolType) !== 'number') return '';
      try {
        if (!vertexRows(get().grid, get()).some(row => row.includes(element.cellId))) return '';
      } catch {
        return '';
      }
    }
    const kind = geometry();
    if ((kind || fill?.clue === 'vertex') && element.layer === 'problem') {
      if (kind && (!vertexMark(kind, element) || !vertexTargets(get(), kind)?.points.has(element.cellId))) return '';
      const previous = Object.values(get().puzzle.problem.symbols).find(s =>
        s.pointType === 'vertex' && s.cellId === element.cellId);
      if (previous?.symbolType === element.symbolType) return previous.id;
      const id = previous?.id ?? generateSymbolId();
      const add = createAddSymbolAction({ ...element, id });
      applyClues(previous ? createBatchAction([createRemoveSymbolAction(id, previous), add], 'Replace vertex clue') : add);
      return id;
    }
    if (kind && (kind === 'marked-pairs' || kind === 'kouchoku' || tileValue(kind, element) === undefined || !liveCell(element.cellId))) return '';
    if (element.layer === 'problem' && overlay() && element.pointType !== 'cell') return '';
    if (element.layer === 'answer' && pointType === 'cell' && fixedCell(element.cellId)) return '';
    const reading = get().currentSchemaId === null ? get().workspaceSymbolReading : undefined;
    if (isRelationReading(reading) && element.layer === 'answer') {
      if (reading === 'room-arrows') {
        if (element.pointType !== 'cell' || arrowValue(element) === undefined) return '';
      } else if (!get().workspaceEdgeChoice) return '';
    }
    const clue = reading && element.layer === 'problem' ? placedCellHint(element, reading) : undefined;
    if (reading && element.layer === 'problem') {
      if (element.pointType !== 'cell' || !clue || !resolveBoardPoint(element.cellId, 'cell', get())) return '';
      if (reading === 'toward-star') {
        const state = get();
        const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' });
        const at = board?.cells.get(element.cellId);
        if (clue === goalMark && Object.values(state.puzzle.problem.symbols).some(s =>
          s.symbolType === goalMark.symbolType && (s.pointType !== 'cell' || !board?.cells.has(s.cellId)))) return '';
        if (!board || !at || cardinalSteps.some(({ dr, dc }, i) =>
          clue.directions?.[i] && !board.at(at.row + dr, at.col + dc))) return '';
      }
    }
    if (activeRing() === 'one-more-hint') {
      if (element.layer !== 'problem' || element.pointType !== 'cell' ||
          element.symbolType !== 'line-d2' || element.rotation !== 0) return '';
      const state = get();
      const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' });
      if (!board?.cells.has(element.cellId)) return '';
      const excluded = new Set(Object.values(state.puzzle.problem.symbols).map(s => s.cellId));
      excluded.add(element.cellId);
      if (excluded.size >= board.cells.size) return '';
    }
    if (element.layer === 'problem' && exclusiveClues() && pointType === 'cell') {
      const id = generateSymbolId();
      if (overlay()) {
        if (overlay() !== 'circle' || element.pointType !== 'cell' || element.symbolType !== 'circle' || element.rotation !== 0) return '';
        placeClue(element.cellId, createAddSymbolAction({ ...element, id }), false, 'background');
        return id;
      }
      placeClue(element.cellId, createAddSymbolAction({ ...element, pointType, id }),
        locksCell(reading), clue === goalMark ? 'target' : undefined);
      return id;
    }
    // Scoped answer symbols share one slot on a cell. Keep unrelated text,
    // other point kinds, and free drawing symbols independent.
    const state = get();
    const edgeTarget = element.layer === 'answer' && exclusiveEdge();
    if (edgeTarget) {
      const choice = edgeChoice(state, edgeTarget, element);
      if (!choice) return '';
      if (choice.mark) return choice.mark.id;
      const { stroke } = choice;
      const id = generateSymbolId();
      const add = createAddSymbolAction({ ...element, id });
      applyClues(stroke ? createBatchAction([createRemoveLineAction(stroke.id, stroke), add],
        'Replace line with cross') : add);
      return id;
    }
    const coffee = element.layer === 'problem' && state.currentSchemaId === 'coffeemilk';
    if (coffee && (pointType !== 'cell' || !liveCell(element.cellId) || !coffeeCircles.includes(element.symbolType) ||
        element.rotation !== 0)) return '';
    if (element.layer === 'problem' && !coffee && hasCirclePaths(state.currentSchemaId)) return '';
    const choices = diagonal ? tileOptions('diagonal').map(t => t.symbol as string) :
      coffee ? coffeeCircles : element.layer === 'answer' && pointType === 'cell' ? cellAnswers() : undefined;
    const boundary = element.layer === 'problem' && activeRing() === 'boundary-runs';
    if (boundary) {
      if ((pointType !== 'vertex' && pointType !== 'edge') || element.pointType !== pointType ||
          readBoundaryRun(element.symbolType) === undefined) return '';
      if (state.useTopology) {
        const target = (pointType === 'edge' ? state.topology?.edges : state.topology?.vertices)?.get(element.cellId);
        if (!target || target.id !== element.cellId) return '';
        const adjacent = target.adjacentCells;
        const boundaryKey = pointType === 'edge' ? 'boundaryEdges' : 'boundaryVertices';
        const board = lattice({ ...state, referenceMode: 'topology' });
        if (!board || adjacent.length !== (pointType === 'edge' ? 2 : 4) ||
            new Set(adjacent).size !== adjacent.length ||
            !adjacent.every(id => board.cells.has(id) &&
              state.topology?.cells.get(id)?.[boundaryKey].includes(element.cellId))) return '';
      } else {
        const { grid } = state;
        const index = pointType === 'edge' ? getEdgeIndexById(element.cellId, grid) : getVertexIndexById(element.cellId, grid);
        if (!index) return '';
        const r = index.row - (grid.marginTop ?? 0), c = index.col - (grid.marginLeft ?? 0);
        const axis = 'type' in index ? index.type : undefined;
        if (r < (axis === 'v' ? 0 : 1) || r >= grid.rows || c < (axis === 'h' ? 0 : 1) || c >= grid.cols) return '';
      }
    }
    const exclusive = choices?.includes(element.symbolType);
    const previous = boundary || exclusive || element.symbolType.startsWith('text-')
      ? Object.values(state.puzzle[element.layer].symbols).filter(s => s.cellId === element.cellId &&
        pointType !== undefined && resolveBoardPoint(s.cellId, s.pointType, state)?.type === pointType &&
        (boundary || (exclusive ? choices?.includes(s.symbolType) : s.symbolType.startsWith('text-'))))
      : [];
    const id = previous[0]?.id ?? generateSymbolId();
    const fullElement: SymbolElement = { ...element, ...(pointType && { pointType }), id };
    if (previous.length === 1 && JSON.stringify(previous[0]) === JSON.stringify(fullElement)) return id;
    set((state) => {
      const symbols = { ...state.puzzle[element.layer].symbols };
      previous.forEach(s => delete symbols[s.id]);
      symbols[id] = fullElement;
      return { puzzle: { ...state.puzzle, [element.layer]: { ...state.puzzle[element.layer], symbols } } };
    });
    const addition = createAddSymbolAction(fullElement);
    get().historyManager.addAction(previous.length ? createBatchAction([
      ...previous.map(s => createRemoveSymbolAction(s.id, s)), addition,
    ], exclusive ? 'Replace answer symbol' : 'Edit text') : addition);
    return id;
  },

  resizeSymbol: (id, size) => editSymbol(id, { size }),
  rotateSymbol: (id, rotation) => editSymbol(id, { rotation }),

  editDirectionSymbol: change => {
    const state = get();
    const target = directionTarget(state);
    if (!target) return;
    const { cellId, layer, symbol, mode, symbolType } = target;
    if (layer === 'answer' && fixedCell(cellId)) return;

    // A tool or palette change is only an edit if an arrow already exists.
    if (change.type === 'color') {
      if (symbol && symbol.color !== change.color) editSymbol(symbol.id, { color: change.color });
      return;
    }
    if (change.type === 'shape') {
      if (symbol && symbol.symbolType !== symbolType) {
        // A derived slot follows the shape. Preserve explicit slots from imports.
        const slot = symbol.objectKey === symbol.symbolType ? { objectKey: symbolType } : {};
        editSymbol(symbol.id, { symbolType, ...slot });
      }
      return;
    }
    const { color, symbolSize: size } = state.toolSettings;
    const placement = { layer, cellId, pointType: 'cell' as const, symbolType, objectKey: symbolType, color, size };
    if (change.type === 'angle') {
      if (mode !== 'single' || !Number.isFinite(change.rotation)) return;
      if (symbol) state.rotateSymbol(symbol.id, change.rotation);
      else state.addSymbol({ ...placement, rotation: change.rotation });
      return;
    }

    const { directions, directionAngles } = change;
    if (mode !== 'multi' || directions.length !== directionAngles.length || !directionAngles.every(Number.isFinite)) return;
    if (!directions.some(Boolean)) {
      if (symbol) state.removeSymbol(symbol.id);
      return;
    }
    const next = { directions: [...directions], directionAngles: [...directionAngles] };
    if (!symbol) {
      state.addSymbol({ ...placement, rotation: 0, ...next });
    } else if (directions.length !== symbol.directions?.length || directionAngles.length !== symbol.directionAngles?.length ||
        directions.some((value, i) => value !== symbol.directions?.[i] || directionAngles[i] !== symbol.directionAngles?.[i])) {
      editSymbol(symbol.id, next);
    }
  },

  removeSymbol: (id) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const element = state.puzzle[layer].symbols[id];
    const sites = entryProfile(state.currentSchemaId) === 'circles' ? 'circles' : digitSites();
    if (element && layer === 'problem' && sites && siteRole(sites, null) === 'unused') {
      if (!siteMark(sites, element) || !liveCell(element.cellId)) return;
      // Removing an active site also removes its digit. In a pickup
      // sequence the last ordinal ceases to exist on the whole board.
      const count = Object.values(state.puzzle.problem.symbols).length - 1;
      const affected = Object.values(state.puzzle.answer.numbers).filter(n =>
        n.cellId === element.cellId || (sites === 'stones' && Number(n.value) > count));
      applyClues(createBatchAction([
        ...affected.map(n => createRemoveNumberAction(n.id, n)),
        createRemoveSymbolAction(id, element),
      ], 'Remove number site'));
      return;
    }
    const shape = geometry();
    if (element && layer === 'problem' && shape && joinsVertices(shape)) {
      const targets = vertexTargets(state, shape);
      if (!targets?.marked.has(element.cellId)) return;
      const incident = Object.values(state.puzzle.answer.lines).filter(line =>
        (line.from === element.cellId || line.to === element.cellId) && markedSegment(line, targets.marked) !== undefined);
      const remove = createRemoveSymbolAction(id, element);
      applyClues(incident.length ? createBatchAction([
        ...incident.map(line => createRemoveLineAction(line.id, line)), remove,
      ], 'Remove vertex and incident segments') : remove);
      return;
    }
    if (element) {
      set((state) => {
        const dataLayer = toDataLayer(state.activeLayer);
        const newSymbols = { ...state.puzzle[dataLayer].symbols };
        delete newSymbols[id];
        return {
          puzzle: {
            ...state.puzzle,
            [dataLayer]: {
              ...state.puzzle[dataLayer],
              symbols: newSymbols,
            },
          },
        };
      });
      get().historyManager.addAction(createRemoveSymbolAction(id, element));
    }
  },

  // Cage operations
  addCage: (element) => {
    if (editingPairs()) {
      const state = get();
      const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' });
      const cells = element.cells;
      const problem = state.puzzle.problem;
      if (element.layer !== 'problem' || element.style !== 'solid' || element.color !== '#000000' ||
          element.label !== undefined || cells.length !== 2 || !board?.cells.get(cells[0])?.neighbors.includes(cells[1]) ||
          Object.values(problem.cages).some(c => c.cells.some(id => cells.includes(id))) ||
          Object.values(problem.numbers).some(n => cells.includes(n.cellId))) return '';
    }
    const id = generateCageId();
    const fullElement: CageElement = { ...element, id };
    if (!canEditLayer(fullElement.layer)) {
      return '';
    }
    set((state) => {
      const layer = fullElement.layer;
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            cages: {
              ...state.puzzle[layer].cages,
              [id]: fullElement,
            },
          },
        },
      };
    });
    get().historyManager.addAction(createAddCageAction(fullElement));
    return id;
  },

  removeCage: (id) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const element = state.puzzle[layer].cages[id];
    if (element && editingPairs()) {
      if (layer !== 'problem' || element.id !== id || element.layer !== layer) return;
      // Both marks belong to the pair. Removing it also restores the
      // underlying white cells, and undo brings back both marks together.
      const actions = removePairMarks(element.cells);
      actions.push(createRemoveCageAction(id, element));
      const action = createBatchAction(actions, 'Remove pair');
      set(current => applyActionToState(current, action));
      state.historyManager.addAction(action);
      return;
    }
    if (element) {
      set((state) => {
        const dataLayer = toDataLayer(state.activeLayer);
        const newCages = { ...state.puzzle[dataLayer].cages };
        delete newCages[id];
        return {
          puzzle: {
            ...state.puzzle,
            [dataLayer]: {
              ...state.puzzle[dataLayer],
              cages: newCages,
            },
          },
        };
      });
      get().historyManager.addAction(createRemoveCageAction(id, element));
    }
  },

  // Special operations
  addSpecial: (element) => {
    const id = generateSpecialId();
    const fullElement: SpecialElement = { ...element, id };
    if (!canEditLayer(fullElement.layer)) {
      return '';
    }
    set((state) => {
      const layer = fullElement.layer;
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            specials: {
              ...state.puzzle[layer].specials,
              [id]: fullElement,
            },
          },
        },
      };
    });
    get().historyManager.addAction(createAddSpecialAction(fullElement));
    return id;
  },

  shortenSpecial: (id) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) return;
    const element = state.puzzle[layer].specials[id];
    if (!element || !['arrow', 'thermo'].includes(element.type) || element.points.length <= 2) return;
    const shortened = { ...element, points: element.points.slice(0, -1) };
    set(state => ({
      puzzle: { ...state.puzzle, [layer]: { ...state.puzzle[layer], specials: {
        ...state.puzzle[layer].specials, [id]: shortened,
      } } },
    }));
    get().historyManager.addAction(createBatchAction([
      createRemoveSpecialAction(id, element), createAddSpecialAction(shortened),
    ], 'Shorten special tip'));
  },

  removeSpecial: (id) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const element = state.puzzle[layer].specials[id];
    if (element) {
      set((state) => {
        const dataLayer = toDataLayer(state.activeLayer);
        const newSpecials = { ...state.puzzle[dataLayer].specials };
        delete newSpecials[id];
        return {
          puzzle: {
            ...state.puzzle,
            [dataLayer]: {
              ...state.puzzle[dataLayer],
              specials: newSpecials,
            },
          },
        };
      });
      get().historyManager.addAction(createRemoveSpecialAction(id, element));
    }
  },

  // BoxLine operations
  addBoxLine: (element) => {
    const id = generateBoxLineId();
    const fullElement: BoxLineElement = { ...element, id };
    if (!canEditLayer(fullElement.layer)) {
      return '';
    }
    set((state) => {
      const layer = fullElement.layer;
      return {
        puzzle: {
          ...state.puzzle,
          [layer]: {
            ...state.puzzle[layer],
            boxLines: {
              ...state.puzzle[layer].boxLines,
              [id]: fullElement,
            },
          },
        },
      };
    });
    get().historyManager.addAction(createAddBoxLineAction(fullElement));
    return id;
  },

  removeBoxLine: (id) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const boxLines = state.puzzle[layer].boxLines || {};
    if (boxLines[id]) {
      set((state) => {
        const dataLayer = toDataLayer(state.activeLayer);
        const newBoxLines = { ...state.puzzle[dataLayer].boxLines };
        delete newBoxLines[id];
        return {
          puzzle: {
            ...state.puzzle,
            [dataLayer]: {
              ...state.puzzle[dataLayer],
              boxLines: newBoxLines,
            },
          },
        };
      });
      get().historyManager.addAction(createRemoveBoxLineAction(id, boxLines[id]));
    }
  },

  updateBoxLine: (id, cells) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const boxLines = state.puzzle[layer].boxLines || {};
    const element = boxLines[id];
    if (element) {
      if (element.cells.length === cells.length && element.cells.every((cell, index) => cell === cells[index])) return;
      const updated = { ...element, cells: [...cells] };
      set((state) => {
        const dataLayer = toDataLayer(state.activeLayer);
        return {
          puzzle: {
            ...state.puzzle,
            [dataLayer]: {
              ...state.puzzle[dataLayer],
              boxLines: {
                ...state.puzzle[dataLayer].boxLines,
                [id]: updated,
              },
            },
          },
        };
      });
      get().historyManager.addAction(createBatchAction([
        createRemoveBoxLineAction(id, element), createAddBoxLineAction(updated),
      ], 'Edit boxline'));
    }
  },

  // DirectionalClue operations
  addDirectionalClue: (element) => get().addNumber({
    cellId: element.cellId,
    value: getDirectionalClueDisplayValue(element) ?? '',
    size: 'large',
    position: 'center',
    direction: element.direction,
    angle: element.angle ?? null,
    color: element.color || '#000',
    layer: element.layer,
    objectKey: element.objectKey,
  }),

  removeDirectionalClue: (id) => get().removeNumber(id),

  // Line group operations (for arrow chains, etc.)
  addLineGroup: (lineIds, groupType) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return '';
    }
    const lines = state.puzzle[layer].lines || {};
    const context: GeometryContext = { grid: state.grid, topology: state.topology, useTopology: state.useTopology };

    // Build LineWithPosition array using helper
    if (lineIds.length < 2 || new Set(lineIds).size !== lineIds.length) return '';
    const groupLines = buildLinesWithPosition(lineIds, lines, context, layer);
    if (groupLines.length !== lineIds.length) return '';

    // Normalize and get arrow directions using helper
    const { id, lineIds: normalizedIds, arrowDirections } = normalizeLineGroupWithExisting(groupLines);
    editGroups(layer, {
      ...state.puzzle[layer].lineGroups,
      [id]: { id, lineIds: normalizedIds, groupType, layer },
    }, arrowDirections);
    return id;
  },

  removeLineGroup: (groupId) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const groups = state.puzzle[layer].lineGroups || {};
    const group = groups[groupId];
    if (group?.id !== groupId || group.layer !== layer) return;

    const lines = state.puzzle[layer].lines || {};
    const context: GeometryContext = { grid: state.grid, topology: state.topology, useTopology: state.useTopology };

    // Build LineWithPosition array and normalize to get correct arrow directions
    const groupLines = buildLinesWithPosition(group.lineIds, lines, context, layer);
    const { arrowDirections } = normalizeLineGroupWithExisting(groupLines);
    const remaining = { ...groups };
    delete remaining[groupId];
    editGroups(layer, remaining, arrowDirections);
  },

  addLinesToGroup: (groupId, lineIds) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) return;
    const { lineGroups: groups, lines } = state.puzzle[layer];
    const group = groups?.[groupId];
    if (group?.id !== groupId || group.layer !== layer) return;
    const members = [...new Set([...group.lineIds, ...lineIds])];
    if (members.length === group.lineIds.length ||
        buildLinesWithPosition(members, lines, state, layer).length !== members.length) return;
    editGroups(layer, { ...groups, [groupId]: { ...group, lineIds: members } });
  },

  removeLinesFromGroup: (groupId, lineIds) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) return;
    const groups = state.puzzle[layer].lineGroups;
    const group = groups?.[groupId];
    if (group?.id !== groupId || group.layer !== layer) return;
    const removed = new Set(lineIds);
    const remaining = group.lineIds.filter(id => !removed.has(id));
    const updated = { ...groups };
    if (remaining.length < 2) delete updated[groupId];
    else updated[groupId] = { ...group, lineIds: remaining };
    editGroups(layer, updated);
  },

  getLineGroup: (lineId) => {
    const state = get();
    const layer = toDataLayer(state.activeLayer);
    const groups = state.puzzle[layer].lineGroups || {};
    return Object.values(groups).find(group => group.lineIds.includes(lineId));
  },

  splitLineGroup: (groupId, splitAtLineId) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return { group1: null, group2: null };
    }
    const groups = state.puzzle[layer].lineGroups || {};
    const group = groups[groupId];

    if (group?.id !== groupId || group.layer !== layer || !group.lineIds.includes(splitAtLineId)) {
      return { group1: null, group2: null };
    }

    const lines = state.puzzle[layer].lines || {};
    const context: GeometryContext = { grid: state.grid, topology: state.topology, useTopology: state.useTopology };

    // Build LineWithPosition array using helper
    const groupLines = buildLinesWithPosition(group.lineIds, lines, context, layer);

    // Normalize the chain first
    const normalizedChain = normalizeChain(groupLines);
    if (!normalizedChain || groupLines.length !== group.lineIds.length) {
      return { group1: null, group2: null };
    }

    // Split the chain
    const splitResult = splitChain(normalizedChain, splitAtLineId, groupLines);
    if (!splitResult.before && !splitResult.after) return { group1: null, group2: null };

    let newGroup1: LineGroup | null = null;
    let newGroup2: LineGroup | null = null;
    const newGroups = { ...groups };

    // Remove the original group
    delete newGroups[groupId];

    // Create new groups if they have 2+ lines
    if (splitResult.before && splitResult.before.lineIds.length >= 2) {
      const id1 = `lg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      newGroup1 = {
        id: id1,
        lineIds: splitResult.before.lineIds,
        groupType: group.groupType,
        layer: group.layer,
      };
      newGroups[id1] = newGroup1;
    }

    if (splitResult.after && splitResult.after.lineIds.length >= 2) {
      const id2 = `lg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-2`;
      newGroup2 = {
        id: id2,
        lineIds: splitResult.after.lineIds,
        groupType: group.groupType,
        layer: group.layer,
      };
      newGroups[id2] = newGroup2;
    }

    editGroups(layer, newGroups);
    return { group1: newGroup1, group2: newGroup2 };
  },

  normalizeLineGroup: (groupId) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return;
    }
    const groups = state.puzzle[layer].lineGroups || {};
    const group = groups[groupId];

    if (group?.id !== groupId || group.layer !== layer) return;

    const lines = state.puzzle[layer].lines || {};
    const context: GeometryContext = { grid: state.grid, topology: state.topology, useTopology: state.useTopology };

    // Build LineWithPosition array and normalize using helpers
    const groupLines = buildLinesWithPosition(group.lineIds, lines, context, layer);
    if (groupLines.length !== group.lineIds.length) return;
    const { lineIds, arrowDirections } = normalizeLineGroupWithExisting(groupLines, groupId);
    editGroups(layer, { ...groups, [groupId]: { ...group, lineIds } }, arrowDirections);
  },

  groupSelectedLinesByConnectivity: (lineIds) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return [];
    }
    const lines = state.puzzle[layer].lines || {};
    const context: GeometryContext = { grid: state.grid, topology: state.topology, useTopology: state.useTopology };

    // Build LineWithPosition array using helper
    const selectedLines = buildLinesWithPosition(lineIds, lines, context, layer);
    if (!selectedLines.length || selectedLines.length !== lineIds.length || new Set(lineIds).size !== lineIds.length) return [];

    // Group and normalize using helper
    const { groups, allArrowDirections } = groupAndNormalizeByConnectivity(selectedLines);
    const createdGroupIds = groups.map(g => g.id);

    if (groups.length === 0 && allArrowDirections.size === 0) {
      return createdGroupIds;
    }

    // Create LineGroup records
    const lineGroupRecords = createLineGroupRecords(groups, layer);
    editGroups(layer, { ...state.puzzle[layer].lineGroups, ...lineGroupRecords }, allArrowDirections);
    return createdGroupIds;
  },

  groupSelectedLinesByCollinearity: (lineIds) => {
    const state = get();
    const layer = getEditableDataLayer(state.activeLayer, state.isPlayerMode);
    if (!layer) {
      return [];
    }
    const lines = state.puzzle[layer].lines || {};
    const context: GeometryContext = { grid: state.grid, topology: state.topology, useTopology: state.useTopology };

    // Build LineWithPosition array using helper
    const selectedLines = buildLinesWithPosition(lineIds, lines, context, layer);
    if (!selectedLines.length || selectedLines.length !== lineIds.length || new Set(lineIds).size !== lineIds.length) return [];

    // Group by collinearity and normalize using helper
    const { groups, allArrowDirections } = groupAndNormalizeByCollinearity(selectedLines);
    const createdGroupIds = groups.map(g => g.id);

    if (groups.length === 0 && allArrowDirections.size === 0) {
      return createdGroupIds;
    }

    // Create LineGroup records
    const lineGroupRecords = createLineGroupRecords(groups, layer);
    editGroups(layer, { ...state.puzzle[layer].lineGroups, ...lineGroupRecords }, allArrowDirections);
    return createdGroupIds;
  },

  // Room map operations (for Heyawake, etc.)
  setRoomMap: (roomMap) => {
    if (!canEditLayer('problem')) {
      return;
    }
    set((state) => ({
      puzzle: {
        ...state.puzzle,
        problem: {
          ...state.puzzle.problem,
          roomMap,
        },
      },
    }));
  },

  clearRoomMap: () => {
    if (!canEditLayer('problem')) {
      return;
    }
    set((state) => {
      const problem = { ...state.puzzle.problem };
      delete problem.roomMap;
      return {
        puzzle: {
          ...state.puzzle,
          problem,
        },
      };
    });
  },

  // Clear operations
  clearLayer: (layer) => {
    if (!canEditLayer(layer)) {
      return;
    }
    const previousState = get().puzzle[layer];
    if (layer === 'problem' && editingPairs()) {
      const actions = removePairMarks(Object.values(previousState.cages).flatMap(pair => pair.cells));
      actions.push({ type: 'CLEAR_LAYER', layer, previousState });
      const action = createBatchAction(actions, 'Clear pairs');
      set(current => applyActionToState(current, action));
      get().historyManager.addAction(action);
      return;
    }
    set((state) => ({
      puzzle: {
        ...state.puzzle,
        [layer]: createEmptyElements(),
      },
    }));
    get().historyManager.addAction({ type: 'CLEAR_LAYER', layer, previousState });
  },

    clearAll: () => {
      if (!canEditLayer('problem')) {
        return;
      }
      set({
        puzzle: createEmptyState(),
        trialStage: 0, trialStack: [],
      });
      get().historyManager.clear();
      resetIdCounters();
    },
  };
};

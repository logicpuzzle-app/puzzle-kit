import { gridExample, hasGridExample } from './gridExamples';
import { isFaceFormat } from '../constraints/helpers/faceMesh.js';
import { hexRoomTargets } from '../constraints/helpers/hexRoomBorders.js';
import { boundaryRunSlot, boundaryRunSymbol } from '../constraints/helpers/boundaryRuns';
import { boundarySlots } from './boundarySlots';
import { usesWhiteDigits } from '../constraints/helpers/whiteDigits.js';
import { letterSide, pairSymbols } from './valueReadings.js';
import { letterSpec } from '../constraints/helpers/cellLetters.js';
import { guideColor } from '../constraints/helpers/cellGuides.js';
import { perimeterReading, readOutsideSlot, sideAxis } from '../constraints/helpers/perimeter';
import { boardSizes, sizeIssue } from '../constraints/helpers/boardBounds.js';
import { vertexClueSlot, vertexSymbol } from '../utils/vertexClueSymbols';
import { ringValues } from './ringPlan';
import { countKeys } from '../constraints/helpers/boardCounts.js';
import { wallDigitMax, wallDigits } from '../constraints/helpers/wallColors';
import { answerInputs } from './answerPlan';
import { inputWorkspace } from './shared/actions';
import { openInputs } from './shared/board';
import { answerControls, answerTools } from './answerControls';
import { readAreaArrow } from './areaArrow';
import { boundaryAppearance } from './edgeClues';
import { vertexRows } from './vertexClues';
import type { InstalledProgram } from './runtime';
import { readCellHint } from '../constraints/helpers/cellHints';
import { roomDigit } from './valueDigits';
import { clueText, fixedAppearance, fixedClue, grayClueColor, splitClue } from './boardPlan';
import { lattice, borders } from '../constraints/helpers/lattice';
import { lineLayout } from './lineSlots';
import { drawingTools, type DrawingSet } from './manual';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import type { ConstraintSchema } from '../constraints/types';
import { rectangularBoard } from '../constraints/helpers/rectangularBoard';
import { testCaseRegistry } from '../constraints/testCases';
import { createPuzzleStore } from '../store/puzzleStore';
import { createModalStore } from '../store/modalStore';
import { loadPuzzleData } from '../components/toolbar/menu/importHandlers';
import { parsePuzzlinkUrl } from '../utils/penpaCompat';

// Local fixtures, including generated puzzle-engine problems (see docs/rule-kit.md).
// No external URL or answer is loaded from the rule database.
const examples = new Map([
  ['lightup', 'akari/5/5/i2h.k.h.1h..i1'],
  ['heyawake', 'heyawake/5/5/avs7ttvt00g1h01h00g11'],
  ['ayeheya', 'ayeheya/2/2/o8010'],
  ['akichi', 'akichi/5/5/n7qfvlnl120h8g1g04g00'],
  ['lits', 'lits/5/5/5mhga6hu'],
  ['norinori', 'norinori/5/5/c1i4rrr0'],
  ['nurimisaki', 'nurimisaki/5/5/5h.k.m.g3g2g.g'],
  ['cbanana', 'cbanana/5/5/g1h1n22i-10g1g1h'],
  ['simpleloop', 'simpleloop/5/5/0eee0'],
  ['nanro', 'nanro/5/5/clb8606b4j44h5g41r'],
  ['numlin', 'numlin/3/3/1g12g23g3'],
  ['simplegako', 'simplegako/2/2/3g33'],
  ['sudoku', 'sudoku/9/9/023456789406789123780123456234067891567801234891230567345678012678912305912345670'],
]);

// Small original fixtures. The same component checks are used for the
// default presets and independently named copies of an identical set.
const compact = new Map<string, { cells?: (number | string | null)[]; rows?: string[]; cols?: string[] }>([
  ['hitori', { cells: [1,1,1, 2,3,1, 2,2,2] }],
  ['hashikake', { cells: [4,null,3, null,null,null, 3,null,2] }],
  ['shikaku', { cells: [2,null,3, null,4,null, null,null,null] }],
  ['fillomino', { cells: [3,null,null, 4,null,4, 4,2,2] }],
  ['tapa', { cells: [1,null,2, null,null,null, null,3,null] }],
  ['nonogram', { rows: ['1','3','1'], cols: ['1','3','1'] }],
]);
function compactExample(store: ReturnType<typeof createPuzzleStore>['useStore'], schema: ConstraintSchema, provider: string) {
  const data = compact.get(provider)!;
  store.getState().newPuzzle({ rows: 3, cols: 3, gridType: 'square' });
  store.getState().setCurrentSchemaId(schema.pid);
  store.getState().setActiveLayer('problem');
  const state = store.getState();
  const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' });
  if (!board) throw Error('Unavailable example');
  data.cells?.forEach((value, i) => {
    if (value === null) return;
    const cell = board.cell(Math.floor(i / board.w), i % board.w);
    if (!cell) throw Error('Unavailable example cell');
    state.addNumber({ value: String(value), cellId: cell.id, layer: 'problem', color: '#000000', size: 'large', position: 'center' });
  });
  for (const [axis, clues] of [['row', data.rows], ['col', data.cols]] as const) {
    clues?.forEach((value, i) => {
      if (!state.setOutsideClue(axis, i, value)) throw Error('Unavailable outside clue');
    });
  }
}

function exampleData(pid: string) {
  const url = testCaseRegistry.getTestData(pid)?.url;
  // Dimension-only URLs and failchecks containing answers are not problems.
  return url && /^\d+\/\d+\/.+/.test(url) ? `${pid}/${url}` : examples.get(pid);
}

export function hasRuleExample(pid: string) {
  const provider = constraintCatalog.getProvider(pid);
  return !!provider && (provider === 'kakuro' || hasGridExample(provider) || compact.has(provider) || !!exampleData(provider));
}

function kakuroExample(store: ReturnType<typeof createPuzzleStore>['useStore']) {
  store.getState().newPuzzle({ rows: 3, cols: 3, gridType: 'square' });
  store.getState().setActiveLayer('problem');
  const { grid, topology, useTopology, setKakuroClue } = store.getState();
  const board = rectangularBoard({ grid, topology, referenceMode: useTopology ? 'topology' : 'grid' });
  const clues = [
    [0, 0, null, null], [0, 1, null, 4], [0, 2, null, 6],
    [1, 0, 3, null], [2, 0, 7, null],
  ] as const;
  for (const [r, c, horizontal, vertical] of clues) {
    const cell = board?.at(r, c);
    if (!cell) throw new Error('Unavailable example cell');
    setKakuroClue(cell.id, { horizontal, vertical });
  }
}

export function createRuleSession(schema: ConstraintSchema, example = false, program?: InstalledProgram) {
  const { useStore: store } = createPuzzleStore();
  const initial = store.getState();
  const provider = constraintCatalog.getProvider(schema.pid);
  if (example && provider && hasGridExample(provider)) {
    gridExample(store, schema.pid, provider);
  } else if (example && provider && compact.has(provider)) {
    compactExample(store, schema, provider);
  } else if (example && provider === 'kakuro') {
    kakuroExample(store);
  } else if (example) {
    const data = provider && exampleData(provider);
    const sample = data && parsePuzzlinkUrl(`https://puzz.link/p?${data}`);
    const type = provider === 'lightup' ? 'akari' : provider;
    if (!sample || sample.puzzleType !== type) throw new Error('Unavailable example');
    // The puzz.link compatibility reader produces grid references. Keep
    // that declared mode for every clue; the URL has no serialized topology.
    loadPuzzleData(store, {
      ...sample,
      topologySettings: {
        useTopology: false,
        topologyPreset: initial.topologyPreset,
        topologyIntensity: initial.topologyIntensity,
      },
    });
  } else if (schema.gridStyle === 'sudoku') {
    initial.setGrid({ rows: 9, cols: 9 });
  }
  const next = store.getState();
  next.setCurrentSchemaId(schema.pid);
  next.setActiveLayer('problem');
  next.historyManager.clear();
  return { store, modals: createModalStore(), schema, example, program };
}

export type RuleSession = ReturnType<typeof createRuleSession>;

/** A separate store per definition, with no automatic solver or checker. */
export function createDrawingSession(manual: DrawingSet) {
  const { useStore: store } = createPuzzleStore();
  const state = store.getState();
  state.newPuzzle({ rows: 8, cols: 8, gridType: manual.grid });
  const next = store.getState();
  next.setCurrentSchemaId(null);
  for (const layer of ['problem', 'answer'] as const) {
    const [tool, category] = drawingTools[manual.inputs[layer]];
    next.setSavedNormalToolSettings(layer, tool, category);
  }
  next.setActiveLayer('problem');
  next.historyManager.clear();
  return { store, modals: createModalStore(), schema: null, manual, example: false };
}

export type DrawingSession = ReturnType<typeof createDrawingSession>;

/** An installed set may have all required Kit inputs without having a
 * preset. Keep this board local to its workspace; do not create a global pid. */
export function createProgramSession(program: InstalledProgram, name: string, example = false) {
  const plan = program.board;
  const sample = example ? plan?.sample : undefined;
  if (!plan || (example && !sample)) throw Error('Unavailable rule board');
  const { useStore: store } = createPuzzleStore();
  const sizes = boardSizes(plan.bounds);
  const initialSize = sizes?.find(size => size.rows === 8 && size.cols === 8) ?? sizes?.[0];
  const rows = sample?.h ?? initialSize?.rows ?? 8, cols = sample?.w ?? initialSize?.cols ?? 8;
  if (sizeIssue(plan.bounds, rows, cols)) throw Error('Invalid sample size');
  store.setState({ workspaceBounds: plan.bounds, workspacePartition: plan.partition, workspaceGrids: !!plan.grids || plan.ring === 'inner-board-runs',
    workspaceSheets: plan.sheets, workspaceList: plan.list, workspaceCount: plan.count, workspaceClusterSize: plan.clusterSize });
  if (plan.outside) store.setState({ workspaceOutside: perimeterReading(plan) ?? 'outside-number-zero' });
  store.getState().newPuzzle({ rows, cols, gridType: plan.bounds.gridType });
  const state = store.getState();
  state.setCurrentSchemaId(null);
  if (plan.guide) store.setState({ workspaceGuide: plan.guide });
  if (plan.outlines) store.setState({ workspaceOutlines: true });
  const controls = answerControls(plan);
  if (plan.shared) {
    const problem = openInputs(state, plan.shared, program.inputs, sample);
    const workspaceInputs = inputWorkspace(store, plan.shared, program.inputs!);
    store.setState({ puzzle: { ...state.puzzle, problem }, workspaceInputs, workspaceInlineNumbers: true });
    state.setSavedNormalToolSettings('problem', 'select', 'select');
    state.setSavedNormalToolSettings('answer', 'select', 'select');
    state.setActiveLayer('problem');
    state.historyManager.clear();
    return { store, modals: createModalStore(), schema: null, plan, program, controls, text: program.doc, name, example };
  }
  const symbols = controls.choices.flatMap(({ settings }) => settings.overrideSymbolType ? [settings.overrideSymbolType] : []);
  if (plan.edgeCrosses && plan.answer === 'path') {
    const workspacePathSymbols = plan.symbolReading ? undefined : plan.fixed.flatMap(clue => {
      const { symbolType } = fixedAppearance(clue);
      return symbolType ? [symbolType] : [];
    });
    store.setState({ workspaceEdgeChoice: plan.path === 'line' ? 'cell' : 'edge', workspacePathSymbols });
  } else if (symbols.length) store.setState({ workspaceCellAnswers: symbols });
  if (plan.answer === 'tiles') store.setState({ workspaceGeometry: plan.tile });
  else if (plan.joinMarks) store.setState({ workspaceGeometry: 'marked-pairs' });
  if (plan.hexRooms) store.setState({ workspaceHexRooms: true });
  const interior = (plan.region || plan.typedEdges) && !plan.hexRooms;
  if (interior || controls.edges) {
    store.setState({ workspaceBorders: { problem: interior ? 'interior' : undefined, answer: controls.edges } });
  }
  if (plan.valueReading) {
    const { cells } = answerInputs(plan);
    if (cells === 'surfaces') store.setState({ workspaceWallColors: true });
    if (cells === 'numbers') {
      const letters = letterSide(plan.valueReading);
      const pairs = pairSymbols(plan.valueReading);
      const answer = pairs && letters ? { letters, pairSymbols: pairs, marks: ['0', '?', ...pairs], min: 1 } :
        letters ? letterSpec(letters, plan.count === 'lineLetters') : plan.count === 'lineDigits' || usesWhiteDigits(plan.count)
        ? { min: wallDigits.min, marks: wallDigits.marks, limit: plan.count } : { ...wallDigits, max: wallDigitMax(plan.ring) };
      store.setState({ workspaceNumbers: { answer } });
    }
  }
  if (plan.answer === 'number' && !plan.numeric) {
    store.setState({ workspaceInlineNumbers: true, workspaceNumbers: { answer: plan.digits } });
  }
  if (plan.symbolReading) store.setState({ workspaceSymbolReading: plan.symbolReading });
  if (plan.background) store.setState({ workspaceBackground: plan.background });
  if (plan.numberClues || plan.fixed.length || (plan.relation && plan.symbolReading)) store.setState({ workspaceFixedClues: plan.numberClues ? 'all' : 'marks' });
  if (plan.pointCells) store.setState({ workspacePointCells: plan.pointCells });
  if (plan.circleShade) store.setState({ workspaceCircleShade: plan.circleShade });
  if (plan.ring) {
    if (plan.lineReading === 'straight-segments') store.setState({ workspaceLineStarts: true });
    store.setState({ workspaceRing: plan.ring, workspaceCluePair: plan.cluePair, workspaceWrap: plan.ringGrid === 'torus', workspaceInlineNumbers: true });
    if (plan.sheets && !plan.background) state.setSavedNormalToolSettings('problem', 'select', 'select');
    else if (plan.grids?.sheets === 'distribute-hints' || plan.ring === 'listed-runs' || plan.ring === 'assigned-runs') state.setSavedNormalToolSettings('problem', 'surface-fill', 'surface');
    else if (plan.ring === 'one-more-hint' || plan.ring === 'node-only' || plan.ring === 'boundary-runs') state.setSavedNormalToolSettings('problem', 'symbol-circle', 'symbol');
    else state.setSavedNormalToolSettings('problem', 'number-normal', 'number');
  } else if (plan.areaArrow) {
    store.setState({ workspaceAreaArrows: true, workspaceInlineNumbers: true });
    state.setSavedNormalToolSettings('problem', 'number-directional', 'number');
  } else if (plan.numeric) {
    const answer = plan.answer === 'number' ? plan.digits : undefined;
    store.setState({ workspaceInlineNumbers: true, workspaceNumbers: { problem: plan.numeric, answer } });
    state.setSavedNormalToolSettings('problem', 'number-normal', 'number');
  } else if (plan.region) {
    state.setSavedNormalToolSettings('problem', 'edge-normal', 'edge');
  } else if (plan.vertices.length || (plan.relation && plan.symbolReading) || plan.fixed.length && fixedAppearance(plan.fixed[0]).symbolType) state.setSavedNormalToolSettings('problem', 'symbol-circle', 'symbol');
  else if (plan.fixed.length) state.setSavedNormalToolSettings('problem', 'surface-fill', 'surface');
  else state.setSavedNormalToolSettings('problem', 'select', 'select');
  const [initial, category] = answerTools[controls.choices[0].kind];
  state.setSavedNormalToolSettings('answer', initial, category);
  state.setActiveLayer('problem');
  if (sample) {
    if (sample.shape && !state.setRuleShape(sample.shape)) throw Error('Invalid bend setting');
    if (plan.sheets && (!sample.sheets || !state.setRuleSheets(sample.sheets))) throw Error('Invalid clue diagrams');
    if (plan.list && (!sample.list || !state.setRuleList(sample.list))) throw Error('Invalid clue list');
    for (const field of countKeys(plan.count)) {
      const n = sample[field];
      if (n === undefined || !state.setRuleCount(field, n)) throw Error('Invalid quota');
    }
    const referenceMode = state.useTopology ? 'topology' : 'grid';
    const board = lattice({ ...state, referenceMode });
    if (!board || board.h !== sample.h || board.rows.some(row => row.length !== sample.w)) throw Error('Incomplete sample board');
    if (plan.guide && sample.guides) {
      const keys = board.rows.flat();
      for (const path of sample.guides) {
        const points = path.map(slot => keys[slot]);
        if (points.some(key => key === undefined) || !state.addSpecial({
          type: plan.guide, points, layer: 'problem', color: guideColor,
        })) throw Error('Unresolved sample path');
      }
    }
    if (sample.outlines) {
      const cells = board.rows.flat();
      for (const region of sample.outlines) {
        const keys = region.map(slot => cells[slot]);
        if (keys.some(key => key === undefined) || !state.addCage({
          cells: keys, layer: 'problem', style: 'solid', color: '#000000',
        })) throw Error('Unresolved sample outline');
      }
    }
    const boundaries = sample.edgeClues ?? sample.borders;
    if (boundaries && plan.hexRooms) {
      const sides = hexRoomTargets(board, state.puzzle.problem.lines);
      if (!sides || sides.length !== boundaries.length) throw Error('Invalid hexagonal room geometry');
      for (const [slot, side] of sides.entries()) {
        if (boundaries[slot] && !state.addLine(side.placement)) throw Error('Unresolved room boundary');
      }
    } else if (boundaries) {
      const walls = borders({ ...state, referenceMode }, board, state.puzzle.problem);
      if (!walls) throw Error('Invalid room geometry');
      const slots = lineLayout({ ...state, referenceMode }, board.rows, walls).slots('border');
      if (slots.length !== boundaries.length) throw Error('Invalid room geometry');
      // The file describes divisions between cells. Resolve the actual shared
      // edge including both vertex references before drawing any boundaries.
      const segments = boundaries.flatMap((marked, i) => {
        if (!marked) return [];
        return [{ placement: slots[i].placement, clue: typeof marked === 'string' ? marked : undefined }];
      });
      for (const { placement, clue } of segments) {
        state.addLine({ ...placement, layer: 'problem', ...boundaryAppearance(clue) });
      }
    }
    if (sample.boundaryRuns) {
      const walls = borders({ ...state, referenceMode }, board, state.puzzle.problem);
      if (!walls) throw Error('Invalid boundary geometry');
      const keys = boundarySlots(state.grid, board.rows, walls, state);
      for (const pointType of ['edge', 'vertex'] as const) {
        sample.boundaryRuns[pointType].forEach((label, slot) => {
          if (label === null) return;
          const cellId = keys[pointType][slot];
          if (cellId === undefined || !state.addSymbol({ layer: 'problem', pointType, cellId,
            objectKey: boundaryRunSlot, symbolType: boundaryRunSymbol(label), rotation: 0, size: 'large', color: '#000000' }))
            throw Error('Unresolved sample boundary hint');
        });
      }
    }
    if (sample.vertexClues) {
      const keys = vertexRows(state.grid, state).flat();
      sample.vertexClues.forEach((clue, slot) => {
        if (clue === null) return;
        const cellId = keys[slot];
        if (cellId === undefined || !state.addSymbol({ layer: 'problem', cellId, pointType: 'vertex',
          objectKey: vertexClueSlot, symbolType: vertexSymbol(clue), rotation: 0, size: 'large', color: '#000000' }))
          throw Error('Unresolved sample vertex');
      });
    }
    sample.outside?.forEach((value, slot) => {
      if (value === null) return;
      const at = readOutsideSlot(sample.h, sample.w, slot);
      if (!at || !state.setOutsideClue(sideAxis(at.side), at.index, plan.runCount === 'question-count' && value === 'question' ? '?' : String(value), at.side))
        throw Error('Invalid sample perimeter clue');
    });
    sample.cells.forEach((clue, slot) => {
      if (clue === null || ((isFaceFormat(plan.ring) || plan.ring === 'inner-board-runs') && clue === 'unused')) return;
      const cell = board.cell(Math.floor(slot / sample.w), slot % sample.w);
      if (!cell) throw Error('Unresolved sample cell');
      const symbol = readCellHint(clue, plan.symbolReading);
      if (symbol) {
        const { symbolType, rotation, directions } = symbol;
        if (!state.addSymbol({ symbolType, rotation, objectKey: symbolType, cellId: cell.id,
          ...(directions && { directions: [...directions] }),
          pointType: 'cell', layer: 'problem', size: 'large', color: '#000000' })) throw Error('Invalid clue symbol');
        return;
      }
      if (plan.ring && !(clue === 'unused' && plan.fixed.includes(clue))) {
        const values = ringValues(clue, plan.ring);
        if (!values || !state.setRingClue(cell.id, values.join(','))) throw Error('Invalid sample ring');
        return;
      }
      if (plan.areaArrow) {
        const arrow = readAreaArrow(clue);
        if (!arrow || !state.addNumber({ ...arrow, cellId: cell.id, layer: 'problem', position: 'center',
          size: 'large', color: '#000000' })) throw Error('Invalid sample arrow');
        return;
      }
      const combined = splitClue(plan.numeric, sample.h * sample.w, clue);
      const mark = combined?.mark ?? clue;
      if (fixedClue(mark) || mark === 'wall' && plan.fixed.includes('wall')) {
        const { color, symbolType } = fixedAppearance(mark);
        const placed = symbolType
          ? state.addSymbol({ symbolType, objectKey: symbolType, cellId: cell.id, pointType: 'cell', rotation: 0,
            size: 'large', layer: 'problem', color })
          : state.addSurface({ cellId: cell.id, layer: 'problem', color, displayMode: 'fill' });
        if (!placed) throw Error('Unresolved sample mark');
        if (!combined) return;
      }
      const value = combined?.digit ?? roomDigit(plan.numeric, clue) ?? clueText(clue);
      if (!value) throw Error('Unresolved sample clue');
      if (!state.addNumber({ cellId: cell.id, value, layer: 'problem', position: 'center', color: '#000000', size: 'large' }))
        throw Error('Invalid sample number');
    });
    for (const { cell: slot, value } of sample.bounds ?? []) {
      const cell = board.cell(Math.floor(slot / sample.w), slot % sample.w);
      if (!plan.numeric?.sight || !cell || !state.addNumber({ cellId: cell.id, value: String(value),
        position: 'corner', cornerIndex: 1, layer: 'problem', size: 'small', color: '#000000' }))
        throw Error('Invalid sight clue');
    }
    // A colored clue can only be placed after its number exists.
    if (sample.background) {
      const keys = board.rows.flat();
      sample.background.forEach((marked, slot) => {
        if (!marked || (plan.background === 'reserved' && sample.cells[slot] !== null)) return;
        if (keys[slot] === undefined || !state.addSurface({
          cellId: keys[slot], layer: 'problem', color: grayClueColor, displayMode: 'fill',
        })) throw Error('Unresolved sample background');
      });
    }
  }
  state.historyManager.clear();
  return { store, modals: createModalStore(), schema: null, plan, program, controls, text: program.branch?.text ?? program.doc, name, example };
}

export type ProgramSession = ReturnType<typeof createProgramSession>;
export type BoardSession = DrawingSession | RuleSession | ProgramSession;

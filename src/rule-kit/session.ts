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

function exampleData(pid: string) {
  const url = testCaseRegistry.getTestData(pid)?.url;
  // Dimension-only URLs and failchecks containing answers are not problems.
  return url && /^\d+\/\d+\/.+/.test(url) ? `${pid}/${url}` : examples.get(pid);
}

export function hasRuleExample(pid: string) {
  const provider = constraintCatalog.getProvider(pid);
  return !!provider && (provider === 'kakuro' || !!exampleData(provider));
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

export function createRuleSession(schema: ConstraintSchema, example = false) {
  const { useStore: store } = createPuzzleStore();
  const initial = store.getState();
  const provider = constraintCatalog.getProvider(schema.pid);
  if (example && provider === 'kakuro') {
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
  return { store, modals: createModalStore(), schema, example };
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

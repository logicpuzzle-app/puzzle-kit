import type { ConstraintSchema } from '../constraints/types';
import { testCaseRegistry } from '../constraints/testCases';
import { createPuzzleStore } from '../store/puzzleStore';
import { createModalStore } from '../store/modalStore';
import { loadPuzzleData } from '../components/toolbar/menu/importHandlers';
import { parsePuzzlinkUrl } from '../utils/penpaCompat';

// Only local problem data. Some test entries contain dimensions alone, or
// complete answers in failchecks. Neither is a playable example.
export function ruleExample(pid: string) {
  const url = testCaseRegistry.getTestData(pid)?.url;
  if (!url || !/^\d+\/\d+\/.+/.test(url)) return null;
  return parsePuzzlinkUrl(`https://puzz.link/p?${pid}/${url}`);
}

export function createRuleSession(schema: ConstraintSchema, example = false) {
  const { useStore: store } = createPuzzleStore();
  const initial = store.getState();
  if (example) {
    const sample = ruleExample(schema.pid);
    if (!sample || sample.puzzleType !== schema.pid) throw new Error('Unavailable example');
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

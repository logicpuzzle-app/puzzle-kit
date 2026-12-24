import { expect, it } from 'vitest';
import { drawingTools, manualSet, parseRuleCatalog } from '../lib/rule-kit';
import { createDrawingSession } from '../rule-kit/session';
import { drawingKinds } from '../rule-kit/catalog';

function fixture(writes: string, targets: string[] = [], grid?: string) {
  const record = {
    id: 'rule-9998', name: 'Sample', source: 'puzsq-rules', schemaVersion: '0.7.0', ja: '１行。\n２行。', en: null,
    corpusHash: 'a'.repeat(64), fetchedAt: '2026-01-01T00:00:00Z', drawing: { writes, targets, grid },
  };
  return { id: null, recordId: record.id, source: 'database', record, ja: record.ja.split('\n'), en: [],
    editor: null, player: null, solver: null };
}

it.each(drawingKinds)('opens manual %s with editable tool defaults, separate layers and no automatic check', writes => {
  const [doc] = parseRuleCatalog(fixture(writes));
  const set = manualSet(doc, 'en');
  expect(set.language).toBe('ja');
  expect(set.solver).toBeNull();
  expect(set.constraints.map(c => c.ref)).toEqual(['/record/ja/0', '/record/ja/1']);
  const { store } = createDrawingSession(set);
  expect(store.getState().currentSchemaId).toBeNull();
  expect(store.getState().toolSettings.currentTool).toBe(drawingTools[set.inputs.problem][0]);
  store.getState().setPlayerMode(true);
  expect(store.getState().activeLayer).toBe('answer');
  expect(store.getState().toolSettings.currentTool).toBe(drawingTools[set.inputs.answer][0]);
  expect(store.getState().checkAnswer()).toBeNull();
});

it('validates the hint vocabulary and preserves the registered board shape', () => {
  const [doc] = parseRuleCatalog(fixture('lines', ['vertex'], 'hex'));
  const set = manualSet(doc);
  expect(set.inputs.answer).toBe('edge');
  expect(createDrawingSession(set).store.getState().grid.gridType).toBe('hex');
  expect(() => parseRuleCatalog(fixture('solver'))).toThrow(/drawing/);
  expect(() => parseRuleCatalog(fixture('lines', ['missing']))).toThrow(/drawing/);
  expect(() => parseRuleCatalog(fixture('lines', ['cell'], '../other'))).toThrow(/drawing/);
});

import { expect, it } from 'vitest';
import { groupBranches } from '../../e2e/fixtures/number-shading';
import { catalogSummary } from '../../scripts/catalog-summary';
import { puzzleKitHost } from '../rule-kit/host';
import { readRuleRuntime } from '../rule-kit/runtime';
import { attachRuntime, importRows, localPresets, numberedExamples, type RuleSnapshot } from '../rules/database';

const pack = groupBranches();
const runtime = readRuleRuntime(pack, puzzleKitHost);
const [source] = pack.records;
const record = {
  id: source.recordId, source: 'puzsq-rules', name: 'Private source', schemaVersion: '0.7.0',
  corpusHash: 'a'.repeat(64), fetchedAt: '2026-01-01T00:00:00Z', ja: 'Private text', en: null,
};
const snapshot = (rows: RuleSnapshot['rows']) => attachRuntime({ source: 'engine', rows }, runtime);

it('counts only reachable branch links after the accepted source replaces a default tree', () => {
  const plain = catalogSummary(snapshot([]));
  expect(plain.menu).toEqual({ total: 1, kit: 1, embedded: 0, manual: 0 });
  expect(plain.filters.withVariants).toBe(1);
  expect(plain.branches).toEqual({
    installedExamples: 2, reachableExamples: 2, reachableLinks: 2, byCondition: { 'cell-to-block': 1, 'cell-or-block': 1 },
  });
  const ruleVariants = pack.variantTrees[0].nodes.slice(0, 1);
  const accepted = importRows({ ...source, record: { ...record, ruleVariants } });
  const updated = catalogSummary(snapshot(accepted));
  expect(updated.branches).toEqual({ installedExamples: 2, reachableExamples: 1, reachableLinks: 1, byCondition: { 'cell-to-block': 1 } });
  const imported = catalogSummary({ ...snapshot(accepted), source: 'file' });
  expect(imported.branches).toEqual({ installedExamples: 2, reachableExamples: 0, reachableLinks: 0, byCondition: {} });
  expect(JSON.stringify(updated)).not.toContain('Private');
  expect(JSON.stringify(updated)).not.toContain(record.id);
});

it('separates a preview, a digest-checked series, manual drawings and offline presets', () => {
  const manual = importRows({
    recordId: 'rule-9999', id: null, source: 'database', solver: null, editor: null, player: null,
    ja: ['Private text'], en: [], record: { ...record, id: 'rule-9999' },
  });
  const combined = snapshot(manual);
  const summary = catalogSummary(combined);
  expect(summary.menu).toEqual({ total: 2, kit: 1, embedded: 0, manual: 1 });
  expect(summary.manualDrawing).toEqual({ unspecified: 1 });
  expect(summary.manualReferences.unmatched).toBe(1);
  expect(summary.numbered.engine.examples).toBe(0);
  expect(catalogSummary(localPresets()).kit).toEqual({ preset: 109 });
  const row = combined.rows.find(r => r.program)!;
  const series = { ...row, program: { ...row.program!, exampleDigest: '0'.repeat(64), examples: { base: 7, variants: 2 } } };
  expect(numberedExamples(series, true)).toBe(7);
  expect(numberedExamples(series, false)).toBe(0);
  expect(numberedExamples({ ...series, board: undefined }, true)).toBe(0);
});

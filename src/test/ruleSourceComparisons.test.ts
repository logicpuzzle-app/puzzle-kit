import { expect, it } from 'vitest';
import pack from '../../e2e/fixtures/shading-set.json';
import { puzzleKitHost } from '../rule-kit/host';
import { readRuleRuntime } from '../rule-kit/runtime';
import { attachRuntime, importRows } from '../rules/database';
import { compareSources, comparisonKind } from '../rules/sourceComparisons';

const runtime = readRuleRuntime(pack, puzzleKitHost);
const corpusHash = 'a'.repeat(64);
const record = (id: string, ja: string | null, en: string | null) => ({
  id, source: 'puzsq-rules', name: id, schemaVersion: '0.7.0', corpusHash, fetchedAt: '2026-01-01T00:00:00Z', ja, en,
});
const manual = {
  recordId: 'rule-9870', id: null, source: 'database', solver: null, editor: null, player: null,
  ja: ['Generated text'], en: ['Do not match this line.'],
  record: record('rule-9870', 'Same text\r\n黒マス。', 'Line one.\nSame text\nSame text\nSame text '),
};

function source(recordId: string, refs: string[]) {
  const sample = pack.records[0];
  return {
    ...sample, id: recordId + '-source', recordId, solver: { ...sample.solver, genre: recordId + '-source' },
    record: { ...record(recordId, '黒マス。', 'Line one.\nSame text\nDo not match this line.'),
      refs: { ja: [['/actions/0']], en: [[], refs, ['/tools/0']] } },
  };
}

it('compares accepted lines within their own language, preserving local line numbers and every source', () => {
  const a = source('rule-9871', ['/rules/0', '/tools/0']);
  const b = source('rule-9872', ['/tools/0', '/rules/0']);
  b.solver.constraints = [...b.solver.constraints].reverse();
  const rows = importRows([manual, a, b]);
  expect(compareSources(rows).size).toBe(0);
  const { rows: installed } = attachRuntime({ source: 'file', rows }, runtime);
  const comparisons = compareSources(installed);
  const lines = comparisons.get(installed[0])!;
  expect(comparisons.size).toBe(1);
  expect(comparisonKind(lines)).toBe('shared');
  expect(lines.map(({ language, line, text }) => [language, line, text])).toEqual([
    ['ja', 2, '黒マス。'], ['en', 2, 'Same text'], ['en', 3, 'Same text'],
  ]);
  expect(lines[1].groups[0].sources.map(({ key, line }) => [key, line])).toEqual([
    ['rule-9871', 2], ['rule-9872', 2],
  ]);
  expect(lines[1].groups[0].members.map(e => e.value)).toEqual([{ type: 'whiteClues' }, 'neighbor-count']);
  expect(installed[0]).toEqual(rows[0]);
  expect(installed[0].doc?.record?.refs).toEqual({});
  expect(installed[0].changes.map(c => c.kind)).toEqual(['manual']);
  expect(installed[0].program).toBeUndefined();
  expect(installed[0].binding).toBeNull();
});

it('keeps distinct member sets for identical text and ignores stale sources and missing links', () => {
  const a = source('rule-9871', ['/rules/0']);
  const b = source('rule-9872', ['/rules/1']);
  const rows = attachRuntime({ source: 'file', rows: importRows([manual, a, b]) }, runtime).rows;
  const [unlinked, first, second] = rows;
  const lines = compareSources(rows).get(unlinked)!;
  expect(comparisonKind(lines)).toBe('different');
  expect(lines[1].groups.map(g => g.members[0].value)).toEqual([
    { type: 'whiteClues' }, { type: 'neighborCount', neighbors: 'eight' },
  ]);
  const changed = importRows({ ...manual, record: { ...manual.record, corpusHash: 'b'.repeat(64) } })[0];
  expect(compareSources([changed, first]).size).toBe(0);
  const other = importRows({ ...manual, record: record(manual.recordId, 'Same text', 'Line one.') })[0];
  expect(comparisonKind(compareSources([other, second]).get(other))).toBe('unmatched');
  expect(compareSources([unlinked]).size).toBe(0);
});

import { expect, it } from 'vitest';
import { linkedSeries } from '../../e2e/fixtures/engine-examples';
import { catalogSummary } from '../../scripts/catalog-summary';
import { puzzleKitHost } from '../rule-kit/host';
import { readRuleRuntime } from '../rule-kit/runtime';
import { attachRuntime } from '../rules/database';
import { variantBoard, variantRecords } from '../rules/variantStore';

const { pack } = linkedSeries();
const [series, parent] = pack.records;
const snapshot = (input: unknown = pack) =>
  attachRuntime({ rows: [], source: 'engine' }, readRuleRuntime(input, puzzleKitHost));

it('reuses the complete, checked base series without adding variant examples', () => {
  const db = snapshot();
  const { records, rows } = variantRecords(db, []);
  const target = rows.find(row => row.key === series.id)!;
  const tree = records.get(parent.id)!;
  const [node] = tree.nodes;
  for (const number of [1, 2])
    expect(variantBoard(target, node, number, { tree, records })).toBe(target.program);
  for (const number of [0, 1.5, 3])
    expect(variantBoard(target, node, number, { tree, records })).toBeUndefined();
  expect(variantBoard(target, node, 1)).toBeUndefined();
  expect(variantBoard(target, { ...node }, 1, { tree, records })).toBeUndefined();
  expect(variantBoard(target, node, 1, { tree: { ...tree }, records })).toBeUndefined();
  for (const overlay of [{ origin: 'source' as const }, { origin: 'draft' as const }, { unreadable: true as const }]) {
    const changed = { ...tree, ...overlay };
    expect(variantBoard(target, node, 1, { tree: changed, records: new Map(records).set(tree.root, changed) }))
      .toBeUndefined();
  }
  const summary = catalogSummary(db);
  expect(summary.linkedSeries).toEqual({ series: 1, examples: 2, reachableLinks: 2 });
  expect(summary.branches.reachableLinks).toBe(0);
  expect(summary.numbered.engine).toEqual({ rows: 1, examples: 2 });
  expect(catalogSummary({ ...db, source: 'file' }).linkedSeries.reachableLinks).toBe(0);
});

it('does not reinterpret an incomplete or mixed list of numbers as the base series', () => {
  const [tree] = pack.variantTrees;
  const [node] = tree.nodes;
  for (const examples of [[1], [1, 3], [1, 2, 3]]) {
    const db = snapshot({ ...pack, variantTrees: [{ ...tree, nodes: [{ ...node, examples }] }] });
    expect(catalogSummary(db).linkedSeries.reachableLinks).toBe(0);
  }
  const db = snapshot({ ...pack, records: [{ ...series, exampleDigest: undefined }, parent] });
  expect(catalogSummary(db).linkedSeries.reachableLinks).toBe(0);
});

it('counts two complete lists as one series even if the second list is reversed', () => {
  const [tree] = pack.variantTrees;
  const [node] = tree.nodes;
  const other = { ...node, id: 'rv-other', examples: [2, 1] };
  const aliases = snapshot({ ...pack, variantTrees: [{ ...tree, nodes: [node, other] }] });
  expect(catalogSummary(aliases).linkedSeries).toEqual({ series: 1, examples: 2, reachableLinks: 4 });
});

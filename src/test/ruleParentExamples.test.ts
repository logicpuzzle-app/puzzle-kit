import { expect, it } from 'vitest';
import { nestedRooms } from '../../e2e/fixtures/nested-rooms';
import { catalogSummary } from '../../scripts/catalog-summary';
import { puzzleKitHost } from '../rule-kit/host';
import { readRuleRuntime } from '../rule-kit/runtime';
import { attachRuntime } from '../rules/database';
import { variantBoard, variantRecords } from '../rules/variantStore';

const pack = nestedRooms();
const [direct, nested] = pack.variantTrees;
const open = (input: unknown = pack) =>
  attachRuntime({ source: 'engine', rows: [] }, readRuleRuntime(input, puzzleKitHost));

it('shares each installed room example across two routes without counting it twice', () => {
  const snapshot = open();
  const { rows, records } = variantRecords(snapshot, []);
  const tree = records.get(nested.root)!;
  const target = rows.find(r => r.key === direct.root)!;
  const [parent, child] = tree.nodes;
  const original = variantBoard(target, direct.nodes[0], 2);
  expect(original?.branch?.condition).toBe('plus');
  expect(variantBoard(target, child, 2)).toBeUndefined();
  const linked = variantBoard(target, child, 2, { tree, records });
  expect(linked?.branch).toBe(original!.branch);
  expect(variantBoard(target, child, 3, { tree, records })).toBeUndefined();
  expect(variantBoard(target, parent, 2, { tree, records })).toBeUndefined();
  expect(variantBoard(target, { ...child }, 2, { tree, records })).toBeUndefined();
  expect(variantBoard(target, child, 2, { tree: { ...tree }, records })).toBeUndefined();
  for (const root of [direct.root, nested.root]) {
    const alternative = new Map(records);
    alternative.set(root, { ...records.get(root)!, origin: 'source' });
    expect(variantBoard(target, child, 2, { tree: alternative.get(nested.root)!, records: alternative })).toBeUndefined();
    alternative.set(root, { ...records.get(root)!, unreadable: true });
    expect(variantBoard(target, child, 2, { tree: alternative.get(nested.root)!, records: alternative })).toBeUndefined();
  }
  expect(catalogSummary(snapshot).branches).toMatchObject({
    installedExamples: 2, reachableExamples: 2, reachableLinks: 4, byCondition: { plus: 2, double: 2 },
  });
  expect(catalogSummary({ ...snapshot, source: 'file' }).branches.reachableLinks).toBe(0);
});

it('keeps the original route when a parent or a copied branch no longer matches', () => {
  const [parent, one, two] = nested.nodes;
  for (const nodes of [
    [{ ...parent, target: nested.root }, one, two],
    [{ ...parent, examples: [2] }, one, two],
    [parent, { ...one, name: 'Different' }, { ...two, ja: 'Different' }],
    [parent, { ...one, examples: [3] }, { ...two, examples: [2] }],
  ]) {
    const snapshot = open({ ...pack, variantTrees: [direct, { ...nested, nodes }] });
    expect(catalogSummary(snapshot).branches.reachableLinks).toBe(2);
  }
});

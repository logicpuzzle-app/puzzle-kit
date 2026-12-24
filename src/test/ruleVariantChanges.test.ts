import { expect, it } from 'vitest';
import { variantFile, type Constraint, type RuleVariant } from '../lib/rule-kit';
import { variantRecords, type VariantRecord } from '../rules/variantStore';
import { variantChanges } from '../rules/variantChanges';
import type { RuleSnapshot } from '../rules/database';

const root = 'rule-0008';
const group: RuleVariant = { id: 'rv-folder', name: 'A', group: true };
const first: RuleVariant = { id: 'rv-first', name: 'Same', parentId: group.id, ja: '説明', en: 'Clue' };
const second: RuleVariant = { ...first, id: 'rv-second' };
const original = [group, first, second];
const record: VariantRecord = { root, origin: 'catalog', nodes: original, base: [] };

it('matches by exact branch ID in the same root and shows both sides of a move', () => {
  const changed = { ...first, name: 'New', parentId: undefined, en: 'Revised' };
  const added = { ...second, id: 'rv-third' };
  const preview = { root, nodes: [group, added, changed] };
  expect(variantChanges(record, preview)).toMatchObject([
    { id: added.id, before: undefined, after: added },
    { id: first.id, before: { parentName: 'A' }, after: { parentName: undefined }, fields: ['name', 'parentId', 'en'] },
    { id: second.id, before: second, after: undefined },
  ]);
  expect(() => variantChanges(record, { ...preview, root: 'rule-0009' })).toThrow('root');
});

it('does not report sibling shifts on insertion, reparenting, parent rename or changes to unrelated branches', () => {
  const newGroup = { ...group, name: 'New title' };
  const newEntry = { ...second, id: 'rv-new' };
  const nodes = [newGroup, newEntry, first, second];
  expect(variantChanges(record, { root, nodes }).map(c => c.id)).toEqual([group.id, newEntry.id]);
  const reordered = variantChanges(record, { root, nodes: [second, group, first] });
  expect(reordered.map(c => [c.id, c.fields, c.before?.order, c.after?.order])).toEqual([
    [second.id, ['order'], 2, 1], [first.id, ['order'], 1, 2],
  ]);
  expect(variantChanges(record, { root, nodes: [first, group, second] })).toEqual([]);
});

it('compares constraint sets by content and example numbers in their declared order', () => {
  const constraints: Constraint[] = [{ type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' }];
  const entry = { ...first, constraints };
  const pick = { ...second, target: 'kit', examples: [3, 1] };
  const base = { ...record, nodes: [group, entry, pick] };
  const copy = { ...entry, constraints: [...constraints].reverse() };
  expect(variantChanges(base, { root, nodes: [group, copy, pick] })).toEqual([]);
  const updates = variantChanges(base, { root, nodes: [
    group, { ...entry, constraints: [...constraints, { type: 'count', layer: 'shade', min: 2, max: 2 }] },
    { ...pick, examples: [1, 3], target: 'other' },
  ] });
  expect(updates.map(c => c.fields)).toEqual([['constraints'], ['target', 'examples']]);
});

it('compares a saved draft to the actual restored tree, not the empty approval baseline', () => {
  const snapshot = {
    source: 'local', runtime: { variantTrees: [{ root, nodes: original }] },
    rows: [{ key: root, id: 'kit', doc: null, binding: null, changes: [] }],
  } as unknown as RuleSnapshot;
  const file = variantFile({ root, nodes: [group, second] }, []);
  const stored = variantRecords(snapshot, [file]).records.get(root)!;
  expect(variantChanges(stored).map(c => c.id)).toEqual([first.id]);
  expect(variantChanges(stored, file)).toEqual([]);
  const stale = variantRecords(snapshot, [{ ...file, base: [group] }]).records.get(root)!;
  expect(stale.stale).toBe(true);
  expect(variantChanges(stale).map(c => c.id)).toEqual([first.id]);
  expect(variantChanges(record)).toEqual([]);
  expect(variantFile(stored, stored.base)).toEqual(file);
});

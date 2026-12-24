import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useVariantTrees } from '../rules/useVariantTrees';
import {
  putVariant, readRuleVariants, readVariantFile, readVariantTrees, removeVariant, variantBranches,
  variantDraft, variantFile, variantSubtree, type RuleVariant,
} from '../rule-kit/variants';
import { checkVariantLinks, readStoredDrafts, variantParents, variantRecords } from '../rules/variantStore';
import type { RuleRow, RuleSnapshot } from '../rules/database';

const root = 'rule-0008';
const group: RuleVariant = { id: 'rv-group', name: 'Group', group: true };
const a: RuleVariant = { id: 'rv-a', parentId: group.id, name: 'First', ja: '規則', target: 'kit', examples: [2, 3] };
const b: RuleVariant = { id: 'rv-b', name: 'Next', parentId: a.id, constraints: [
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
] };
const tree = { root, nodes: [group, a, b] };

it('moves and removes only valid branches without changing the source', () => {
  const indexed = variantBranches(tree.nodes);
  expect(indexed.get(a.id)).toEqual([b]);
  expect([...variantSubtree(tree.nodes, group.id)]).toEqual([group.id, a.id, b.id]);
  expect(() => putVariant(tree, { ...group, parentId: b.id })).toThrow('cycle');
  expect(() => removeVariant(tree, a.id)).toThrow('hasChildren');
  const moved = putVariant(tree, { ...b, parentId: group.id });
  expect(removeVariant(moved, a.id).nodes.map(n => n.id)).toEqual([group.id, b.id]);
  expect(tree.nodes[2].parentId).toEqual(a.id);
});

it('allows typed custom sets and same-root examples, and rejects ambiguous or incomplete imports', () => {
  const file = variantFile(tree, [group]);
  const copy = readVariantFile(JSON.parse(JSON.stringify(file)), root);
  expect(copy).toEqual(file);
  expect(variantDraft(copy, tree, [group])).toEqual(tree);
  expect(() => variantDraft(copy, tree, [])).toThrow('stale');
  expect(() => readVariantFile({ ...file, version: 2 }, root)).toThrow();
  expect(() => readVariantFile({ ...file, payload: 0 }, root)).toThrow();
  expect(() => readVariantFile(file, 'rule-0001')).toThrow();
  expect(() => readVariantTrees([tree, tree])).toThrow();
  expect(readRuleVariants([group, { ...a, target: root }], root)).toHaveLength(2);
  for (const v of [[a], [group, group], [{ ...group, target: 'kit' }],
    [group, { ...a, target: root, examples: undefined }], [group, { ...a, examples: [0] }],
    [group, { ...a, examples: [1, 1] }], [group, { ...a, target: 'a/b' }],
    [group, { ...a, script: 'payload' }], [group, a, { ...b, constraints: [{ type: 'eval' }] }],
    [group, a, { ...b, target: 'kit' }], [group, { ...a, parentId: a.id }],
    Array.from({length: 33}, (_, i) => ({id: 'rv-' + i, name: 'branch', ...(i && { parentId: 'rv-' + (i-1) })})),
  ]) expect(() => readRuleVariants(v, root)).toThrow();
});

const row = (key: string, id: string): RuleRow => ({ key, id, doc: null, binding: null, changes: [] });
const snapshot = (approved?: RuleVariant[]) => ({
  source: 'engine',
  runtime: { variantTrees: [tree] },
  rows: [
    { ...row('alias', 'alias'), program: { collection: { recordId: root } } },
    { ...row(root, 'base'), doc: { record: { ruleVariants: approved } } },
    { ...row('rule-0009', 'kit'), program: { examples: { base: 2, variants: 1 } } },
  ],
}) as unknown as RuleSnapshot;

it('an alias and a DB record have one editable tree, including intentional removals and stale drafts', () => {
  const fresh = variantRecords(snapshot(), []);
  expect(fresh.rows.map(r => r.variantCount)).toEqual([2, 2, 0]);
  expect(variantParents(fresh.records, fresh.rows[2])).toEqual([{ root, node: a }]);
  expect(variantRecords(snapshot([]), []).records.get(root)?.nodes).toEqual([]);
  const draft = variantFile(tree, []);
  const saved = variantRecords(snapshot(), [draft]).records.get(root)!;
  expect(saved.origin).toBe('draft');
  expect(variantFile(saved, [])).toEqual(draft);
  const conflict = variantRecords(snapshot([group]), [draft]).records.get(root)!;
  expect(conflict.stale).toBe(true);
  expect(conflict.nodes).toEqual([group]);
  expect(conflict.draft).toEqual(draft);
});

it('isolates unknown or broken local formats by root without exposing their nodes', () => {
  const good = variantFile({ root: 'rule-0009', nodes: [group] }, []);
  const original = variantFile(tree, []);
  for (const invalid of [
    { ...original, version: 2 }, { ...original, nodes: [a] }, { ...original, base: 1 },
    { ...original, format: 'other' }, { ...original, unexpected: true },
  ]) {
    const entries = readStoredDrafts([invalid, good, { root: 123 }, null]);
    expect(entries).toEqual([{ root, unreadable: true }, good]);
    const { records, rows } = variantRecords(snapshot(), entries);
    expect(records.get(root)).toMatchObject({ unreadable: true, origin: 'catalog', nodes: tree.nodes });
    expect(records.get(root)?.draft).toBeUndefined();
    expect(rows[0].variantRoot).toBe(root);
    expect(records.get(good.root)).toMatchObject({ origin: 'draft', draft: good, nodes: good.nodes });
    expect(() => readVariantFile(invalid, root)).toThrow();
  }
});

it('rejects cycles through aliases and out-of-range examples while allowing external packs', () => {
  const { rows, records } = variantRecords(snapshot(), []);
  const n = { id: 'rv-next', name: 'other' };
  expect(() => checkVariantLinks(records, rows,
    { root: 'rule-0009', nodes: [{ ...n, target: 'alias' }] })).toThrow('cycle');
  expect(() => checkVariantLinks(records, rows,
    { root, nodes: [{ ...n, target: 'kit', examples: [4] }] })).toThrow('examples');
  expect(() => checkVariantLinks(records, rows,
    { root, nodes: [{ ...n, target: 'uninstalled' }] })).not.toThrow();
});

it('keeps saved cycles out of the catalog independently of draft order, including aliases', () => {
  const source = snapshot([]);
  source.rows.push(row('other', 'other'));
  const stored = [
    variantFile({ root, nodes: [{ id: 'rv-first', name: 'First', target: 'kit' }] }, []),
    variantFile({ root: 'rule-0009', nodes: [{ id: 'rv-back', name: 'Back', target: 'alias' }] }, []),
    variantFile({ root: 'other', nodes: [{ id: 'rv-safe', name: 'Safe', target: root }] }, []),
  ];
  for (const files of [stored, [...stored].reverse()]) {
    const { records, rows } = variantRecords(source, files);
    for (const draft of stored.slice(0, 2)) {
      expect(records.get(draft.root)).toMatchObject({ draft, stale: true, invalidLink: 'cycle', nodes: [] });
    }
    expect(rows.map(r => r.variantCount)).toEqual([0, 0, 0, 1]);
    expect(records.get('other')?.origin).toBe('draft');
    expect(variantParents(records, rows[1])).toEqual([{ root: 'other', node: stored[2].nodes[0] }]);
  }
  expect(variantRecords(source, stored.slice(0, 1)).records.get(root)?.nodes).toEqual(stored[0].nodes);
});

it('quarantines only broken links, then rechecks drafts against the restored default tree', () => {
  const tooLarge = variantFile({ root, nodes: [{ ...a, parentId: undefined, examples: [4] }] }, []);
  const reverse = variantFile({ root: 'rule-0009', nodes: [{ id: 'rv-back', name: 'Back', target: root }] }, []);
  const { records, rows } = variantRecords(snapshot(), [tooLarge, reverse]);
  expect(records.get(root)).toMatchObject({
    origin: 'catalog', nodes: tree.nodes, stale: true, invalidLink: 'examples', draft: tooLarge,
  });
  expect(records.get('rule-0009')).toMatchObject({ nodes: [], stale: true, invalidLink: 'cycle', draft: reverse });
  expect(rows.map(r => r.variantCount)).toEqual([2, 2, 0]);
  const updated = snapshot();
  updated.rows[2] = row('rule-0009', 'kit');
  expect(variantRecords(updated, [tooLarge]).records.get(root)?.origin).toBe('draft');
});

it('keeps unresolved targets and numbered links to the same tree editable', () => {
  const source = snapshot([]);
  const file = variantFile({ root, nodes: [
    { id: 'rv-other', name: 'External', target: 'elsewhere' },
    { id: 'rv-local', name: 'Number', target: root, examples: [1] },
  ] }, []);
  expect(variantRecords(source, [file]).records.get(root)).toMatchObject({ origin: 'draft', nodes: file.nodes });
});

it('keeps the common implementation out of reverse links to specific database records', () => {
  const { records } = variantRecords(snapshot([{ ...a, target: 'custom' }, group]), []);
  expect(variantParents(records, row('rule-0021', 'custom'))).toEqual([]);
  const { records: linked } = variantRecords(snapshot([{ ...a, target: 'rule-0021' }, group]), []);
  expect(variantParents(linked, row('rule-0021', 'custom'))).toHaveLength(1);
  expect(variantParents(linked, row('rule-0022', 'custom'))).toEqual([]);
});

it('never renders a previous import’s drafts in a new file sharing the same name and record ID', async () => {
  const file = (): RuleSnapshot => ({ ...snapshot([]), source: 'file', filename: 'rules.json' });
  const previous = file(), next = file();
  const renders: string[][] = [];
  const hook = renderHook((source: RuleSnapshot) => {
    const state = useVariantTrees(source);
    if (source === next) renders.push(state.records.get(root)!.nodes.map(node => node.id));
    return state;
  }, { initialProps: snapshot() });
  try {
    await waitFor(() => expect(hook.result.current.status).not.toBe('loading'));
    hook.rerender(previous);
    const state = hook.result.current;
    await act(() => state.save(state.records.get(root)!, { root, nodes: [group] }));
    expect(hook.result.current.records.get(root)!.nodes).toEqual([group]);
    hook.rerender(next);
    expect(renders.length).toBeGreaterThan(0);
    for (const ids of renders) expect(ids).toEqual([]);
  } finally {
    hook.unmount();
  }
});

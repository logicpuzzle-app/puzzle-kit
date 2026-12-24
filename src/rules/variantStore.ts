import {
  readVariantFile, structuralKey, variantDraft, variantFile,
  type RuleVariant, type VariantFile, type VariantTree,
} from '../lib/rule-kit';
import { refersToRule, ruleKeys } from '../rule-kit/identity';
import { branchProgram } from '../rule-kit/branchExamples';
import type { RuleRow, RuleSnapshot } from './database';

interface BranchRoute {
  tree: VariantRecord;
  records: ReadonlyMap<string, VariantRecord>;
}

function installedTree(tree: VariantRecord | undefined): tree is VariantRecord {
  return tree?.origin === 'catalog' && !tree.draft && !tree.unreadable;
}

function completeBase(node: RuleVariant, count: number) {
  // The variant reader already requires unique, positive integers.
  return !node.parentId && !node.group && !node.constraints &&
    node.examples?.length === count && node.examples.every(n => n <= count);
}

/** Some catalogs link to an entire base series and repeat its branches
 * underneath. A local parent ID alone cannot establish that relationship. */
function linkedBoard(target: RuleRow, node: RuleVariant, number: number, route: BranchRoute) {
  const { tree, records } = route;
  const { program, variantRoot } = target;
  if (!program || !variantRoot || tree.root === variantRoot ||
      !installedTree(tree) || records.get(tree.root) !== tree || !tree.nodes.includes(node)) return;
  if (!node.parentId) {
    if (target.board?.sample && program.exampleDigest && !program.collection &&
        variantRoot === program.doc.key && refersToRule(program.doc, node.target) &&
        completeBase(node, program.examples.base) && node.examples?.includes(number)) return program;
    return;
  }
  const source = records.get(variantRoot);
  if (!installedTree(source) || source.root !== program.doc.key) return;
  const parent = tree.nodes.find(n => n.id === node.parentId);
  if (!parent || parent.target !== node.target || !completeBase(parent, program.examples.base)) return;
  // The installed target must still declare the same direct branch, including
  // its public numbers and description. Reuse its signature and saved state.
  const local = source.nodes.find(n => n.id === node.id);
  if (!local || local.parentId || structuralKey({ ...local, parentId: parent.id }) !== structuralKey(node)) return;
  return branchProgram(program, local, number);
}

/** Only installed, unmodified branches can use these routes. Engine links
 * name specific examples, while a collection target offers its base series. */
export function variantBoard(target: RuleRow | undefined, node: RuleVariant, number: number, route?: BranchRoute) {
  if (!target?.program || !refersToRule(target, node.target) || node.constraints || node.group) return;
  const { program } = target;
  if (node.examples) {
    if (!target.board && target.binding?.solver !== 'rule-engine') return;
    return branchProgram(program, node, number) ?? (route && linkedBoard(target, node, number, route));
  }
  if (target.board?.ring && program.collection && Number.isSafeInteger(number) &&
      number > 0 && number <= program.examples.base) return program;
}

export interface VariantRecord extends VariantTree {
  base: RuleVariant[];
  origin: 'catalog' | 'source' | 'draft' | 'new';
  draft?: VariantFile;
  /** What discarding this draft restores, including any pack defaults. */
  originalNodes?: RuleVariant[];
  stale?: boolean;
  unreadable?: true;
  invalidLink?: 'cycle' | 'examples';
}

export type StoredDraft = VariantFile | { root: string; unreadable: true };

function treeRoot(row: RuleRow) {
  return row.program?.collection?.recordId ?? row.key;
}

export function variantRecords(snapshot: RuleSnapshot, stored: StoredDraft[]) {
  const catalog = new Map(snapshot.runtime?.variantTrees.map(tree => [tree.root, tree.nodes]));
  const records = new Map<string, VariantRecord>();
  // A collection and its corresponding DB record share the same editable
  // tree. Neither program nor record is merged into the other's constraint set.
  for (const row of snapshot.rows) {
    const root = treeRoot(row);
    if (records.has(root) && row.key !== root) continue;
    const approved = row.doc?.record?.ruleVariants;
    const defaults = catalog.get(root);
    const origin = approved !== undefined ? 'source' : defaults ? 'catalog' : 'new';
    records.set(root, { root, base: approved ?? [], nodes: approved ?? defaults ?? [], origin });
  }
  const originals = new Map<string, VariantRecord>();
  for (const file of stored) {
    const record = records.get(file.root);
    if (!record) continue;
    if ('unreadable' in file) {
      record.unreadable = true;
      continue;
    }
    record.draft = file;
    record.originalNodes = record.nodes;
    try {
      const { nodes } = variantDraft(file, record, record.base);
      originals.set(file.root, record);
      records.set(file.root, { ...record, nodes, origin: 'draft' });
    } catch { record.stale = true; }
  }
  if (originals.size) recheckDrafts(records, snapshot.rows, originals);
  const rows: RuleRow[] = snapshot.rows.map(row => {
    const variantRoot = treeRoot(row);
    const entry = records.get(variantRoot);
    return { ...row, variantRoot, variantCount: entry?.nodes.filter(n => !n.group).length ?? 0 };
  });
  return { rows, records };
}

export function variantParents(records: Map<string, VariantRecord>, row: RuleRow) {
  const parents = [];
  for (const record of records.values()) {
    if (record.root === row.variantRoot) continue;
    for (const n of record.nodes) if (refersToRule(row, n.target)) parents.push({ root: record.root, node: n });
  }
  return parents;
}

function indexLinks(rows: RuleRow[]) {
  const roots = new Map<string, RuleRow>();
  for (const row of rows) {
    for (const key of ruleKeys(row)) if (!roots.has(key)) roots.set(key, row);
  }
  return (tree: VariantTree) => {
    const targets = new Set<string>();
    for (const node of tree.nodes) {
      if (!node.target) continue;
      const row = roots.get(node.target);
      // Locally uninstalled programs remain visible as unresolved links.
      if (!row) continue;
      const target = row.variantRoot ?? treeRoot(row);
      if (node.examples) {
        const examples = row.program?.examples;
        if (examples && node.examples.some(n => n > examples.base + examples.variants)) return;
        if (tree.root === target) continue;
      }
      targets.add(target);
    }
    return targets;
  };
}

// A previously valid draft can point back to itself through a newer draft
// or an alias installed since the last visit. Keep the file for export.
function recheckDrafts(records: Map<string, VariantRecord>, rows: RuleRow[], originals: Map<string, VariantRecord>) {
  const links = indexLinks(rows);
  const graph = new Map<string, Set<string>>();
  function restore(root: string, invalidLink: 'cycle' | 'examples') {
    const record = originals.get(root)!;
    records.set(root, { ...record, stale: true, invalidLink });
    graph.set(root, links(record) ?? new Set());
    originals.delete(root);
  }
  for (const [root, record] of records) {
    const targets = links(record);
    if (targets) graph.set(root, targets);
    else if (originals.has(root)) restore(root, 'examples');
  }
  function returnsTo(root: string) {
    const reachable = new Set(graph.get(root));
    for (const target of reachable) {
      if (target === root) return true;
      for (const next of graph.get(target) ?? []) reachable.add(next);
    }
    return false;
  }
  // Restore every participant together, independent of storage order.
  // Restoring a default can expose a different set of links.
  while (originals.size) {
    const invalid = [...originals.keys()].filter(returnsTo);
    if (!invalid.length) break;
    for (const root of invalid) restore(root, 'cycle');
  }
}

export function checkVariantLinks(records: Map<string, VariantRecord>, rows: RuleRow[], next: VariantTree) {
  const links = indexLinks(rows);
  const active = new Set<string>(), seen = new Set<string>();
  function visit(root: string) {
    if (active.has(root)) throw Error('cycle');
    if (seen.has(root)) return;
    const tree = root === next.root ? next : records.get(root);
    if (!tree) return;
    const targets = links(tree);
    if (!targets) throw Error('examples');
    active.add(root);
    for (const target of targets) visit(target);
    active.delete(root);
    seen.add(root);
  }
  visit(next.root);
}

const storeName = 'drafts';
function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('puzzle-kit-rule-variants', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: 'root' });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

// The store uses root as its key path. Keep an unreadable entry occupied
// without exposing unvalidated nodes to the tree or converting its format.
export function readStoredDrafts(items: unknown[]): StoredDraft[] {
  const drafts: StoredDraft[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object' || !('root' in item) || typeof item.root !== 'string') continue;
    try {
      drafts.push(readVariantFile(item, item.root));
    } catch {
      drafts.push({ root: item.root, unreadable: true });
    }
  }
  return drafts;
}

export async function loadVariants(): Promise<StoredDraft[]> {
  const db = await openDB();
  try {
    const values: unknown[] = await new Promise((resolve, reject) => {
      const get = db.transaction(storeName).objectStore(storeName).getAll();
      get.onerror = () => reject(get.error);
      get.onsuccess = () => resolve(get.result);
    });
    return readStoredDrafts(values);
  } finally { db.close(); }
}

/** Compare the edited root and follow its links using the same read/write
 * transaction. A different tab may have changed a different root. */
export async function saveVariant(snapshot: RuleSnapshot, record: VariantRecord, next?: VariantTree) {
  if (record.unreadable) throw Error('conflict');
  const file = next && variantFile(next, record.base);
  if (file && file.root !== record.root) throw Error('root');
  const db = await openDB();
  try {
    return await new Promise<StoredDraft[]>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      let updated: StoredDraft[];
      let failure: unknown;
      tx.oncomplete = () => resolve(updated);
      tx.onabort = () => reject(failure ?? tx.error ?? Error('conflict'));
      const store = tx.objectStore(storeName);
      const get = store.getAll();
      get.onsuccess = () => {
        try {
          const files = readStoredDrafts(get.result);
          const current = files.find(draft => draft.root === record.root);
          if (current && 'unreadable' in current) throw Error('conflict');
          if (structuralKey(current ?? null) !== structuralKey(record.draft ?? null)) throw Error('conflict');
          updated = files.filter(draft => draft.root !== record.root);
          if (file) {
            const { records, rows } = variantRecords(snapshot, files);
            checkVariantLinks(records, rows, file);
            store.put(file);
            updated.push(file);
          } else store.delete(record.root);
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
    });
  } finally { db.close(); }
}

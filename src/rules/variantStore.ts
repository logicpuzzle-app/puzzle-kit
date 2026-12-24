import {
  readVariantFile, structuralKey, variantDraft, variantFile,
  type RuleVariant, type VariantFile, type VariantTree,
} from '../lib/rule-kit';
import { refersToRule, ruleKeys } from '../rule-kit/identity';
import { branchProgram } from '../rule-kit/branchExamples';
import type { RuleRow, RuleSnapshot } from './database';

/** Only installed, unmodified branches can use these routes. Engine links
 * name specific examples, while a collection target offers its base series. */
export function variantBoard(target: RuleRow | undefined, node: RuleVariant, number: number) {
  if (!target?.board || !target.program || !refersToRule(target, node.target) || node.constraints || node.group) return;
  const { program } = target;
  if (node.examples) return branchProgram(program, node, number);
  if (target.board.ring && program.collection && Number.isSafeInteger(number) &&
      number > 0 && number <= program.examples.base) return program;
}

export interface VariantRecord extends VariantTree {
  base: RuleVariant[];
  origin: 'catalog' | 'source' | 'draft' | 'new';
  draft?: VariantFile;
  /** What discarding this draft restores, including any pack defaults. */
  originalNodes?: RuleVariant[];
  stale?: boolean;
  invalidLink?: 'cycle' | 'examples';
}

function treeRoot(row: RuleRow) {
  return row.program?.collection?.recordId ?? row.key;
}

export function variantRecords(snapshot: RuleSnapshot, stored: VariantFile[]) {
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

function readDraft(item: unknown) {
  return readVariantFile(item, (item as VariantFile).root);
}

export async function loadVariants(): Promise<VariantFile[]> {
  const db = await openDB();
  try {
    const values: unknown[] = await new Promise((resolve, reject) => {
      const get = db.transaction(storeName).objectStore(storeName).getAll();
      get.onerror = () => reject(get.error);
      get.onsuccess = () => resolve(get.result);
    });
    return values.map(readDraft);
  } finally { db.close(); }
}

/** Compare the edited root and follow its links using the same read/write
 * transaction. A different tab may have changed a different root. */
export async function saveVariant(snapshot: RuleSnapshot, record: VariantRecord, next?: VariantTree) {
  const file = next && variantFile(next, record.base);
  if (file && file.root !== record.root) throw Error('root');
  const db = await openDB();
  try {
    return await new Promise<VariantFile[]>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      let updated: VariantFile[];
      let failure: unknown;
      tx.oncomplete = () => resolve(updated);
      tx.onabort = () => reject(failure ?? tx.error ?? Error('conflict'));
      const store = tx.objectStore(storeName);
      const get = store.getAll();
      get.onsuccess = () => {
        try {
          const files = get.result.map(readDraft);
          const current = files.find(draft => draft.root === record.root);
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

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
  stale?: boolean;
}

export function variantRecords(snapshot: RuleSnapshot, stored: VariantFile[]) {
  const catalog = new Map(snapshot.runtime?.variantTrees.map(tree => [tree.root, tree.nodes]));
  const records = new Map<string, VariantRecord>();
  // A collection and its corresponding DB record share the same editable
  // tree. Neither program nor record is merged into the other's constraint set.
  for (const row of snapshot.rows) {
    const root = row.program?.collection?.recordId ?? row.key;
    if (records.has(root) && row.key !== root) continue;
    const approved = row.doc?.record?.ruleVariants;
    const defaults = catalog.get(root);
    const origin = approved !== undefined ? 'source' : defaults ? 'catalog' : 'new';
    records.set(root, { root, base: approved ?? [], nodes: approved ?? defaults ?? [], origin });
  }
  for (const file of stored) {
    const record = records.get(file.root);
    if (!record) continue;
    record.draft = file;
    try {
      record.nodes = variantDraft(file, record, record.base).nodes;
      record.origin = 'draft';
    } catch { record.stale = true; }
  }
  const rows: RuleRow[] = snapshot.rows.map(row => {
    const variantRoot = row.program?.collection?.recordId ?? row.key;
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

// A link to a different rule can itself lead to another tree. Walk all
// reachable roots, including aliases, before allowing a new back edge.
export function checkVariantLinks(records: Map<string, VariantRecord>, rows: RuleRow[], next: VariantTree) {
  const roots = new Map<string, RuleRow>();
  for (const row of rows) {
    for (const key of ruleKeys(row)) roots.set(key, row);
  }
  const active = new Set<string>(), seen = new Set<string>();
  function visit(root: string) {
    if (active.has(root)) throw Error('cycle');
    if (seen.has(root)) return;
    active.add(root);
    for (const node of (root === next.root ? next.nodes : records.get(root)?.nodes ?? [])) {
      if (!node.target) continue;
      const row = roots.get(node.target);
      // Locally uninstalled programs remain visible as unresolved links.
      if (!row) continue;
      const target = row.variantRoot ?? row.key;
      if (node.examples) {
        const examples = row.program?.examples;
        if (examples && node.examples.some(n => n > examples.base + examples.variants)) throw Error('examples');
        if (root === target) continue;
      }
      visit(target);
    }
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

export async function loadVariants(): Promise<VariantFile[]> {
  const db = await openDB();
  try {
    const values: unknown[] = await new Promise((resolve, reject) => {
      const get = db.transaction(storeName).objectStore(storeName).getAll();
      get.onerror = () => reject(get.error);
      get.onsuccess = () => resolve(get.result);
    });
    return values.map(item => readVariantFile(item, (item as VariantFile).root));
  } finally { db.close(); }
}

/** Compare-and-set inside one IndexedDB transaction, including deletions. */
export async function saveVariant(record: VariantRecord, next?: VariantTree) {
  const file = next && variantFile(next, record.base);
  if (file && file.root !== record.root) throw Error('root');
  const db = await openDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? Error('conflict'));
      const store = tx.objectStore(storeName);
      const get = store.get(record.root);
      get.onsuccess = () => {
        if (structuralKey(get.result ?? null) !== structuralKey(record.draft ?? null)) { tx.abort(); return; }
        if (file) store.put(file);
        else store.delete(record.root);
      };
    });
    return file;
  } finally { db.close(); }
}

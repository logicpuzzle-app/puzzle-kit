import { readConstraints, structuralKey, type Constraint } from './sets.js';

/** A rule-level derivation, separate from source text variants and Board IDs.
 * IDs belong to one root. Sibling order follows the order in the array. */
export interface RuleVariant {
  id: string;
  name: string;
  parentId?: string;
  group?: true;
  ja?: string;
  en?: string;
  target?: string;
  examples?: number[];
  constraints?: Constraint[];
}
export interface VariantTree {
  root: string;
  nodes: RuleVariant[];
}
export interface VariantFile extends VariantTree {
  format: 'puzzle-kit/rule-variants';
  version: 1;
  /** Prior approved nodes, for optimistic editing of the source record. */
  base?: RuleVariant[];
}
export const maxVariants = 1000;
const scope = /^[a-z0-9][a-z0-9-]{0,119}$/;
const nodeId = /^rv-[a-z0-9][a-z0-9-]{0,115}$/;
const fields = ['id', 'name', 'parentId', 'group', 'ja', 'en', 'target', 'examples', 'constraints'];
const object = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === 'object' && !Array.isArray(x);
const key = (x: unknown): x is string => typeof x === 'string' && scope.test(x);
const valid = (x: unknown, max: number): x is string =>
  typeof x === 'string' && x.trim().length > 0 && x.length <= max;

function check(value: unknown, field: string): asserts value {
  if (!value) throw Error('Invalid rule data (ruleVariants.' + field + ')');
}

export function readRuleVariants(value: unknown, root: string): RuleVariant[] {
  check(key(root) && Array.isArray(value) && value.length <= maxVariants, 'root');
  const nodes: RuleVariant[] = [];
  const parents = new Map<string, string | undefined>();
  for (const item of value) {
    check(object(item) && Object.keys(item).every(k => fields.includes(k)), 'fields');
    const { id, name, parentId, group, ja, en, target, examples, constraints } = item;
    check(typeof id === 'string' && nodeId.test(id) && !parents.has(id), 'id');
    check(valid(name, 160), 'name');
    check(parentId === undefined || typeof parentId === 'string' && nodeId.test(parentId), 'parent');
    check(group === undefined || group === true, 'group');
    check(ja === undefined || valid(ja, 8000), 'ja');
    check(en === undefined || valid(en, 8000), 'en');
    check(target === undefined || key(target), 'target');
    check(!group || (!target && !constraints), 'groupTarget');
    check(examples === undefined || (target && Array.isArray(examples) && examples.length > 0 && examples.length <= 10000 &&
      new Set(examples).size === examples.length && examples.every(n => Number.isSafeInteger(n) && n > 0 && n <= 1000000)), 'examples');
    check(!target || target !== root || examples, 'self');
    check(constraints === undefined || (!target && !group), 'program');
    const node: RuleVariant = { id, name };
    if (parentId) node.parentId = parentId;
    if (ja) node.ja = ja;
    if (en) node.en = en;
    if (group) node.group = true;
    if (target) node.target = target;
    if (examples) node.examples = [...examples];
    if (constraints !== undefined) node.constraints = readConstraints(constraints);
    parents.set(id, parentId);
    nodes.push(node);
  }
  for (const node of nodes) {
    const path = new Set([node.id]);
    let parent = node.parentId;
    while (parent) {
      check(parents.has(parent), 'missingParent');
      check(!path.has(parent), 'cycle');
      path.add(parent);
      check(path.size <= 32, 'depth');
      parent = parents.get(parent);
    }
  }
  return nodes;
}

export function readVariantTrees(input: unknown): VariantTree[] {
  check(Array.isArray(input), 'trees');
  const roots = new Set<string>();
  return input.map(tree => {
    check(object(tree) && key(tree.root) && !roots.has(tree.root), 'tree');
    roots.add(tree.root);
    return { root: tree.root, nodes: readRuleVariants(tree.nodes, tree.root) };
  });
}

export function readVariantFile(input: unknown, root: string): VariantFile {
  check(object(input) && input.format === 'puzzle-kit/rule-variants' && input.version === 1 && input.root === root &&
    Object.keys(input).every(k => ['format', 'version', 'root', 'base', 'nodes'].includes(k)), 'file');
  const result: VariantFile = { format: input.format, version: input.version, root, nodes: readRuleVariants(input.nodes, root) };
  if (input.base !== undefined) result.base = readRuleVariants(input.base, root);
  return result;
}

export function variantFile(tree: VariantTree, base: RuleVariant[]): VariantFile {
  return readVariantFile({ root: tree.root, nodes: tree.nodes, format: 'puzzle-kit/rule-variants', version: 1, base }, tree.root);
}

export function variantBranches(nodes: RuleVariant[]) {
  const children = new Map<string | undefined, RuleVariant[]>();
  for (const node of nodes) {
    const group = children.get(node.parentId) ?? [];
    group.push(node);
    children.set(node.parentId, group);
  }
  return children;
}

export function variantSubtree(nodes: RuleVariant[], id: string) {
  const children = variantBranches(nodes);
  const ids = new Set([id]);
  for (const parent of ids) for (const child of children.get(parent) ?? []) ids.add(child.id);
  return ids;
}

export function putVariant(tree: VariantTree, node: RuleVariant): VariantTree {
  const index = tree.nodes.findIndex(n => n.id === node.id);
  const items = [...tree.nodes];
  if (index >= 0) items[index] = node;
  else items.push(node);
  return { root: tree.root, nodes: readRuleVariants(items, tree.root) };
}

export function removeVariant(tree: VariantTree, id: string): VariantTree {
  check(tree.nodes.some(n => n.id === id) && !tree.nodes.some(n => n.parentId === id), 'hasChildren');
  return { root: tree.root, nodes: readRuleVariants(tree.nodes.filter(n => n.id !== id), tree.root) };
}

/** Prefer an approved DB tree, including a deliberately empty tree. A local
 * pack supplies defaults for an unedited record only. */
export function variantDraft(stored: unknown, tree: VariantTree, base: RuleVariant[]) {
  const file = readVariantFile(stored, tree.root);
  check(structuralKey(file.base ?? []) === structuralKey(base), 'stale');
  return { root: tree.root, nodes: file.nodes };
}

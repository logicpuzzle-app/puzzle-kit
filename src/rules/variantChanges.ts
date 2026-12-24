import { constraintSetKey, structuralKey, type RuleVariant, type VariantTree } from '../lib/rule-kit';
import type { VariantRecord } from './variantStore';

const fields = ['name', 'kind', 'parentId', 'order', 'target', 'examples', 'ja', 'en', 'constraints'] as const;
export type VariantField = typeof fields[number];

function kind(node: RuleVariant) {
  if (node.group) return 'folder';
  if (node.target) return 'target';
  return node.constraints ? 'saved' : 'text';
}

export interface VariantSide extends RuleVariant {
  kind: ReturnType<typeof kind>;
  parentName?: string;
  order?: number;
}

export interface VariantChange {
  id: string;
  before?: VariantSide;
  after?: VariantSide;
  fields: VariantField[];
}

function describe(nodes: RuleVariant[], other: Map<string, RuleVariant>) {
  const result = new Map<string, VariantSide>();
  const names = new Map(nodes.map(node => [node.id, node.name]));
  const counts = new Map<string | undefined, number>();
  for (const node of nodes) {
    const peer = other.get(node.id);
    const item: VariantSide = { ...node, kind: kind(node), parentName: node.parentId && names.get(node.parentId) };
    // Compare the relative order of surviving siblings. Inserting a new
    // node or moving a whole subtree must not mark every sibling as moved.
    if (peer && peer.parentId === node.parentId) {
      item.order = (counts.get(node.parentId) ?? 0) + 1;
      counts.set(node.parentId, item.order);
    }
    result.set(node.id, item);
  }
  return result;
}

function differs(field: VariantField, before?: VariantSide, after?: VariantSide) {
  if (!before || !after) {
    // The name of an added or removed entry is already the section heading.
    return field !== 'name' && (field === 'parentId' || (before ?? after)?.[field] !== undefined);
  }
  if (field === 'constraints') return constraintSetKey(before.constraints ?? []) !== constraintSetKey(after.constraints ?? []);
  return structuralKey(before[field] ?? null) !== structuralKey(after[field] ?? null);
}

/** Compare the installed tree with a local draft, or the active tree with
 * a temporary preview. Neither side supplies a new executable program. */
export function variantChanges(record: VariantRecord, preview?: VariantTree): VariantChange[] {
  const next = preview ?? record.draft;
  if (!next) return [];
  if (next.root !== record.root) throw Error('root');
  const original = preview ? record.nodes : record.originalNodes ?? record.nodes;
  const left = describe(original, new Map(next.nodes.map(node => [node.id, node])));
  const right = describe(next.nodes, left);
  const changes: VariantChange[] = [];
  for (const id of new Set([...right.keys(), ...left.keys()])) {
    const before = left.get(id), after = right.get(id);
    const changed = fields.filter(field => differs(field, before, after));
    if (changed.length) changes.push({ id, before, after, fields: changed });
  }
  return changes;
}

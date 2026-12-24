import type { ConstraintScope } from '../constraints/types.js';

export type RulePredicate = {
  type: string;
  [key: string]: string | number | boolean | string[];
};
export type Unit = 'row' | 'column' | 'room';
export type Layer = 'shade' | 'value' | 'line' | 'border' | 'vertexLine' | 'vertexMark' | 'triangleShade' | 'cellArc';
export type Condition =
  | { type: 'count'; layer: Layer; group?: Unit; min: number; max: number }
  | { type: 'distinct'; group: Unit }
  | { type: 'shading'; rule: RulePredicate };
export type Constraint =
  | { type: 'tool'; tool: string }
  | { type: 'output'; layer: Layer }
  | { type: 'action'; action: string }
  | { type: 'rule'; rule: RulePredicate }
  | { type: 'relation'; operator: string }
  | Condition;

export interface NamedConstraintSet {
  name: string;
  constraints: Constraint[];
}

export function scopeOf(c: Constraint): ConstraintScope {
  if (c.type === 'tool') return 'problem';
  if (c.type === 'action' || c.type === 'output') return 'answer';
  return 'validation';
}

// Both map and flat skip holes, making a single missing item look like [].
function requiredItem<T>(items: readonly T[], i: number) {
  if (!Object.hasOwn(items, i)) throw new Error('Invalid rule data (parameter)');
  return items[i];
}

function orderedKeys(items: readonly unknown[]) {
  const keys: string[] = [];
  for (let i = 0; i < items.length; i++) keys.push(structuralKey(requiredItem(items, i)));
  return keys;
}

// Retain order inside operator parameters (notably sequences), never use
// JSON property order, the display label or an unchecked hash as identity.
export function structuralKey(value: unknown): string {
  if (Array.isArray(value)) return '[' + orderedKeys(value).join(',') + ']';
  if (object(value)) {
    let key = '{';
    for (const name of Object.keys(value).sort()) {
      const field = value[name];
      if (field === undefined) continue;
      if (key.length > 1) key += ',';
      key += JSON.stringify(name) + ':' + structuralKey(field);
    }
    return key + '}';
  }
  if (value !== null && typeof value !== 'string' && typeof value !== 'boolean' && !Number.isFinite(value))
    throw new Error('Invalid rule data (parameter)');
  return JSON.stringify(value);
}

function setKey(members: string[]) {
  return JSON.stringify(members.sort());
}

export function constraintSetKey(constraints: readonly Constraint[]): string {
  return setKey(orderedKeys(constraints));
}

const unit = (value: unknown): value is Unit => value === 'row' || value === 'column' || value === 'room';
const layers = new Set(['shade', 'value', 'line', 'border', 'vertexLine', 'vertexMark', 'triangleShade', 'cellArc']);
const layer = (value: unknown): value is Layer => typeof value === 'string' && layers.has(value);
const id = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 160 &&
  /^[\w:?∞-]+$/.test(v);
const number = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 65535;
function object(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function predicate(v: unknown): v is RulePredicate {
  return object(v) && id(v.type) && Object.keys(v).length <= 32 &&
    Object.entries(v).every(([key, value]) => /^[a-zA-Z][a-zA-Z0-9]*$/.test(key) &&
      (typeof value === 'boolean' || id(value) || number(value) ||
        (Array.isArray(value) && value.length <= 32 && value.every(id))));
}

function valid(c: unknown): c is Constraint {
  if (!object(c)) return false;
  const fields = (...keys: string[]) => Object.keys(c).every(k => k === 'type' || keys.includes(k));
  switch (c.type) {
    case 'tool': return fields('tool') && id(c.tool);
    case 'output': return fields('layer') && layer(c.layer);
    case 'action': return fields('action') && id(c.action);
    case 'rule': case 'shading': return fields('rule') && predicate(c.rule);
    case 'relation': return fields('operator') && id(c.operator);
    case 'count': return fields('group', 'layer', 'min', 'max') && layer(c.layer) &&
      (c.group === undefined || unit(c.group)) && number(c.min) && number(c.max) && c.min <= c.max;
    case 'distinct': return fields('group') && unit(c.group);
    default: return false;
  }
}

/** Validate transport shape and closure. The engine validates the full
 * semantics and compiled operator allowlist before creating a board. */
function validateConstraints(input: unknown) {
  function check(ok: unknown, field: string): asserts ok {
    if (!ok) throw new Error('Invalid rule data (constraints.' + field + ')');
  }
  check(Array.isArray(input) && input.length > 0 && input.length <= 512 && input.every(valid), 'shape');
  const cs: Constraint[] = input;
  const members = orderedKeys(cs);
  check(new Set(members).size === cs.length, 'duplicate');
  const outputs = new Set(cs.flatMap(c => c.type === 'output' ? [c.layer] : []));
  const actions = cs.filter(c => c.type === 'action');
  check(outputs.size && (actions.length || cs.some(c => c.type === 'relation')), 'outputs');
  check(actions.length || !cs.some(c => c.type === 'rule'), 'action');
  for (const c of cs) {
    if (c.type === 'count') check(outputs.has(c.layer) && (!c.group || ['value', 'shade'].includes(c.layer)), 'count');
    if (c.type === 'distinct') check(outputs.has('value'), 'distinct');
    if (c.type === 'shading') check(outputs.has('shade'), 'shading');
  }
  return { constraints: cs, members };
}

export function readConstraints(input: unknown): Constraint[] {
  return structuredClone(validateConstraints(input).constraints);
}

export function namedSet(name: string, constraints: unknown): NamedConstraintSet {
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 160)
    throw new Error('Invalid rule data (name)');
  return { name: name.trim(), constraints: readConstraints(constraints) };
}

export function combineConstraints(...sets: (readonly Constraint[])[]): Constraint[] {
  const members = new Map<string, Constraint>();
  for (const set of sets) {
    for (let i = 0; i < set.length; i++) {
      const member = requiredItem(set, i);
      members.set(structuralKey(member), member);
    }
  }
  return readConstraints([...members.values()]);
}

/** A registration indexes handlers by content. A renamed, reordered copy
 * resolves to the same handlers. Adding one predicate changes the key. */
export class ConstraintIndex<T> {
  private readonly entries = new Map<string, T>();
  register(constraints: readonly Constraint[], adapter: T) {
    // The index owns the serialized key, never the caller's mutable array.
    const key = setKey(validateConstraints(constraints).members);
    if (this.entries.has(key)) throw new Error('Duplicate constraint set');
    this.entries.set(key, adapter);
    return this;
  }
  resolve(constraints: readonly Constraint[]) {
    return this.entries.get(constraintSetKey(constraints));
  }
}

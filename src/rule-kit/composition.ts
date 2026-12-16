import {
  combineConstraints, constraintSetKey, namedSet, readConstraints, structuralKey,
  type Constraint, type NamedConstraintSet,
} from './sets.js';
import { runtimeFamily, type InstalledProgram } from './runtime.js';

export function interfaceKey(set: NamedConstraintSet) {
  return runtimeFamily(set.constraints) + ':' + constraintSetKey(set.constraints.filter(c =>
    c.type === 'tool' || c.type === 'output' || (c.type === 'rule' && c.rule.type === 'tapaBoard')));
}

/** These are candidates only. The compiler also checks topology, operator
 * compatibility and the types and dimensions of the actual SAT arrays. */
export function joinCandidates(set: NamedConstraintSet, programs: InstalledProgram[]) {
  const key = interfaceKey(set);
  const own = new Set(set.constraints.map(structuralKey));
  return programs.filter(other => interfaceKey(other) === key &&
    other.constraints.some(c => !own.has(structuralKey(c))));
}

export function joinSets(set: NamedConstraintSet, other: NamedConstraintSet) {
  if (interfaceKey(set) !== interfaceKey(other)) throw Error('Incompatible input or output');
  return namedSet(set.name, combineConstraints(set.constraints, other.constraints));
}

export const savedSetsKey = 'puzzle-kit.rule-sets.v1';
export function readSavedSets(input: unknown): NamedConstraintSet[] {
  if (!Array.isArray(input) || input.length > 200) throw Error('Invalid rule sets');
  return input.map(entry => namedSet(entry?.name, entry?.constraints));
}

export function readSetFile(input: unknown): NamedConstraintSet {
  const data = input as { name?: string; constraints?: unknown } | undefined;
  if (!data?.name) throw Error('Invalid name');
  return namedSet(data.name, data.constraints);
}

export function addCondition(constraints: Constraint[], condition: Constraint) {
  return readConstraints([...constraints, condition]);
}

export function constraintLabel(c: Constraint): string {
  switch (c.type) {
    case 'tool': return c.tool;
    case 'output': return c.layer;
    case 'relation': return c.operator;
    case 'action': return c.action;
    case 'rule': case 'shading': {
      const { type, ...rest } = c.rule;
      return [type, ...Object.values(rest).map(v => String(v))].join(' · ');
    }
    case 'count': return [c.layer, c.group, c.min === c.max ? c.min : c.min + '–' + c.max].filter(v => v != null).join(' · ');
    case 'distinct': return 'distinct · ' + c.group;
  }
}

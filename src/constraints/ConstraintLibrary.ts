import type { ConstraintRule, ConstraintSchema, HighlightRule } from './types.js';
import { structuralKey } from '../rule-kit/sets.js';

export type SchemaName = Pick<ConstraintSchema, 'pid' | 'name' | 'nameKey' | 'notes'>;
export type BoardProfile = Omit<ConstraintSchema, keyof SchemaName | 'problem' | 'answer' | 'validation' | 'highlight'>;

/** JSON representation of a native set. Rule IDs refer to the library,
 * never to a particular board or to user-supplied executable functions. */
export interface SchemaSet {
  board: BoardProfile;
  constraints: string[];
  highlights?: string[];
}

export function schemaSet(schema: ConstraintSchema): SchemaSet {
  const { problem, answer, validation, highlight } = schema;
  const board: BoardProfile = {
    grid: schema.grid, gridStyle: schema.gridStyle, frameStyle: schema.frameStyle, lineTarget: schema.lineTarget,
    noAdjacentShade: schema.noAdjacentShade, freeDrawing: schema.freeDrawing, inputModes: schema.inputModes,
    autoModePlay: schema.autoModePlay, autoModeEdit: schema.autoModeEdit,
  };
  return {
    board: structuredClone(Object.fromEntries(Object.entries(board)
      .filter(([, value]) => value !== undefined))) as BoardProfile,
    constraints: [...problem, ...answer, ...validation].map(c => c.id),
    ...(highlight && { highlights: highlight.map(h => h.id) }),
  };
}

export function schemaKey(set: SchemaSet): string {
  return structuralKey({ board: set.board, constraints: [...set.constraints].sort(),
    highlights: [...set.highlights ?? []].sort() });
}

export function editSchemaSet(set: SchemaSet, edit: { add?: string[]; remove?: string[] }): SchemaSet {
  const constraints = new Set(set.constraints);
  for (const id of edit.remove ?? []) {
    if (!constraints.delete(id)) throw Error('Constraint not in set: ' + id);
  }
  for (const id of edit.add ?? []) constraints.add(id);
  return { ...structuredClone(set), constraints: [...constraints] };
}

function resolve<T>(ids: string[], index: ReadonlyMap<string, T>) {
  if (ids.length !== new Set(ids).size) throw Error('Duplicate constraint');
  return ids.map(id => {
    const value = index.get(id);
    if (!value) throw Error('Unknown constraint: ' + id);
    return structuredClone(value);
  });
}

/** Providers are registered once against a structural key. Aliases can
 * inherit exact providers. A modified validation set cannot accidentally
 * invoke the solver, fixtures or codecs of its source preset. */
export class ConstraintLibrary {
  private readonly rules = new Map<string, ConstraintRule>();
  private readonly highlights = new Map<string, HighlightRule>();
  private readonly providers = new Map<string, string>();

  register(schema: ConstraintSchema, provider?: string): SchemaSet {
    const set = schemaSet(schema);
    const all = [...schema.problem, ...schema.answer, ...schema.validation];
    function validate<T extends { id: string }>(items: T[], index: Map<string, T>) {
      if (items.length !== new Set(items.map(item => item.id)).size) throw Error('Duplicate constraint');
      for (const item of items) {
        if (index.has(item.id) && structuralKey(index.get(item.id)) !== structuralKey(item))
          throw Error('Conflicting constraint: ' + item.id);
      }
    }
    for (const scope of ['problem', 'answer', 'validation'] as const) {
      if (schema[scope].some(c => c.scope !== scope)) throw Error('Wrong constraint scope');
    }
    validate(all, this.rules);
    validate(schema.highlight ?? [], this.highlights);
    const key = schemaKey(set);
    if (provider && this.providers.has(key) && this.providers.get(key) !== provider)
      throw Error('Conflicting provider');
    for (const c of all) this.rules.set(c.id, structuredClone(c));
    for (const h of schema.highlight ?? []) this.highlights.set(h.id, structuredClone(h));
    if (provider) this.providers.set(key, provider);
    return set;
  }

  provider(set: SchemaSet) {
    return this.providers.get(schemaKey(set));
  }

  compile(label: SchemaName, set: SchemaSet): ConstraintSchema {
    const items = resolve(set.constraints, this.rules);
    const schema: ConstraintSchema = {
      ...structuredClone(set.board),
      pid: label.pid, name: label.name, nameKey: label.nameKey,
      ...(label.notes && { notes: [...label.notes] }),
      problem: items.filter(c => c.scope === 'problem'),
      answer: items.filter(c => c.scope === 'answer'),
      validation: items.filter(c => c.scope === 'validation'),
      ...(set.highlights && { highlight: resolve(set.highlights, this.highlights) }),
    };
    if (schema.freeDrawing && items.length) throw Error('Drawing mode cannot run validations');
    if (schema.validation.length && !schema.answer.length) throw Error('Missing answer constraint');
    return schema;
  }
}

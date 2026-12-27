/**
 * ConstraintCatalog - Registry of all puzzle constraint schemas
 */

import { ConstraintLibrary, schemaSet, type SchemaName, type SchemaSet } from './ConstraintLibrary';
import type { ConstraintSchema, ConstraintCatalog as IConstraintCatalog } from './types';
import {
  arrowSchemas, numberedLineSchemas, tileSchemas, coloringSchemas, numberEntrySchemas, divisionSchemas, roomLoopSchemas, terrainSchemas,
  kouchokuSchema, slitherlinkSchema,
  mashuSchema,
  akariSchema,
  litsSchema,
  cbananaSchema,
  norinoriSchema,
  nurimisakiSchema,
  yajilinSchema,
  nurikabeSchema,
  heyawakeSchema,
  ayeheyaSchema,
  akichiSchema,
  numlinSchema,
  simpleloopSchema,
  simplegakoSchema,
  nanroSchema,
  paintSchema,
  sudokuSchema,
  kakuroSchema,
  hitoriSchema, hashikakeSchema, shikakuSchema, fillominoSchema, tapaSchema, nonogramSchema,
} from './schemas';

/**
 * Implementation of the constraint catalog
 */
export class ConstraintCatalogImpl implements IConstraintCatalog {
  private readonly library = new ConstraintLibrary();
  private readonly providers = new Map<string, string>();
  // Schema names are exact registry keys, including names such as toString.
  schemas: Record<string, ConstraintSchema> = Object.create(null);

  constructor() {
    const builtins = [
      slitherlinkSchema, kouchokuSchema, mashuSchema, akariSchema, litsSchema, cbananaSchema, norinoriSchema,
      nurimisakiSchema, yajilinSchema, nurikabeSchema, heyawakeSchema, ayeheyaSchema, akichiSchema,
      numlinSchema, simpleloopSchema, simplegakoSchema, nanroSchema, paintSchema, sudokuSchema, kakuroSchema,
      hitoriSchema, hashikakeSchema, shikakuSchema, fillominoSchema, tapaSchema, nonogramSchema,
      ...arrowSchemas, ...numberedLineSchemas, ...tileSchemas, ...coloringSchemas, ...numberEntrySchemas, ...divisionSchemas, ...roomLoopSchemas, ...terrainSchemas,
    ];
    for (const schema of builtins) this.registerSchema(schema, schema.pid);
  }

  registerSchema(schema: ConstraintSchema, provider?: string): void {
    this.registerSet(schema, this.library.register(schema, provider));
  }

  registerSet(label: SchemaName, set: SchemaSet): ConstraintSchema {
    if (this.schemas[label.pid]) throw Error('Duplicate preset: ' + label.pid);
    const schema = this.library.compile(label, set);
    const provider = this.library.provider(set);
    if (provider) this.providers.set(label.pid, provider);
    this.schemas[label.pid] = schema;
    return schema;
  }

  getSet(pid: string): SchemaSet | undefined {
    const schema = this.getSchema(pid);
    return schema && schemaSet(schema);
  }

  /** Only an unchanged set can use its original board adapter. */
  getProvider(pid: string | null): string | undefined {
    return pid === null ? undefined : this.providers.get(pid);
  }

  /**
   * Get schema by puzzle ID
   */
  getSchema(pid: string): ConstraintSchema | undefined {
    return this.schemas[pid];
  }

  /**
   * Get all available puzzle IDs
   */
  getPuzzleIds(): string[] {
    return Object.keys(this.schemas);
  }

  /**
   * Get all schemas
   */
  getAllSchemas(): ConstraintSchema[] {
    return Object.values(this.schemas);
  }

  /**
   * Get schemas grouped by grid type
   */
  getSchemasByGrid(): Record<string, ConstraintSchema[]> {
    const result: Record<string, ConstraintSchema[]> = {};
    for (const schema of this.getAllSchemas()) {
      if (!result[schema.grid]) {
        result[schema.grid] = [];
      }
      result[schema.grid].push(schema);
    }
    return result;
  }
}

/**
 * Singleton instance of the constraint catalog
 */
export const constraintCatalog = new ConstraintCatalogImpl();

/**
 * Helper to get constraint rules by scope
 */
export function getConstraintsByScope(
  schema: ConstraintSchema,
  scope: 'problem' | 'answer' | 'validation'
) {
  switch (scope) {
    case 'problem':
      return schema.problem;
    case 'answer':
      return schema.answer;
    case 'validation':
      return schema.validation;
  }
}

/**
 * Helper to get all validation rules that are on by default
 */
export function getDefaultValidationRules(schema: ConstraintSchema) {
  return schema.validation.filter((rule) => rule.defaultOn !== false);
}

/**
 * Core Validation Types and Functions
 *
 * Plugin-based validator system for puzzle checking.
 * Validators can be registered for each puzzle type (pid).
 */

import type { PuzzleState, GridConfig, LineElement, SymbolElement } from '../../types';
import type { ConstraintSchema, ConstraintRule } from '../types';
import type { GridTopology } from '../../utils/topology';
import { partitionRooms } from '../helpers/rooms';
import { needsRoomMap } from '../helpers/roomPartition';
import { validationQueries } from '../helpers/validationQueries';
import { mergeDirectionalCluesIntoNumbers } from '../../utils/legacyDirectionalClues';

// ========================================
// Types
// ========================================

/**
 * Single validation error
 */
export interface ValidationError {
  /** Rule ID that was violated */
  ruleId: string;
  /** Failcode (pzprjs-style) */
  failcode: string;
  /** i18n key for error message */
  messageKey: string;
  /** Cell/element IDs involved in the error */
  elements?: string[];
}

/**
 * Result of puzzle validation
 */
export interface ValidationResult {
  /** Whether the puzzle is complete and correct */
  complete: boolean;
  /** Whether there are undecided/empty cells */
  undecided: boolean;
  /** List of validation errors */
  errors: ValidationError[];
}

/**
 * Validation context - provides access to puzzle data and helper functions
 */
export interface ValidationContext {
  /** Puzzle state (problem and answer layers) */
  puzzle: PuzzleState;
  /** Grid configuration */
  grid: GridConfig;
  /** Constraint schema */
  schema: ConstraintSchema;
  /** Grid topology (for topology-aware validation) */
  topology: GridTopology | null;
  /** Explicit reference format; a topology miss never falls back to Grid IDs. */
  referenceMode?: 'grid' | 'topology';
  /** Set of enabled rule IDs */
  enabledRules: Set<string>;
  /** List of errors (mutable - validators add to this) */
  errors: ValidationError[];
  /** Helper: Get lines connected to a cell */
  getCellLines: (row: number, col: number) => CellLineInfo;
  /** Helper: Get edge lines (vertex-to-vertex) */
  getEdgeLines: () => Map<string, LineElement>;
  /** Helper: Get symbol at cell */
  getSymbol: (row: number, col: number) => SymbolElement | null;
  /** Helper: Get number at cell (by row/col or by cellId) */
  getNumber: (row: number, col: number) => string | null;
  /** Helper: Get number by cell ID */
  getNumberByCellId: (cellId: string) => string | null;
  /** Helper: Check if cell has surface fill */
  isCellShaded: (row: number, col: number) => boolean;
  /** Helper: Check if a rule is enabled */
  isRuleEnabled: (ruleId: string) => boolean;
  /** Helper: Add an error */
  addError: (ruleId: string, failcode: string, messageKey: string, elements?: string[]) => void;
}

/**
 * Direction type for cell line connections
 */
export type Direction = 'up' | 'down' | 'left' | 'right';

/**
 * Cell line info - describes lines connected to a cell
 */
export interface CellLineInfo {
  /** Number of lines connected */
  count: number;
  /** Set of directions */
  directions: Set<Direction>;
  /** Is straight (horizontal or vertical) */
  isStraight: boolean;
  /** Is curve (turn) */
  isCurve: boolean;
}

/**
 * Result of a single check function
 */
export interface CheckResult {
  /** Whether the check passed */
  ok: boolean;
  /** Required data/geometry cannot be resolved, so no correctness claim is possible. */
  unavailable?: boolean;
  /** Optional tag for multi-failcode rules */
  tag?: string;
  /** Affected element IDs (cells, edges, etc.) */
  elements?: string[];
}

/**
 * Data-driven check function type
 * Returns a CheckResult instead of directly adding errors
 */
export type DataDrivenCheckFn = (ctx: ValidationContext) => CheckResult;

// ========================================
// Check Function Registry
// ========================================

/**
 * Registry of check functions by name
 * Maps pzpr-style check function names to implementations
 */
const checkFunctionRegistry: Map<string, DataDrivenCheckFn> = new Map();

export type Checklist = (ctx: ValidationContext) => Map<string, CheckResult> | null;
const batches = new WeakMap<DataDrivenCheckFn, Checklist>();

/** All enabled checks in a family can use the same calculation. Custom
 * overrides keep their original single-function API and registration order. */
export function registerChecklist(names: string[], evaluate: Checklist) {
  for (const name of names) {
    const check: DataDrivenCheckFn = ctx => evaluate(ctx)?.get(name) ?? { ok: false, unavailable: true };
    batches.set(check, evaluate);
    registerCheckFunction(name, check);
  }
}

/**
 * Register a check function
 */
export function registerCheckFunction(name: string, fn: DataDrivenCheckFn): void {
  checkFunctionRegistry.set(name, fn);
}

/**
 * Get a check function by name
 */
export function getCheckFunction(name: string): DataDrivenCheckFn | undefined {
  return checkFunctionRegistry.get(name);
}

/**
 * Get all registered check function names
 */
export function getRegisteredCheckFunctions(): string[] {
  return Array.from(checkFunctionRegistry.keys());
}

// ========================================
// Data-Driven Validation
// ========================================

/**
 * Map a check result to a failcode using the rule's pzpr configuration
 */
function mapFailcode(rule: ConstraintRule, result: CheckResult): string {
  const failcodes = rule.pzpr?.failcodes;
  if (!failcodes || failcodes.length === 0) {
    return 'unknown';
  }

  // If result has a tag, use it to look up the failcode
  if (result.tag && failcodes.length > 1) {
    // Try to find a matching failcode by tag
    const index = parseInt(result.tag, 10);
    if (!isNaN(index) && index >= 0 && index < failcodes.length) {
      return failcodes[index];
    }
  }

  // Default to first failcode
  return failcodes[0];
}

/**
 * Run data-driven validation using schema's pzpr checklist
 * This is the new approach that uses registered check functions
 */
export function runDataDrivenValidation(
  puzzle: PuzzleState,
  grid: GridConfig,
  schema: ConstraintSchema,
  validationOverrides: Record<string, boolean> = {},
  topology: GridTopology | null = null,
  referenceMode: 'grid' | 'topology' = topology ? 'topology' : 'grid'
): ValidationResult {
  const errors: ValidationError[] = [];
  let unavailable = false;
  const normalizedPuzzle = mergeDirectionalCluesIntoNumbers(puzzle);

  if (needsRoomMap(schema) && !partitionRooms({ puzzle: normalizedPuzzle, grid, topology, referenceMode })) {
    return { complete: false, undecided: true,
      errors: [{ ruleId: schema.pid, failcode: 'unavailable', messageKey: 'validation.unavailable' }] };
  }

  // Build set of enabled rules
  const enabledRules = new Set<string>();
  for (const rule of schema.validation) {
    const isEnabled = validationOverrides[rule.id] ?? rule.defaultOn ?? true;
    if (isEnabled) {
      enabledRules.add(rule.id);
    }
  }

  // Create validation context
  const queries = validationQueries({ puzzle: normalizedPuzzle, grid, topology, referenceMode });
  const ctx: ValidationContext = {
    puzzle: normalizedPuzzle,
    grid,
    schema,
    topology,
    referenceMode,
    enabledRules,
    errors,
    ...queries.methods,
    isRuleEnabled: (ruleId: string) => enabledRules.has(ruleId),
    addError: (ruleId: string, failcode: string, messageKey: string, elements?: string[]) => {
      errors.push({ ruleId, failcode, messageKey, elements });
    },
  };

  // Scope shared results to this invocation. Calling a registered function
  // directly, including after a board edit, always gets a fresh result.
  const reports = new Map<Checklist, ReturnType<Checklist>>();
  function run(fn: DataDrivenCheckFn, name: string): CheckResult {
    const evaluate = batches.get(fn);
    if (!evaluate) return fn(ctx);
    if (!reports.has(evaluate)) reports.set(evaluate, evaluate(ctx));
    return reports.get(evaluate)?.get(name) ?? { ok: false, unavailable: true };
  }

  // Run checks in order defined by schema's validation rules
  for (const rule of schema.validation) {
    if (!enabledRules.has(rule.id)) continue;

    const checklist = rule.pzpr?.checklist ?? [];
    for (const checkName of checklist) {
      const checkFn = getCheckFunction(checkName);
      if (!checkFn) {
        unavailable = true;
        errors.push({ ruleId: rule.id, failcode: 'unavailable', messageKey: 'validation.unavailable' });
        console.warn(`[runDataDrivenValidation] Check function not found: ${checkName}`);
        continue;
      }

      queries.beginCheck();
      const result = run(checkFn, checkName);
      if (result.unavailable || queries.unresolved()) {
        unavailable = true;
        errors.push({ ruleId: rule.id, failcode: 'unavailable', messageKey: 'validation.unavailable', elements: result.elements });
      } else if (!result.ok) {
        const failcode = mapFailcode(rule, result);
        errors.push({
          ruleId: rule.id,
          failcode,
          messageKey: `validation.${schema.pid}.${failcode}`,
          elements: result.elements,
        });
      }
    }
  }

  // Determine overall status
  const hasElements = (record?: Record<string, unknown>) =>
    Boolean(record && Object.keys(record).length > 0);
  const hasAnswerElements =
    hasElements(normalizedPuzzle.answer.lines) ||
    hasElements(normalizedPuzzle.answer.surfaces) ||
    hasElements(normalizedPuzzle.answer.numbers) ||
    hasElements(normalizedPuzzle.answer.symbols) ||
    hasElements(normalizedPuzzle.answer.cages) ||
    hasElements(normalizedPuzzle.answer.specials) ||
    hasElements(normalizedPuzzle.answer.boxLines) ||
    hasElements(normalizedPuzzle.answer.lineGroups) ||
    Boolean(
      normalizedPuzzle.multicolorSurfaces &&
        Object.values(normalizedPuzzle.multicolorSurfaces).some((surface) => surface.layer === 'answer')
    );

  // A complete partition can be a single room with no internal walls.
  // Only a full set of checks can certify an empty answer.
  // A file of ants or boxes can be correct without any movement.
  // A piece list can already be satisfied by printed squares. An
  // Evolmino board with no arrows must still start out undecided.
  const fixedPieces = (schema.pid === 'statuepark' || schema.pid === 'battleship' ||
    schema.pid === 'evolmino' && hasElements(normalizedPuzzle.problem.lines)) &&
    hasElements(normalizedPuzzle.problem.symbols);
  const emptyAllowed = (fixedPieces || schema.problem.some(rule => rule.input?.division) ||
    (schema.pid === 'armyants' || schema.pid === 'hebiichigo' || schema.pid === 'yajisoko') && hasElements(normalizedPuzzle.problem.numbers)) &&
    enabledRules.size > 0 && enabledRules.size === schema.validation.length;
  const complete = errors.length === 0 && (hasAnswerElements || emptyAllowed);
  const undecided = unavailable || !hasAnswerElements && !complete;

  return { complete, undecided, errors };
}

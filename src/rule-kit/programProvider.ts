import type { InstalledProgram, RuleRuntime } from './runtime.js';
import type { ConstraintSchema } from '../constraints/types.js';
import { structuralKey } from './sets.js';

/** The host resolves these opaque references through its own board APIs.
 * The rule library does not bring a store, renderer or worker into this entry point. */
export interface ProgramCheckBoard {
  readonly grid: object;
  readonly topology: object | null;
  readonly useTopology: boolean;
  readonly puzzle: Readonly<{ problem: object; answer: object }>;
  readonly currentSchemaId: string | null;
  readonly workspaceGeometry?: string;
  readonly workspaceHexRooms?: true;
}

interface CheckCell {
  readonly id: string;
  readonly row: number;
  readonly col: number;
  readonly neighbors: readonly string[];
}

interface CheckEdge {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly cells: readonly string[];
}

interface CheckWall {
  id: string;
  edgeId: string;
  from: string;
  to: string;
  fromType: 'vertex';
  toType: 'vertex';
  layer: 'problem';
  lineTarget: 'edge' | 'wall';
  style: 'solid';
  thickness: 'normal' | 'thick';
  color: string;
}

/** Logical positions and actual incidence for this request only. */
export interface ProgramReferences {
  readonly referenceMode: 'grid' | 'topology';
  readonly lattice: {
    readonly w: number;
    readonly h: number;
    readonly top: number;
    readonly left: number;
    readonly cells: ReadonlyMap<string, CheckCell>;
    readonly excluded: ReadonlySet<string>;
    readonly rows: readonly (readonly string[])[];
    cell(row: number, col: number): CheckCell | undefined;
  };
  vertexRows(): readonly (readonly string[])[];
  roomEdges(): {
    readonly edges: ReadonlyMap<string, CheckEdge>;
    resolveLines(lines: CheckWall[]): readonly (readonly CheckEdge[])[] | null;
  } | null;
  linkEdges(): ReadonlyMap<string, CheckEdge> | null;
}

export type ProgramVerdict =
  | 'clear' | 'violation'
  | 'possible' | 'impossible'
  | 'correct' | 'incorrect';

export interface ProgramCheckRequest {
  readonly program: InstalledProgram;
  /** Original references in the current board's own reference mode. */
  readonly board: ProgramCheckBoard;
  readonly op: 'check' | 'judge';
  readonly signal: AbortSignal;
  /** Only available during this check. Nonrectangular boards return null. */
  references(): ProgramReferences | null;
}

/** Only a completion proof may report possible or impossible. A partial
 * rule check can report clear without having found any solution. */
export type ProgramChecker = (input: ProgramCheckRequest) => ProgramVerdict | Promise<ProgramVerdict>;

export type ProgramExamples = (signal: AbortSignal) => Uint8Array | Promise<Uint8Array>;

type Binding = {
  runtime: RuleRuntime;
  key: string;
  checker: ProgramChecker;
  readExamples?: ProgramExamples;
  plan: InstalledProgram['board'];
  inputs: InstalledProgram['inputs'];
};

// Bind the actual installation, never a name, record ID or serialized field.
// A saved file, another runtime and a variant cannot install or inherit code.
const installed = new WeakMap<InstalledProgram, Binding>();

// A verified numbered example has its own sample and board plan. Keep
// its installation by identity, outside all serializable program data.
const examples = new WeakMap<InstalledProgram, {
  source: InstalledProgram;
  board: InstalledProgram['board'];
  digest: string;
}>();

/** Internal to the numbered example reader after file and plan validation. */
export function numberedProgram(source: InstalledProgram, board: NonNullable<InstalledProgram['board']>, digest: string) {
  const example = { ...source, board };
  examples.set(example, { source, board, digest });
  return example;
}

function currentExample(program: InstalledProgram) {
  const example = examples.get(program);
  if (!example) return true;
  const { source, board, digest } = example;
  return !program.branch && !program.collection && program.board === board &&
    program.doc === source.doc && program.constraints === source.constraints && program.inputs === source.inputs &&
    program.exampleDigest === digest && source.exampleDigest === digest;
}

export function hasProgramCheck(program: InstalledProgram) {
  return currentExample(program) && installed.has(examples.get(program)?.source ?? program);
}

function programKey({ doc, constraints, exampleDigest }: InstalledProgram) {
  return structuralKey([doc.key, doc.id, constraints, exampleDigest ?? null]);
}

function matches(program: InstalledProgram, binding: Binding) {
  return !program.branch && program.board === binding.plan && program.inputs === binding.inputs &&
    binding.runtime.programs.includes(program) && binding.runtime.index.resolve(program.constraints) === program &&
    programKey(program) === binding.key;
}

/** Register before mounting the program editor. Release when unmounting
 * the installation. A stale release handle cannot remove a later binding. */
export function bindProgramCheck(runtime: RuleRuntime, program: InstalledProgram, checker: ProgramChecker,
  readExamples?: ProgramExamples) {
  const binding = { runtime, checker, readExamples, key: programKey(program), plan: program.board, inputs: program.inputs };
  if (typeof checker !== 'function' || (readExamples !== undefined && typeof readExamples !== 'function') ||
      !matches(program, binding))
    throw Error('Unrecognized program');
  if (installed.has(program)) throw Error('Program already has a checker');
  installed.set(program, binding);
  return () => {
    if (installed.get(program) === binding) installed.delete(program);
  };
}

/** A trusted installation may already have the complete file. Keep the
 * digest and board validation in the same reader as ordinary examples. */
export function installedExamples(program: InstalledProgram, signal: AbortSignal) {
  const binding = installed.get(program);
  if (!binding?.readExamples) return;
  const current = () => {
    signal.throwIfAborted();
    if (installed.get(program) !== binding || !matches(program, binding))
      throw Error('Inactive program examples');
  };
  current();
  const bytes = Promise.resolve(binding.readExamples(signal)).then(value => {
    current();
    if (!ArrayBuffer.isView(value) || Object.prototype.toString.call(value) !== '[object Uint8Array]' ||
        value.byteLength > 2_000_000)
      throw Error('Invalid example file');
    return new Uint8Array(value).buffer;
  });
  return { bytes, current };
}

/** No provider is the only case that selects the default worker. A bad
 * reply, an abort or a changed installation must not start another check. */
export function installedCheck(program: InstalledProgram, board: ProgramCheckBoard,
  op: ProgramCheckRequest['op'], signal: AbortSignal, read: ProgramCheckRequest['references']): Promise<ProgramVerdict> | undefined {
  const source = examples.get(program)?.source ?? program;
  const binding = installed.get(source);
  if (!binding) return;
  const current = () => !signal.aborted && installed.get(source) === binding &&
    currentExample(program) && matches(source, binding);
  if (!current() || board.currentSchemaId !== null) throw Error('Inactive program check');
  return checkedBoard(board, op, signal, read, current,
    request => binding.checker(Object.freeze({ ...request, program: source })));
}

type BoardRequest = Omit<ProgramCheckRequest, 'program'>;
export type PresetCheckRequest = BoardRequest & { readonly schema: ConstraintSchema };
export type PresetChecker = (input: PresetCheckRequest) => ProgramVerdict | Promise<ProgramVerdict>;
type PresetBinding = { key: string; checker: PresetChecker };

// A preset can be shared across catalog views. Its checker belongs only
// to the view that opted in, and never to an ID from a saved file.
const presets = new WeakMap<RuleRuntime, WeakMap<ConstraintSchema, PresetBinding>>();

export function bindPresetCheck(runtime: RuleRuntime, schema: ConstraintSchema, checker: PresetChecker) {
  if (!schema?.pid || schema.freeDrawing || !schema.validation?.length || typeof checker !== 'function')
    throw Error('Unrecognized preset');
  const table = presets.get(runtime) ?? new WeakMap<ConstraintSchema, PresetBinding>();
  if (table.has(schema)) throw Error('Preset already has a checker');
  const binding = { key: structuralKey(schema), checker };
  table.set(schema, binding);
  presets.set(runtime, table);
  return () => {
    if (table.get(schema) === binding) table.delete(schema);
  };
}

export function hasPresetCheck(runtime: RuleRuntime, schema: ConstraintSchema) {
  return presets.get(runtime)?.has(schema) === true;
}

export function installedPresetCheck(runtime: RuleRuntime, schema: ConstraintSchema, board: ProgramCheckBoard,
  op: BoardRequest['op'], signal: AbortSignal, read: BoardRequest['references']) {
  const binding = presets.get(runtime)?.get(schema);
  const current = () => !!binding && !signal.aborted && presets.get(runtime)?.get(schema) === binding &&
    schema.pid === board.currentSchemaId && structuralKey(schema) === binding.key;
  if (!binding || !current()) throw Error('Inactive preset check');
  return checkedBoard(board, op, signal, read, current,
    request => binding.checker(Object.freeze({ ...request, schema })));
}

function checkedBoard(board: ProgramCheckBoard, op: BoardRequest['op'], signal: AbortSignal,
  read: BoardRequest['references'], current: () => boolean, check: (request: BoardRequest) => ReturnType<ProgramChecker>) {
  // Do not expose store actions to a service that only needs board data.
  const { grid, puzzle, topology, useTopology, currentSchemaId, workspaceGeometry, workspaceHexRooms } = board;
  const snapshot = Object.freeze({ grid, puzzle, topology, useTopology, currentSchemaId, workspaceGeometry, workspaceHexRooms });
  let active = true;
  const references = () => {
    if (!active || !current()) throw Error('Stale program check');
    return read();
  };
  const request = { board: snapshot, op, signal, references };
  return invoke();

  async function invoke() {
    let verdict: ProgramVerdict;
    try { verdict = await check(request); }
    finally { active = false; }
    if (!current()) throw Error('Stale program check');
    if (op === 'judge' ? verdict === 'correct' || verdict === 'incorrect' :
      verdict === 'clear' || verdict === 'violation' || verdict === 'possible' || verdict === 'impossible')
      return verdict;
    throw Error('Invalid program verdict');
  }
}

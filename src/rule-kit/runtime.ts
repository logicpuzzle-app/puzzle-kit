import { acceptedBoard, initialLayers, installedInputs, sampleData, type InputModule } from './shared/profile.js';
import { boardPlan, relationEditor, boardForRelation, type ProgramBoardPlan } from './boardPlan.js';
import { refersToRule, ruleKeys } from './identity.js';
import { readBranchExamples, type BranchExample } from './branchExamples.js';
import { readVariantTrees, type VariantTree } from './variants.js';
import { parseRuleCatalog, type RuleDocument, type RuleRefs } from './catalog.js';
import { createRuleAdapters, resolveRule, type RuleAdapters, type RuleHost } from './bindings.js';
import { ConstraintIndex, readConstraints, structuralKey, type Constraint, type NamedConstraintSet } from './sets.js';

export const runtimePath = '/rule-engine/kit/index.html';
const runtimeFiles = { engine: runtimePath, tapa: '/rule-tapa/kit/index.html' } as const;
export type RuntimeFamily = keyof typeof runtimeFiles;

export function runtimeFamily(cs: readonly Constraint[]): RuntimeFamily {
  return cs.some(c => c.type === 'rule' && c.rule.type === 'tapaBoard') ? 'tapa' : 'engine';
}
export function runtimePathFor(cs: readonly Constraint[]) {
  return runtimeFiles[runtimeFamily(cs)];
}

export interface CollectionEntry {
  no: number;
  category: string;
  author: string;
  recordId?: string;
  examplesFile?: { key: string; sha256: string };
}

export interface InstalledProgram extends NamedConstraintSet {
  examples: { base: number; variants: number };
  doc: RuleDocument;
  collection?: CollectionEntry;
  /** Display-only information from the installed editor, outside the program signature. */
  editorTopology?: string;
  board?: ProgramBoardPlan;
  inputs?: InputModule;
  /** Digest of the base example file supplied by this installation. */
  exampleDigest?: string;
  branchExamples?: readonly BranchExample[];
  branch?: BranchExample;
  /** A former operator published by this installation for the same inputs and outputs. */
  previous?: { operator: string; constraints: Constraint[] };
}
export interface RuleRuntime {
  variantTrees: VariantTree[];
  programs: InstalledProgram[];
  index: ConstraintIndex<InstalledProgram>;
  adapters: RuleAdapters;
}

/** Only the same-origin installation is a source of executable adapters.
 * A catalog selected through the file picker is always treated as user data. */
export function readRuleRuntime(input: unknown, host: RuleHost, family: RuntimeFamily = 'engine', inputs?: InputModule): RuleRuntime {
  const data = input as Record<string, unknown> | undefined;
  if (data?.format !== 'puzzle-engine/rule-kit' || data.version !== 1 ||
      !Array.isArray(data.records) || !data.records.length) throw Error('Invalid rule data (runtime)');
  if ((data.family ?? 'engine') !== family) throw Error('Invalid rule data (runtime.family)');
  const records = data.records;
  const docs = parseRuleCatalog(records);
  const collection = new Map<string, CollectionEntry>();
  if (family === 'tapa') {
    if (!Array.isArray(data.collection) || data.collection.length !== docs.length)
      throw Error('Invalid rule data (runtime.collection)');
    const numbers = new Set<number>();
    const fileKeys = new Set<string>();
    for (const item of data.collection) {
      if (!item || typeof item.id !== 'string' || collection.has(item.id) ||
          !Number.isSafeInteger(item.no) || item.no < 0 || numbers.has(item.no) ||
          typeof item.author !== 'string' || typeof item.category !== 'string' || !/^[a-z]+$/.test(item.category) ||
          (item.recordId !== undefined && (typeof item.recordId !== 'string' || !/^rule-\d{4}$/.test(item.recordId))))
        throw Error('Invalid rule data (runtime.entry)');
      numbers.add(item.no);
      const file = item.examplesFile;
      if (file !== undefined) {
        if (!file || typeof file.key !== 'string' || !/^[a-z0-9_-]+$/.test(file.key) || fileKeys.has(file.key) ||
            typeof file.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(file.sha256))
          throw Error('Invalid rule data (runtime.examplesFile)');
        fileKeys.add(file.key);
      }
      collection.set(item.id, { no: item.no, category: item.category, author: item.author, recordId: item.recordId,
        examplesFile: file && { key: file.key, sha256: file.sha256 } });
    }
    // Exports predating file checks have no entries. A partial index is never a legacy export.
    if (fileKeys.size && fileKeys.size !== collection.size) throw Error('Invalid rule data (runtime.exampleFiles)');
  }
  const trees = readVariantTrees(data.variantTrees ?? []);
  let total = 0;
  const programs = docs.map((doc, index) => {
    const constraints = doc.solver?.constraints;
    if (!constraints || !doc.examples || !doc.id || doc.record || doc.variants.length || doc.puzzleSpecific)
      throw Error('Invalid rule data (runtime.program)');
    if (runtimeFamily(constraints) !== family || family === 'tapa' && !collection.has(doc.id))
      throw Error('Invalid rule data (runtime.provider)');
    // parseRuleCatalog validates these exact records without reordering them.
    // Never read a board preview from a file selected in the database view.
    const preview = family === 'engine' && doc.examples.base > 0 ? records[index].boardSample : undefined;
    let board = doc.source === 'elements' ? boardPlan(constraints, preview) : undefined;
    if (doc.source === 'native' && preview) {
      const candidate = boardForRelation(constraints, preview);
      if (candidate?.sample && candidate.relation &&
          structuralKey(records[index].player) === structuralKey({ layers: candidate.shared?.layers ?? [candidate.answer === 'path' ? candidate.path :
            candidate.answer === 'number' || candidate.answer === 'arrows' ? 'value' : 'shade'] }) &&
          structuralKey(records[index].editor) === structuralKey(relationEditor(candidate.relation))) {
        if (!candidate.shared) board = candidate;
        else if (candidate.shared.genre === doc.id && installedInputs(inputs, data.inputs)) {
          try {
            const sample = acceptedBoard(inputs, candidate.shared, sampleData(candidate.sample));
            initialLayers(inputs, candidate.shared, sample);
            board = candidate;
          } catch {
            // Keep this program in its original workspace if its preview is incompatible.
          }
        }
      }
    }
    const operator: unknown = records[index].legacyOperator;
    let previous: InstalledProgram['previous'];
    if (operator !== undefined) {
      if (family !== 'engine' || doc.source !== 'elements' || doc.id === 'custom' || typeof operator !== 'string')
        throw Error('Invalid rule data (runtime.legacyOperator)');
      previous = { operator, constraints: readConstraints([
        ...constraints.filter(c => c.type === 'tool' || c.type === 'output'),
        { type: 'relation', operator },
      ]) };
    }
    const topology: unknown = records[index].editor?.profile?.topology;
    const editorTopology = typeof topology === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(topology) ? topology : undefined;
    // A preset owns only the base constraints. Its variants still need a
    // verified editor and output profile, but must not replace its own board.
    const baseBoard = board?.relation && resolveRule(doc, host) ? undefined : board;
    const digest: unknown = records[index].exampleDigest;
    const exampleDigest = family === 'engine' && baseBoard?.sample && doc.examples.base > 1 &&
      typeof digest === 'string' && /^[a-f0-9]{64}$/.test(digest) ? digest : undefined;
    const program: InstalledProgram = { name: doc.name, constraints, examples: doc.examples, doc, collection: collection.get(doc.id),
      board: baseBoard, ...(baseBoard?.shared && { inputs }), previous, editorTopology, exampleDigest };
    if (family === 'engine' && records[index].variantSamples) {
      const examples = readBranchExamples({ ...program, board }, trees, records[index].variantSamples);
      if (examples.length) program.branchExamples = examples;
    }
    total += doc.examples.base + doc.examples.variants;
    return program;
  });
  if (total !== data.examples) throw Error('Invalid rule data (runtime.count)');
  for (const tree of trees) for (const node of tree.nodes) {
    if (!node.target) continue;
    const preset = programs.find(p => refersToRule(p.doc, node.target));
    if (!preset || node.examples?.some(n => n > preset.examples.base + preset.examples.variants))
      throw Error('Invalid rule data (runtime.variant)');
  }
  return createRuntime(programs, host, trees);
}

function createRuntime(programs: InstalledProgram[], host: RuleHost, variantTrees: VariantTree[]): RuleRuntime {
  const index = new ConstraintIndex<InstalledProgram>();
  const names = new Set<string>();
  const operators = new Set(programs.flatMap(p => p.constraints.flatMap(c => c.type === 'relation' ? [c.operator] : [])));
  for (const program of programs) {
    for (const key of ruleKeys(program.doc)) {
      if (names.has(key)) throw Error('Invalid rule data (runtime.key)');
      names.add(key);
    }
    index.register(program.constraints, program);
    if (program.previous) {
      const { operator, constraints } = program.previous;
      if (operators.has(operator)) throw Error('Invalid rule data (runtime.legacyOperator)');
      operators.add(operator);
      index.register(constraints, program);
    }
  }
  return { programs, variantTrees, index, adapters: createRuleAdapters(programs.map(p => p.doc), host) };
}

export function combineRuleRuntimes(parts: RuleRuntime[], host: RuleHost): RuleRuntime {
  return parts.length === 1 ? parts[0] : createRuntime(parts.flatMap(r => r.programs), host, readVariantTrees(parts.flatMap(r => r.variantTrees)));
}

export type BoardStage = 'problem' | 'answer' | 'evaluation';
export interface RuntimeDraft {
  puzzle: Record<string, unknown>;
  answer?: unknown;
  mode: BoardStage;
}
export interface ProgramInfo {
  id: string;
  tools: string[];
  layers: string[];
  composite: boolean;
  document: { ja: string[]; en: string[]; refs: RuleRefs };
  count: number;
  baseCount: number;
  sample: RuntimeDraft['puzzle'] | null;
}
export type AnalysisRequest = {
  op: 'analyze' | 'check' | 'judge';
  constraints: Constraint[];
  puzzle: RuntimeDraft['puzzle'];
  state?: Record<string, (number | null)[]>;
};
export interface RuleWorkbench {
  version: 1;
  describe(constraints: Constraint[]): Promise<ProgramInfo>;
  mount(options: NamedConstraintSet & Partial<RuntimeDraft> & { example?: number }): Promise<ProgramInfo>;
  invoke(request: AnalysisRequest): Promise<{
    status?: 'unique' | 'none' | 'multiple'; facts?: AnalysisRequest['state']; ok?: boolean; solved?: boolean;
  }>;
  snapshot(): RuntimeDraft | undefined;
  dispose(): void;
}

export function workbenchFor(frame: HTMLIFrameElement, cs: readonly Constraint[] = []): RuleWorkbench {
  const view = frame.contentWindow as (Window & { ruleKit?: RuleWorkbench }) | null;
  if (!view || view.location.origin !== location.origin || view.location.pathname !== runtimePathFor(cs) ||
      view.ruleKit?.version !== 1) throw Error('Invalid rule workbench');
  return view.ruleKit;
}

import { parseRuleCatalog, type RuleDocument, type RuleRefs } from './catalog.js';
import { createRuleAdapters, type RuleAdapters, type RuleHost } from './bindings.js';
import { ConstraintIndex, type Constraint, type NamedConstraintSet } from './sets.js';

export const runtimePath = '/rule-engine/kit/index.html';

export interface InstalledProgram extends NamedConstraintSet {
  examples: { base: number; variants: number };
  doc: RuleDocument;
}
export interface RuleRuntime {
  programs: InstalledProgram[];
  index: ConstraintIndex<InstalledProgram>;
  adapters: RuleAdapters;
}

/** Only the same-origin installation is a source of executable adapters.
 * A catalog selected through the file picker is always treated as user data. */
export function readRuleRuntime(input: unknown, host: RuleHost): RuleRuntime {
  const data = input as Record<string, unknown> | undefined;
  if (data?.format !== 'puzzle-engine/rule-kit' || data.version !== 1 ||
      !Array.isArray(data.records) || !data.records.length) throw Error('Invalid rule data (runtime)');
  const docs = parseRuleCatalog(data.records);
  const index = new ConstraintIndex<InstalledProgram>();
  let total = 0;
  const programs = docs.map(doc => {
    const constraints = doc.solver?.constraints;
    if (!constraints || !doc.examples || !doc.id || doc.record || doc.variants.length || doc.puzzleSpecific)
      throw Error('Invalid rule data (runtime.program)');
    const program = { name: doc.name, constraints, examples: doc.examples, doc };
    index.register(constraints, program);
    total += doc.examples.base + doc.examples.variants;
    return program;
  });
  if (total !== data.examples) throw Error('Invalid rule data (runtime.count)');
  return { programs, index, adapters: createRuleAdapters(docs, host) };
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

export function workbenchFor(frame: HTMLIFrameElement): RuleWorkbench {
  const view = frame.contentWindow as (Window & { ruleKit?: RuleWorkbench }) | null;
  if (!view || view.location.origin !== location.origin || view.location.pathname !== runtimePath ||
      view.ruleKit?.version !== 1) throw Error('Invalid rule workbench');
  return view.ruleKit;
}

import conditions from './branchConditions.json' with { type: 'json' };
import { boardPlan, shadingRelationPlan, type CellSample } from './boardPlan.js';
import type { RuleDocument } from './catalog.js';
import { refersToRule } from './identity.js';
import type { InstalledProgram } from './runtime.js';
import { constraintSetKey, structuralKey, type Constraint } from './sets.js';
import type { RuleVariant, VariantTree } from './variants.js';

// A type query keeps the generated declaration independent of a runtime
// JSON import, which would lose its import attributes during declaration emit.
type Condition = keyof typeof import('./branchConditions.json');

export interface BranchExample {
  readonly condition: Condition;
  readonly number: number;
  readonly node: RuleVariant;
  readonly sample: CellSample;
  readonly signature: string;
  readonly text: Pick<RuleDocument, 'ja' | 'en'>;
}

function known(value: unknown): value is Condition {
  return typeof value === 'string' && Object.hasOwn(conditions, value);
}

function signatureFor(constraints: readonly Constraint[], branch: Omit<BranchExample, 'signature'>) {
  return structuralKey([constraintSetKey(constraints), branch.condition, branch.node.id, branch.number, branch.sample]);
}

// Providers reuse a variant key for different relations. Bind the full
// reading to the installed operator, never to a translated name or node ID.
function relationReading(condition: Condition, operator: string) {
  const clause = conditions[condition];
  if ('readings' in clause) return clause.readings.find(r => r.operator === operator);
}

function ruleText(doc: RuleDocument, condition: Condition) {
  const clause = conditions[condition];
  if ('readings' in clause) {
    const relation = doc.solver?.constraints?.find(c => c.type === 'relation');
    const reading = relation && relationReading(condition, relation.operator);
    // One provider sentence can combine the base reading with other
    // conditions. Appending a change would leave contradictory rules.
    if (reading) return { ja: reading.ja.slice(), en: reading.en.slice() };
    return;
  }
  const matches = doc.elements.filter(e => e.group === 'rules' && typeof e.value !== 'string' && e.value.type === clause.rule);
  if (matches.length !== 1 || !doc.ja.length || doc.en.length !== doc.ja.length) return;
  const [element] = matches;
  const text = { ja: doc.ja.slice(), en: doc.en.slice() };
  if (clause.replace) {
    // Follow the supplied rule reference. A mixed sentence cannot safely
    // be overwritten, and English and Japanese must cover the same item.
    if (typeof element.value === 'string' || element.value.neighbors !== 'eight' || element.numbers.length !== 1) return;
    const at = element.numbers[0] - 1;
    const refs = doc.itemRefs[at];
    if (at < 0 || at >= text.ja.length || refs?.length !== 1 || refs[0] !== element.ref) return;
    text.ja[at] = clause.ja;
    text.en[at] = clause.en;
  } else {
    text.ja.push(clause.ja);
    text.en.push(clause.en);
  }
  return text;
}

/** Only called for the installed runtime, never for a catalog or a draft
 * imported from a file. Invalid optional previews leave the original route. */
export function readBranchExamples(program: InstalledProgram, trees: VariantTree[], input: unknown): BranchExample[] {
  if (!program.board || !Array.isArray(input) || !input.length || input.length > program.examples.variants) return [];
  const { doc, examples, constraints } = program;
  const nodes = trees.find(t => t.root === doc.key)?.nodes.filter(n => refersToRule(doc, n.target) && !n.constraints);
  if (!nodes?.length) return [];
  const found: BranchExample[] = [];
  const used = new Set<number>();
  for (const item of input) {
    if (!item || typeof item !== 'object' || Array.isArray(item) ||
        Object.keys(item).some(k => !['nodeId', 'number', 'condition', 'sample'].includes(k))) return [];
    const { number, condition } = item;
    if (!Number.isSafeInteger(number) || number <= examples.base || number > examples.base + examples.variants ||
        used.has(number) || !known(condition)) return [];
    used.add(number);
    const matches = nodes.filter(n => n.examples?.includes(number));
    if (matches.length !== 1 || !constraints.some(c => c.type === 'output' && c.layer === conditions[condition].layer)) return [];
    const [node] = matches;
    if (node.id !== item.nodeId) return [];
    const plan = program.board.relation ? shadingRelationPlan(constraints, item.sample, condition) :
      boardPlan(constraints, item.sample);
    const sample = plan?.sample;
    const text = ruleText(doc, condition);
    if (!sample || !text || found.some(entry => entry.node === node && entry.condition !== condition)) return [];
    const branch = { condition, number, node, sample, text };
    found.push(Object.freeze({ ...branch, signature: signatureFor(constraints, branch) }));
  }
  return found;
}

export function branchProgram(program: InstalledProgram, node: RuleVariant, number: number): InstalledProgram | undefined {
  const branch = program.branchExamples?.find(e => e.number === number && structuralKey(node) === structuralKey(e.node));
  if (!branch || !program.board || branch.signature !== signatureFor(program.constraints, branch)) return;
  const board = program.board.relation ? shadingRelationPlan(program.constraints, branch.sample, branch.condition) :
    { ...program.board, sample: branch.sample };
  if (board?.sample) return { ...program, branch, board };
}

export function branchTitle(branch: BranchExample, english: boolean) {
  return (english ? conditions[branch.condition].enName : branch.node.name) + ' #' + branch.number;
}

export type ProgramSource = readonly Constraint[] | Pick<InstalledProgram, 'constraints' | 'branch' | 'board'>;

export function programInput(source: ProgramSource) {
  if (!('constraints' in source)) return { constraints: source };
  const { constraints, branch, board } = source;
  if (branch && (!known(branch.condition) || branch.signature !== signatureFor(constraints, branch)))
    throw Error('Incompatible variant conditions');
  if (board?.relation) {
    const relationPlan = shadingRelationPlan(constraints, undefined, branch?.condition);
    if (!relationPlan || structuralKey(relationPlan) !== structuralKey({ ...board, sample: undefined }) ||
        (branch && !relationReading(branch.condition, board.relation))) throw Error('Incompatible board relation');
    return { constraints, relationPlan, variants: branch ? [branch.condition] : undefined };
  }
  if (!branch) return { constraints };
  if ('readings' in conditions[branch.condition]) throw Error('Missing board relation');
  return { constraints, variants: [branch.condition] };
}

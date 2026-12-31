import { acceptedBoard } from './shared/profile';
import { boardPlan, boardForRelation } from './boardPlan';
import { verifyExampleFile } from './exampleData';
import { numberedProgram } from './programProvider';
import type { InstalledProgram } from './runtime';
import { constraintSetKey, readConstraints, structuralKey } from './sets';

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

function sameFields(value: unknown, fields: string[] | undefined) {
  return !!fields && Array.isArray(value) && value.every(s => typeof s === 'string') &&
    structuralKey([...value].sort()) === structuralKey([...fields].sort());
}

function matchesCombination(program: InstalledProgram, ruleSet: unknown) {
  const { doc } = program;
  if (doc.source !== 'elements' || !doc.recordId || !object(ruleSet)) return false;
  return structuralKey(ruleSet) === structuralKey({
    tools: doc.editor?.tools,
    actions: doc.elements.filter(e => e.group === 'actions').map(e => e.value),
    rules: doc.elements.filter(e => e.group === 'rules').map(e => e.value),
  });
}

/** Only the installed engine can select a data file. A catalog may use a
 * different name and ID even for a matching program. */
function installedSeries(program: InstalledProgram, description: unknown) {
  const { collection, branch, constraints, doc } = program;
  if (branch || collection || !object(description) ||
      'error' in description || description.composite !== false ||
      typeof description.id !== 'string' || description.id !== doc.id ||
      !/^[a-z0-9][a-z0-9-]*$/.test(description.id) ||
      !sameFields(description.tools, doc.editor?.tools) || !sameFields(description.layers, doc.player?.layers) ||
      constraintSetKey(readConstraints(description.constraints)) !== constraintSetKey(constraints))
    throw Error('Incompatible example data');
  return { id: description.id, ruleSet: description.ruleSet };
}

/** Branch previews are installed even when a preset owns the base board. */
export function engineVariantFile(program: InstalledProgram, description: unknown) {
  const { id } = installedSeries(program, description);
  if (!program.branchExamples?.length || id === 'custom') throw Error('Incompatible variant data');
  return '/rule-engine/data/variants/' + id + '.json';
}

export function engineExampleFile(program: InstalledProgram, description: unknown) {
  const { board, exampleDigest } = program;
  if (!board?.sample || !exampleDigest) throw Error('Incompatible example data');
  const { id, ruleSet } = installedSeries(program, description);
  if (id === 'custom') {
    if (!matchesCombination(program, ruleSet) || !/^[a-f0-9]{64}$/.test(exampleDigest))
      throw Error('Incompatible example collection');
    return '/rule-engine/data/kit/' + exampleDigest + '.json';
  }
  return '/rule-engine/data/' + id + '.json';
}

export async function engineExample(program: InstalledProgram, number: number, bytes: ArrayBuffer) {
  const { board, constraints, doc, examples } = program;
  if (!Number.isSafeInteger(number) || number < 1 || number > examples.base) throw Error('Missing program example');
  if (!board?.sample || !program.exampleDigest) throw Error('Mismatched example file');
  const file = bytes.slice(0), digest = program.exampleDigest;
  await verifyExampleFile(file, digest);
  let data: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(file));
  if (doc.id === 'custom') {
    if (!object(data) || Object.keys(data).length !== 3 || data.recordId !== doc.recordId ||
        !matchesCombination(program, data.ruleSet)) throw Error('Mismatched example collection');
    data = data.data;
  }
  if (!Array.isArray(data) || data.length !== examples.base ||
      !data.every((item, i) => object(item) && item.genre === doc.id && item.n === i + 1))
    throw Error('Unexpected example numbering');
  // The provider numbers base puzzles from one within the matched file.
  const sample = Object.fromEntries(Object.entries(data[number - 1]).filter(([field]) =>
    field !== 'genre' && field !== 'n' && field !== 'hash'));
  const plan = board.relation ? boardForRelation(constraints, sample) : boardPlan(constraints, sample);
  if (!plan?.sample || plan.relation !== board.relation ||
      (number === 1 && structuralKey(plan.sample) !== structuralKey(board.sample)))
    throw Error('Unrepresentable example');
  if (plan.shared) {
    if (!program.inputs || program.doc.id !== plan.shared.genre) throw Error('Missing installed inputs');
    acceptedBoard(program.inputs, plan.shared, sample);
  }
  return numberedProgram(program, plan, digest);
}

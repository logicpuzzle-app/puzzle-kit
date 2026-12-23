import { boardPlan, shadingRelationPlan } from './boardPlan';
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
export function engineExampleFile(program: InstalledProgram, description: unknown) {
  const { board, collection, branch, constraints, doc, exampleDigest } = program;
  if (!board?.sample || branch || collection || !exampleDigest || !object(description) ||
      'error' in description || description.composite !== false ||
      typeof description.id !== 'string' || description.id !== doc.id ||
      !/^[a-z0-9][a-z0-9-]*$/.test(description.id) ||
      !sameFields(description.tools, doc.editor?.tools) || !sameFields(description.layers, doc.player?.layers) ||
      constraintSetKey(readConstraints(description.constraints)) !== constraintSetKey(constraints))
    throw Error('Incompatible example data');
  if (description.id === 'custom') {
    if (!matchesCombination(program, description.ruleSet) || !/^[a-f0-9]{64}$/.test(exampleDigest))
      throw Error('Incompatible example collection');
    return '/rule-engine/data/kit/' + exampleDigest + '.json';
  }
  return '/rule-engine/data/' + description.id + '.json';
}

export async function engineExample(program: InstalledProgram, number: number, bytes: ArrayBuffer) {
  const { board, constraints, doc, examples } = program;
  if (!Number.isSafeInteger(number) || number < 1 || number > examples.base) throw Error('Missing program example');
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  if (!board?.sample || hex !== program.exampleDigest) throw Error('Mismatched example file');
  let data: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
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
  const plan = board.relation ? shadingRelationPlan(constraints, sample) : boardPlan(constraints, sample);
  if (!plan?.sample || plan.relation !== board.relation ||
      (number === 1 && structuralKey(plan.sample) !== structuralKey(board.sample)))
    throw Error('Unrepresentable example');
  return { ...program, board: plan };
}

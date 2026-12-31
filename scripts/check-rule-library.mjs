// Exercise the public export exactly as a downstream ESM project sees it.
// A source import or a Vite transform would hide missing file extensions.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ConstraintIndex, addCondition, bindProgramCheck, branchProgram, namedSet, readRuleRuntime,
} from 'puzzle-kit/rule-kit';

const set = namedSet('One black cell', [
  { type: 'action', action: 'shade' },
  { type: 'output', layer: 'shade' },
  { type: 'count', layer: 'shade', min: 1, max: 1 },
]);
const index = new ConstraintIndex().register(set.constraints, 'original');
const alias = namedSet('Renamed', [...set.constraints].reverse());
assert.equal(index.resolve(alias.constraints), 'original');
assert.equal(index.resolve(addCondition(alias.constraints,
  { type: 'rule', rule: { type: 'connected', color: 'white', nonempty: true } })), undefined);

// No installed pack, DOM, React application or worker is needed.
const host = { catalog: { getSchema: () => undefined } };
const url = new URL('../e2e/fixtures/vertex-turns.json', import.meta.url);
const data = JSON.parse(readFileSync(url, 'utf8'));
const [record] = data.records;
const node = { id: 'rv-all', name: 'Visit every point', target: record.id, examples: [2] };
const manifest = {
  ...data, examples: 2,
  variantTrees: [{ root: record.recordId, nodes: [node] }],
  records: [{
    ...record, examples: { base: 1, variants: 1 },
    variantSamples: [{ nodeId: node.id, number: 2, condition: 'full', sample: record.boardSample }],
  }],
};
const runtime = readRuleRuntime(manifest, host);
const { programs, variantTrees } = runtime;
const [base] = programs;
assert.equal(base.board?.answer, 'path');
assert.deepEqual(base.board?.sample, record.boardSample);
const selected = branchProgram(base, variantTrees[0].nodes[0], 2);
assert.equal(selected?.branch?.condition, 'full');
assert.match(selected?.branch?.text.en.at(-1) ?? '', /every grid point/);
assert.equal(base.branch, undefined);
const release = bindProgramCheck(runtime, base, ({ op }) => op === 'judge' ? 'incorrect' : 'clear');
assert.throws(() => bindProgramCheck(runtime, { ...base }, () => 'possible'));
release();
assert.equal(branchProgram(base, node, 1), undefined);
console.log('puzzle-kit/rule-kit passed the ESM consumer checks.');

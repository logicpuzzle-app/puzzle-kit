import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, it, vi } from 'vitest';
import { assessProgram, inspectRelation } from '../src/rule-kit/diagnostics/assess';
import { relatedRules } from '../src/rule-kit/diagnostics/guide';
import { profiles, relationProfile, type Input } from '../src/rule-kit/diagnostics/profiles';
import { engineExample, engineExampleFile } from '../src/rule-kit/engineExamples';
import { prepareRuleBoard } from '../src/rule-kit/nativeProgram';
import { programRequest } from '../src/rule-kit/programCheck';
import { createProgramSession } from '../src/rule-kit/session';
import { solverBoard } from '../src/rule-kit/solverBoard';
import * as worker from '../src/rule-kit/worker';
import { checkEngineInput } from './engine-input';
import { digest, loadManifest } from './pack-input';
import { compare, loadWasm, type Exchange, type Request } from './pack-provider';

const { dir, version, runtime } = loadManifest('engine');
const selection = process.env.RULE_KIT_ENGINE_CASES ?? 'sample';
assert(selection === 'sample' || selection === 'all', 'RULE_KIT_ENGINE_CASES must be sample or all');
const native = process.env.RULE_KIT_TEST_ENGINE;
const cli = native && resolve(native);
const wasm = readFileSync(join(dir, 'js/wasm/kgen.wasm'));
const invoke = await loadWasm(dir, 'engine', 'kgen', wasm);
const programs = runtime.programs.filter(p => p.exampleDigest && relationProfile(p));
assert.deepEqual(new Set(programs.map(p => relationProfile(p)!.kind)), new Set(Object.keys(profiles)));
console.log(JSON.stringify({ selection, manifest: version, wasm: digest(wasm), cli: cli ? digest(readFileSync(cli)) : null }));

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

// Change one editable slot in a near-complete solution and independently
// check the resulting evidence against the two installed solvers.
function contradict(input: Input, editable: readonly (number | null)[]) {
  const { kind } = input;
  const values = [...input.values];
  for (const [i, was] of values.entries()) {
    if (editable[i] !== null || was === null) continue;
    if (kind === 'angles' && was !== 0) continue;
    if (kind === 'digits' && was <= 1) continue;
    values[i] = kind === 'slant' ? 3 - was :
      kind === 'digits' || kind === 'arrows' || kind === 'triangles' ? (was === 1 ? 2 : 1) : 1 - was;
    const proof = inspectRelation({ ...input, values });
    if (proof) return { proof, values };
    values[i] = was;
  }
}

for (const program of programs) {
  it(program.doc.id!, async () => {
    const { kind, layer, rules, ref } = relationProfile(program)!;
    const { constraints, examples: { base }, doc } = program;
    for (const [reason, anchor] of rules) {
      for (const lang of ['ja', 'en'] as const) {
        assert.equal(relatedRules(doc, lang, { ref, anchor }).length, 1, [doc.id, lang, reason].join(' '));
      }
    }
    const description = { op: 'describe', constraints, puzzle: {} };
    const result = invoke(description);
    const path = engineExampleFile(program, result);
    const bytes = readFileSync(join(dir, path.slice('/rule-engine/'.length)));
    const input = checkEngineInput(program, JSON.parse(bytes.toString()), false);
    const exchanges: Exchange[] = [{ number: 0, request: description, result }];
    const cases = selection === 'all' ? Array.from({ length: base }, (_, i) => i + 1) : [...new Set([1, base])];
    const failures = new Map<string, number>();
    let number = 0, submissions = 0, changes = 0, subsets = 0;
    function run(request: Request) {
      input(number, request.puzzle);
      const result = invoke(request);
      exchanges.push({ number, request, result });
      return result;
    }
    vi.stubGlobal('crypto', webcrypto);
    vi.spyOn(worker, 'requestProgram').mockImplementation(async request => run(request));
    const file = Uint8Array.from(bytes).buffer;
    for (number of cases) {
      const installed = await engineExample(program, number, file);
      const { store } = createProgramSession(installed, program.name, true);
      store.getState().setActiveLayer('answer');
      const state = store.getState();
      const signal = new AbortController().signal;
      const view = solverBoard(state, installed);
      const prepared = prepareRuleBoard(installed, view.grid, view.problem);
      const solved = run(prepared.request);
      assert(solved && typeof solved === 'object' && 'status' in solved && solved.status === 'unique');
      const { answer } = view.result(prepared.result(solved));
      assert(answer);
      const complete = { ...state, puzzle: { ...state.puzzle, answer } };
      const request = programRequest(installed, complete, 'judge');
      const initial = programRequest(installed, state, 'check');
      const read = (row: typeof request) => {
        const fields: Partial<Record<typeof layer, (number | null)[]>> = row.state;
        assert.deepEqual(Object.keys(fields), [layer]);
        return fields[layer]!;
      };
      const values = read(request);
      const blank = read(initial);
      const check: Input = { kind, values, numeric: installed.board?.numeric, puzzle: request.puzzle, judge: false };
      // Include all explicit negative slots, the cleared board, and three
      // different subsets of the same unique solution, retaining givens.
      assert.equal(inspectRelation({ ...check, judge: true }), undefined, 'Solution ' + number);
      assert.equal(inspectRelation({ ...check, values: blank }), undefined, 'Blank ' + number);
      for (let step = 2; step <= 4; ++step) {
        const part = values.map((n, i) => (number + i) % step === 0 ? blank[i] : n);
        assert.equal(inspectRelation({ ...check, values: part }), undefined, 'Subset ' + number + '/' + step);
        subsets++;
      }
      assert.deepEqual(await assessProgram(installed, complete, 'judge', signal), { ok: true });
      assert.deepEqual(await assessProgram(installed, state, 'check', signal), { ok: true });
      const rejected = await assessProgram(installed, state, 'judge', signal);
      assert.equal(rejected.ok, false);
      const issue = await rejected.detail;
      if (issue) {
        assert('anchor' in issue && issue.ref === ref && rules.has(issue.reason));
        assert.equal(relatedRules(doc, 'en', issue).length, 1);
        assert.equal(relatedRules(doc, 'ja', issue).length, 1);
        failures.set(issue.reason, (failures.get(issue.reason) ?? 0) + 1);
        submissions++;
      }
      const altered = contradict(check, blank);
      if (altered) {
        assert(rules.has(altered.proof.reason));
        const changed = { ...initial, state: { [layer]: altered.values } };
        assert.deepEqual(run(changed), { ok: false },
          [doc.id, number, altered.proof.reason].join(' '));
        failures.set(altered.proof.reason, (failures.get(altered.proof.reason) ?? 0) + 1);
        changes++;
      }
    }
    assert(submissions + changes > 0, 'No verified failure for this relation');
    if (cli) compare(exchanges, cli, 'engine');
    console.log(JSON.stringify({ id: doc.id, examples: cases.length, links: rules.size * 2, subsets, submissions, changes,
      reasons: Object.fromEntries(failures), responses: exchanges.length, comparedWithCli: !!cli, data: digest(bytes),
      requests: digest(JSON.stringify(exchanges.map(e => e.request))),
      results: digest(JSON.stringify(exchanges.map(e => e.result))) }));
  });
}

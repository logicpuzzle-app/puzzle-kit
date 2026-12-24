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
import { evidenceCases } from '../src/test/fixtures/relationFeedback';
import { checkEngineInput } from './engine-input';
import { digest, loadManifest } from './pack-input';
import { compare, loadWasm, type Exchange, type Request } from './pack-provider';

const { dir, version, runtime } = loadManifest('engine');
const selection = process.env.RULE_KIT_ENGINE_CASES ?? 'sample';
assert(selection === 'sample' || selection === 'all', 'RULE_KIT_ENGINE_CASES must be sample or all');
const edits = process.env.RULE_KIT_FEEDBACK_CHANGES ?? 'sample';
assert(edits === 'sample' || edits === 'all', 'RULE_KIT_FEEDBACK_CHANGES must be sample or all');
const exhaustive = edits === 'all';
const native = process.env.RULE_KIT_TEST_ENGINE;
const cli = native && resolve(native);
const wasm = readFileSync(join(dir, 'js/wasm/kgen.wasm'));
const invoke = await loadWasm(dir, 'engine', 'kgen', wasm);
const programs = runtime.programs.filter(p => p.exampleDigest && relationProfile(p));
assert.deepEqual(new Set(programs.map(p => relationProfile(p)!.kind)), new Set(Object.keys(profiles)));
console.log(JSON.stringify({ selection, edits, manifest: version, wasm: digest(wasm), cli: cli ? digest(readFileSync(cli)) : null }));

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

// These small boards also exercise reasons that a one-slot change to a
// distributed example might never reach. Keep them out of the pack totals.
it('confirms a negative verdict for every declared relation and reason', () => {
  const expected = Object.entries(profiles).flatMap(([kind, { rules }]) =>
    Object.keys(rules).map(reason => kind + '/' + reason));
  assert.deepEqual(evidenceCases.map(([reason, input]) => input.kind + '/' + reason).sort(), expected.sort());
  const exchanges: Exchange[] = [];
  for (const [reason, input] of evidenceCases) {
    const { kind, judge, puzzle, values } = input;
    const program = programs.find(p => p.board?.relation === profiles[kind].operator);
    assert(program, kind);
    assert.equal(inspectRelation(input)?.reason, reason, kind);
    const request = { op: judge ? 'judge' : 'check', constraints: program.constraints, puzzle,
      state: { [profiles[kind].layer]: values } };
    const result = invoke(request);
    assert.deepEqual(result, judge ? { solved: false } : { ok: false }, kind + '/' + reason);
    exchanges.push({ number: exchanges.length + 1, request, result });
  }
  if (cli) compare(exchanges, cli, 'engine');
  console.log(JSON.stringify({ fixtures: exchanges.length, comparedWithCli: !!cli, digest: digest(JSON.stringify(exchanges)) }));
});

// Work in the slots of this exact request. A fixed clue is never a candidate.
// Digits use the board's per-cell limits. No arrow / no triangle is a choice,
// but a missing Slant diagonal or a blank digit is an omission.
function* alternatives({ kind, values }: Input, initial: Input['values'], limits?: readonly number[]) {
  assert.equal(values.length, initial.length);
  const first = kind === 'digits' || kind === 'slant' ? 1 : 0;
  for (const [slot, current] of values.entries()) {
    if (initial[slot] !== null) continue;
    const last = kind === 'digits' ? limits?.[slot] :
      kind === 'slant' ? 2 : kind === 'arrows' || kind === 'triangles' ? 4 : 1;
    assert(last !== undefined && current !== null && current >= first && current <= last);
    for (let mark = first; mark <= last; ++mark) {
      if (mark === current) continue;
      const changed = [...values];
      changed[slot] = mark;
      yield { slot, mark, changed };
    }
  }
}

for (const program of programs) {
  it(program.doc.id!, exhaustive ? { timeout: 2 * 60 * 60_000 } : {}, async () => {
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
      if (exhaustive) for (const [slot, given] of blank.entries()) {
        if (given !== null) continue;
        const omit = [...values], only = [...blank];
        omit[slot] = null;
        only[slot] = values[slot];
        assert.equal(inspectRelation({ ...check, values: omit }), undefined, 'Omit ' + number + '/' + slot);
        assert.equal(inspectRelation({ ...check, values: only }), undefined, 'Keep ' + number + '/' + slot);
        subsets += 2;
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
      for (const { slot, mark, changed } of alternatives(check, blank, prepared.limits)) {
        const where = [doc.id, number, 'slot', slot, 'mark', mark].join(' ');
        const proof = inspectRelation({ ...check, values: changed });
        // Every distinct single edit of these unique solutions must fail.
        const altered = { ...initial, state: { [layer]: changed } };
        assert.deepEqual(run(altered), { ok: false }, where);
        assert(proof && rules.has(proof.reason), 'Missing explanation ' + where);
        failures.set(proof.reason, (failures.get(proof.reason) ?? 0) + 1);
        changes++;
        if (!exhaustive) break;
      }
      if (exhaustive) console.log(doc.id, number, 'cumulative changes', changes);
    }
    assert(submissions + changes > 0, 'No verified failure for this relation');
    // Keep the native input and timeout bounded on large series.
    if (cli) for (let i = 0; i < exchanges.length; i += 128)
      compare(exchanges.slice(i, i + 128), cli, 'engine');
    console.log(JSON.stringify({ id: doc.id, examples: cases.length, links: rules.size * 2, subsets, submissions, changes,
      reasons: Object.fromEntries(failures), responses: exchanges.length, comparedWithCli: !!cli, data: digest(bytes),
      requests: digest(JSON.stringify(exchanges.map(e => e.request))),
      results: digest(JSON.stringify(exchanges.map(e => e.result))) }));
  });
}

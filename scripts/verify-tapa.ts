import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { afterAll, afterEach, it, vi } from 'vitest';
import { readBoardFile, writeBoardFile } from '../src/rule-kit/boardFile';
import { puzzleKitHost } from '../src/rule-kit/host';
import { prepareRuleBoard } from '../src/rule-kit/nativeProgram';
import { checkProgram, programRequest } from '../src/rule-kit/programCheck';
import { exampleFile } from '../src/rule-kit/ringProblem';
import { readRuleRuntime, type InstalledProgram } from '../src/rule-kit/runtime';
import { createProgramSession } from '../src/rule-kit/session';
import { solverBoard } from '../src/rule-kit/solverBoard';
import { loadCollectionExample, requestProgram } from '../src/rule-kit/worker';

const dir = resolve(process.env.RULE_KIT_TAPA_DIR ?? 'public/rule-tapa');
const cli = process.env.RULE_KIT_TEST_TAPA && resolve(process.env.RULE_KIT_TEST_TAPA);
const selection = process.env.RULE_KIT_TAPA_CASES ?? 'sample';
assert(['sample', 'all'].includes(selection), 'RULE_KIT_TAPA_CASES must be sample or all');
const digest = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');
const manifest = readFileSync(join(dir, 'manifest.json'));
const version = digest(manifest);
if (process.env.RULE_KIT_TAPA_SHA256 !== undefined)
  assert.equal(version, process.env.RULE_KIT_TAPA_SHA256, 'Wrong Tapa manifest');
const runtime = readRuleRuntime(JSON.parse(manifest.toString()), puzzleKitHost, 'tapa');
const wasm = readFileSync(join(dir, 'js/wasm/tapagen.wasm'));
const report = (row: object) => console.log(JSON.stringify(row));
report({ selection, programs: runtime.programs.length, manifest: version, wasm: digest(wasm),
  cli: cli ? digest(readFileSync(cli)) : null });

// Load trusted local modules directly. No server, worker thread or fetch is needed.
const local = createRequire(import.meta.url);
const { default: make } = local(join(dir, 'js/wasm/tapagen.js'));
const { invokeWasm } = local(join(dir, 'js/kit/wasm.js'));
const module = await WebAssembly.compile(wasm);
const api = await make({
  instantiateWasm(imports: WebAssembly.Imports, done: (instance: WebAssembly.Instance) => void) {
    const instance = new WebAssembly.Instance(module, imports);
    done(instance);
    return instance.exports;
  },
});
const invoke = (request: object): unknown => invokeWasm(api, request);

interface Exchange {
  number: number;
  request: { op: string };
  result: unknown;
}

function compare(exchanges: Exchange[]) {
  if (!cli) return;
  const lines = execFileSync(cli, ['call'], {
    input: exchanges.map(entry => JSON.stringify(entry.request)).join('\n') + '\n',
    encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024,
  }).trim().split('\n');
  assert.equal(lines.length, exchanges.length, 'Unexpected CLI response count');
  exchanges.forEach(({ number, request, result }, i) =>
    assert.deepEqual(JSON.parse(lines[i]), result, 'CLI mismatch #' + number + ' ' + request.op));
}

async function verify(program: InstalledProgram, number: number) {
  const signal = new AbortController().signal;
  const mounted = await loadCollectionExample(program, number, signal);
  const session = createProgramSession(mounted, program.name, true);
  const state = session.store.getState();
  const view = solverBoard(state);
  const prepared = prepareRuleBoard(mounted, view.grid, view.problem);
  const data = await requestProgram(prepared.request, signal);
  assert(data && typeof data === 'object' && 'status' in data && data.status === 'unique');
  const { answer } = view.result(prepared.result(data));
  assert(answer);
  assert.equal(await checkProgram(mounted, state, 'check', signal), true);

  const clue = Object.values(state.puzzle.problem.numbers)[0];
  if (clue) {
    assert(state.setRingClue(clue.cellId, ''));
    state.undo();
    assert.deepEqual(programRequest(mounted, session.store.getState(), 'judge').puzzle, prepared.request.puzzle);
  }

  const solved = { ...state.puzzle, answer };
  session.store.setState({ puzzle: solved });
  const original = programRequest(mounted, session.store.getState(), 'judge');
  const saved = writeBoardFile(session, 'play', runtime);
  const { session: restored, mode } = readBoardFile(JSON.parse(saved), runtime, true);
  assert.equal(mode, 'play');
  const reopened = restored.store.getState();
  assert.deepEqual(programRequest(restored.program, reopened, 'judge'), original);
  assert.equal(await checkProgram(restored.program, reopened, 'judge', signal), true);

  const mark = Object.values(answer.surfaces)[0];
  if (mark) {
    const surfaces = { ...answer.surfaces, [mark.id]: { ...mark, displayMode: 'dot' as const } };
    const wrong = { ...state, puzzle: { ...solved, answer: { ...answer, surfaces } } };
    assert.equal(await checkProgram(mounted, wrong, 'judge', signal), false);
    assert.equal(await checkProgram(mounted, wrong, 'check', signal), false);
  } else {
    assert.equal(await checkProgram(mounted, state, 'judge', signal), false);
  }
}

const passed = { programs: 0, examples: 0, responses: 0 };
afterEach(() => { vi.unstubAllGlobals(); });
afterAll(() => report({ passed, comparedWithCli: !!cli }));

for (const program of runtime.programs) {
  assert(program.doc.id, 'Missing program ID');
  it(program.doc.id, async () => {
    const request = { op: 'describe', constraints: program.constraints };
    const description = invoke(request);
    const path = exampleFile(program, description);
    const bytes = readFileSync(join(dir, path.slice('/rule-tapa/'.length)));
    const count = program.examples.base;
    assert(count > 0);
    const cases = selection === 'all' ? Array.from({ length: count }, (_, i) => i + 1) : [...new Set([1, count])];
    const exchanges: Exchange[] = [{ number: 0, request, result: description }];
    let current = 0;
    vi.stubGlobal('fetch', async (url: string) => {
      assert.equal(url, path);
      return new Response(bytes);
    });
    vi.stubGlobal('Worker', class {
      constructor(url: string) { assert.equal(url, '/rule-tapa/js/kit/worker.js'); }
      onmessage!: (event: { data: { id: number; result: unknown } }) => void;
      postMessage({ id, request }: { id: number; request: Exchange['request'] }) {
        const result = invoke(request);
        if (request.op !== 'describe') exchanges.push({ number: current, request, result });
        this.onmessage({ data: { id, result } });
      }
      terminate() {}
    });
    for (const number of cases) {
      current = number;
      try { await verify(program, number); }
      catch (cause) { throw Error(program.doc.id + ' #' + number, { cause }); }
    }
    compare(exchanges);
    passed.programs++;
    passed.examples += cases.length;
    passed.responses += exchanges.length;
    report({ id: program.doc.id, examples: cases.length, responses: exchanges.length,
      data: digest(bytes), results: digest(JSON.stringify(exchanges.map(entry => entry.result))) });
  });
}

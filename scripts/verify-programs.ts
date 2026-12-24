import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { afterAll, afterEach, it, vi } from 'vitest';
import { readBoardFile, writeBoardFile } from '../src/rule-kit/boardFile';
import { branchProgram } from '../src/rule-kit/branchExamples';
import { puzzleKitHost } from '../src/rule-kit/host';
import { prepareRuleBoard } from '../src/rule-kit/nativeProgram';
import { checkProgram, programRequest } from '../src/rule-kit/programCheck';
import { engineExampleFile } from '../src/rule-kit/engineExamples';
import { exampleFile } from '../src/rule-kit/ringProblem';
import type { InstalledProgram, RuleRuntime, RuntimeFamily } from '../src/rule-kit/runtime';
import { createProgramSession } from '../src/rule-kit/session';
import { solverBoard } from '../src/rule-kit/solverBoard';
import { loadProgramExample, requestProgram } from '../src/rule-kit/worker';

import { digest, loadManifest } from './pack-input';
import { packReport, savePackReport, type PackHeader, type PackSeries } from './pack-report';

const report = (row: object) => console.log(JSON.stringify(row));
const local = createRequire(import.meta.url);
type Request = { op: string; constraints: InstalledProgram['constraints'] };
type Invoke = (request: Request) => unknown;

interface EngineAPI {
  _malloc(size: number): number;
  _free(ptr: number): void;
  _kgen_call(ptr: number, length: number): number;
  HEAPU8: Uint8Array;
}

// Exercise the same length-prefixed buffer contract as solver.worker.js.
// The provider owns the result and may grow the heap during the call.
function engineInvoke(api: EngineAPI): Invoke {
  return request => {
    const bytes = new TextEncoder().encode(JSON.stringify(request));
    const ptr = api._malloc(bytes.byteLength);
    let out: number;
    try {
      api.HEAPU8.set(bytes, ptr);
      out = api._kgen_call(ptr, bytes.byteLength);
    } finally {
      api._free(ptr);
    }
    const heap = api.HEAPU8;
    const length = new DataView(heap.buffer).getUint32(out, true);
    assert(out + 4 + length <= heap.length, 'Invalid engine reply');
    return JSON.parse(new TextDecoder().decode(heap.subarray(out + 4, out + 4 + length)));
  };
}

async function loadWasm(dir: string, family: RuntimeFamily, name: string, bytes: Buffer<ArrayBuffer>): Promise<Invoke> {
  const { default: make } = local(join(dir, 'js/wasm', name + '.js'));
  const module = await WebAssembly.compile(bytes);
  const api = await make({
    instantiateWasm(imports: WebAssembly.Imports, done: (instance: WebAssembly.Instance) => void) {
      const instance = new WebAssembly.Instance(module, imports);
      done(instance);
      return instance.exports;
    },
  });
  if (family === 'engine') return engineInvoke(api);
  const { invokeWasm } = local(join(dir, 'js/kit/wasm.js'));
  return request => invokeWasm(api, request);
}

interface Exchange {
  number: number;
  request: Request;
  result: unknown;
}

function compare(exchanges: Exchange[], cli: string, family: RuntimeFamily) {
  const lines = execFileSync(cli, [family === 'engine' ? 'request' : 'call'], {
    input: exchanges.map(entry => JSON.stringify(entry.request)).join('\n') + '\n',
    encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024,
  }).trim().split('\n');
  assert.equal(lines.length, exchanges.length, 'Unexpected CLI response count');
  exchanges.forEach(({ number, request, result }, i) =>
    assert.deepEqual(JSON.parse(lines[i]), result, 'CLI mismatch #' + number + ' ' + request.op));
}

async function verify(runtime: RuleRuntime, program: InstalledProgram, number: number, expected?: unknown) {
  const signal = new AbortController().signal;
  const mounted = program.branch ? program : await loadProgramExample(program, number, signal);
  const session = createProgramSession(mounted, program.name, true);
  const state = session.store.getState();
  const view = solverBoard(state);
  const prepared = prepareRuleBoard(mounted, view.grid, view.problem);
  if (mounted.branch) assert.deepEqual(prepared.request.puzzle, expected, 'Wrong variant or board input');
  const data = await requestProgram(prepared.request, signal);
  assert(data && typeof data === 'object' && 'status' in data && data.status === 'unique');
  const { answer } = view.result(prepared.result(data));
  assert(answer);
  assert.equal(await checkProgram(mounted, state, 'check', signal), true);

  const numbers = Object.values(state.puzzle.problem.numbers);
  const clue = numbers.find(n => n.position === 'center');
  if (program.collection && clue) {
    assert(state.setRingClue(clue.cellId, ''));
    state.undo();
    assert.deepEqual(programRequest(mounted, session.store.getState(), 'judge').puzzle, prepared.request.puzzle);
  }
  const symbol = Object.values(state.puzzle.problem.symbols)[0];
  if (mounted.board?.relation && (clue || symbol)) {
    if (clue) state.removeNumber(clue.id);
    else state.removeSymbol(symbol.id);
    const edited = programRequest(mounted, session.store.getState(), 'check');
    assert.notDeepEqual(edited.puzzle.cells, prepared.request.puzzle.cells);
    state.undo();
    assert.deepEqual(programRequest(mounted, session.store.getState(), 'check').puzzle, prepared.request.puzzle);
    state.redo();
    assert.deepEqual(programRequest(mounted, session.store.getState(), 'check').puzzle, edited.puzzle);
    state.undo();
  }

  if (prepared.request.puzzle.bounds?.length) {
    const corner = numbers.find(n => n.position === 'corner');
    assert(corner);
    state.removeNumber(corner.id);
    const edited = programRequest(mounted, session.store.getState(), 'check');
    assert.deepEqual(edited.puzzle.cells, prepared.request.puzzle.cells);
    assert.notDeepEqual(edited.puzzle.bounds, prepared.request.puzzle.bounds);
    state.undo();
    assert.deepEqual(programRequest(mounted, session.store.getState(), 'check').puzzle, prepared.request.puzzle);
  }

  const [divider] = Object.values(state.puzzle.problem.lines);
  if (divider && !program.collection && prepared.request.puzzle.borders) {
    state.removeLine(divider.id);
    const edited = programRequest(mounted, session.store.getState(), 'check');
    assert.notDeepEqual(edited.puzzle.borders, prepared.request.puzzle.borders);
    state.undo();
    assert.deepEqual(programRequest(mounted, session.store.getState(), 'check').puzzle, prepared.request.puzzle);
    state.redo();
    assert.deepEqual(programRequest(mounted, session.store.getState(), 'check').puzzle, edited.puzzle);
    state.undo();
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
  } else if (mounted.board?.answer === 'shade' && original.state.shade &&
    isDeepStrictEqual(programRequest(mounted, state, 'judge'), original)) {
    // Numbers and symbols can encode shading without any surface marks.
    // Add a black cell only when the givens already submit the solved state.
    const shade = [...original.state.shade];
    const slot = shade.findIndex((color, i) => color === 0 && prepared.answerCells[i] === null);
    assert(slot >= 0, 'Expected an editable white cell in a solution with no player marks');
    shade[slot] = 1;
    const changed = view.result(prepared.result({ status: 'unique', facts: { shade } })).answer;
    assert(changed);
    const wrong = { ...state, puzzle: { ...solved, answer: changed } };
    assert.equal(await checkProgram(mounted, wrong, 'judge', signal), false);
    assert.equal(await checkProgram(mounted, wrong, 'check', signal), false);
  } else {
    assert.equal(await checkProgram(mounted, state, 'judge', signal), false);
  }
}

// Only these opt-in checks load trusted provider files. No dev server or active database is used.
export async function registerPack(family: RuntimeFamily, branches = false) {
  const engine = family === 'engine';
  assert(!branches || engine);
  const suffix = family.toUpperCase();
  const variable = 'RULE_KIT_' + suffix;
  const native = process.env['RULE_KIT_TEST_' + suffix];
  const cli = native && resolve(native);
  const selection = branches ? 'branches' : process.env[variable + '_CASES'] ?? 'sample';
  assert(selection === 'sample' || selection === 'all' || (branches && selection === 'branches'),
    variable + '_CASES must be sample or all');
  const { dir, data, version, runtime } = loadManifest(family);
  const programs = branches ? runtime.programs.filter(p => p.branchExamples?.length) :
    engine ? runtime.programs.filter(p => p.board?.sample &&
    p.examples.base > 1 && !runtime.adapters.resolve(p.constraints, puzzleKitHost, p.doc)) : runtime.programs;
  if (branches) {
    const declared = data.records.flatMap((row: { variantSamples?: unknown[] }) => row.variantSamples ?? []);
    assert.equal(programs.flatMap(p => p.branchExamples!).length, declared.length, 'Variant rejected by runtime');
  }
  assert(programs.length, 'No compatible examples. Resync the installed pack.');
  const name = engine ? 'kgen' : 'tapagen';
  const wasm = readFileSync(join(dir, 'js/wasm', name + '.wasm'));
  const header: PackHeader = { family, selection, programs: programs.length,
    manifest: version, wasm: digest(wasm), cli: cli ? digest(readFileSync(cli)) : null };
  report(header);
  const invoke = await loadWasm(dir, family, name, wasm);

  const outcomes = new Map<string, PackSeries | null>();
  afterEach(() => { vi.unstubAllGlobals(); });
  afterAll(() => {
    const series: PackSeries[] = [];
    const failed: string[] = [];
    for (const [id, row] of outcomes) {
      if (row) series.push(row);
      else failed.push(id);
    }
    const result = packReport(header, series, failed);
    const file = process.env.RULE_KIT_PACK_REPORT;
    if (file !== undefined) savePackReport(file, result);
    report({ passed: result.passed, comparedWithCli: result.comparedWithCli, status: result.status, failed });
  });

  const ids = new Set<string>();
  for (const program of programs) {
    assert(program.doc.id, 'Missing program ID');
    const id = program.doc.id === 'custom' ? program.doc.key : program.doc.id;
    assert(id && !ids.has(id), 'Missing or duplicate program ID');
    ids.add(id);
    it(id, async ({ onTestFinished }) => {
      outcomes.set(id, null);
      const request = { op: 'describe', constraints: program.constraints, ...(engine && { puzzle: {} }) };
      const description = invoke(request);
      const basePath = (engine ? engineExampleFile : exampleFile)(program, description);
      if (branches) assert.equal(basePath, '/rule-engine/data/' + id + '.json');
      const path = branches ? '/rule-engine/data/variants/' + id + '.json' : basePath;
      const bytes = readFileSync(join(dir, path.slice(('/rule-' + family + '/').length)));
      const variants = branches ? JSON.parse(bytes.toString()) : undefined;
      if (branches) assert(Array.isArray(variants) && variants.length === program.examples.variants);
      const count = program.examples.base;
      assert(count > 0);
      const cases = branches ? program.branchExamples!.map(e => e.number) :
        selection === 'all' ? Array.from({ length: count }, (_, i) => i + 1) : [...new Set([1, count])];
      const exchanges: Exchange[] = [{ number: 0, request, result: description }];
      let current = 0;
      vi.stubGlobal('crypto', webcrypto);
      vi.stubGlobal('fetch', async (url: string) => {
        assert.equal(url, path);
        return new Response(bytes);
      });
      vi.stubGlobal('Worker', class {
        constructor(url: string) {
          assert.equal(url, engine ? '/rule-engine/js/solver.worker.js' : '/rule-tapa/js/kit/worker.js');
        }
        onmessage!: (event: { data: unknown }) => void;
        postMessage(input: Request | { id: number; request: Request }) {
          assert.equal('request' in input, !engine);
          const request = 'request' in input ? input.request : input;
          const result = invoke(request);
          if (request.op === 'describe') assert.deepEqual(result, description);
          else {
            exchanges.push({ number: current, request, result });
            if (program.previous) {
              const old = { ...request, constraints: program.previous.constraints };
              assert.deepEqual(invoke(old), result, 'Previous operator mismatch in ' + request.op);
              exchanges.push({ number: current, request: old, result });
            }
          }
          this.onmessage({ data: 'id' in input ? { id: input.id, result } : result });
        }
        terminate() {}
      });
      for (const number of cases) {
        current = number;
        try {
          if (branches) {
            const entry = program.branchExamples!.find(e => e.number === number)!;
            const mounted = branchProgram(program, entry.node, number);
            assert(mounted?.branch);
            // The catalog number indexes the series, not the provider's puzzle serial.
            const record = variants[number - count - 1];
            assert.equal(record.genre, id);
            const expected = Object.fromEntries(Object.entries(record).filter(([field]) =>
              !['genre', 'n', 'hash'].includes(field)));
            await verify(runtime, mounted, number, expected);
          } else await verify(runtime, program, number);
        }
        catch (cause) { throw Error(id + ' #' + number, { cause }); }
      }
      if (cli) compare(exchanges, cli, family);
      const row = { id, examples: cases.length, responses: exchanges.length, data: digest(bytes),
        requests: digest(JSON.stringify(exchanges.map(({ number, request }) => ({ number, request })))),
        results: digest(JSON.stringify(exchanges.map(entry => entry.result))) };
      onTestFinished(({ task }) => {
        if (task.result?.state === 'pass') {
          outcomes.set(id, row);
          report(row);
        }
      });
    });
  }
}

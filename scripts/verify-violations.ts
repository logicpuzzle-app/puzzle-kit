import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, it, vi } from 'vitest';
import { engineExample, engineExampleFile } from '../src/rule-kit/engineExamples';
import { prepareRuleBoard } from '../src/rule-kit/nativeProgram';
import { checkProjection } from '../src/rule-kit/programCheck';
import { explainProgram, violationProfile, type ProgramViolation } from '../src/rule-kit/programViolations';
import { orderedAdjacencies } from '../src/rule-kit/rooms';
import { createProgramSession } from '../src/rule-kit/session';
import { solverBoard } from '../src/rule-kit/solverBoard';
import * as worker from '../src/rule-kit/worker';
import type { PuzzleElements } from '../src/types';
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
const programs = runtime.programs.filter(p => p.exampleDigest && violationProfile(p));
assert.deepEqual(new Set(programs.map(p => violationProfile(p)!.layer)), new Set(['value', 'shade']),
  'Expected installed section and star examples');
console.log(JSON.stringify({ selection, manifest: version, wasm: digest(wasm), cli: cli ? digest(readFileSync(cli)) : null }));

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

for (const program of programs) {
  it(program.doc.id!, async () => {
    const { layer, refs } = violationProfile(program)!;
    const star = layer === 'shade';
    const { constraints, examples: { base } } = program;
    const description = { op: 'describe', constraints, puzzle: {} };
    const result = invoke(description);
    const path = engineExampleFile(program, result);
    const bytes = readFileSync(join(dir, path.slice('/rule-engine/'.length)));
    const input = checkEngineInput(program, JSON.parse(bytes.toString()), false);
    const exchanges: Exchange[] = [{ number: 0, request: description, result }];
    const cases = selection === 'all' ? Array.from({ length: base }, (_, i) => i + 1) : [...new Set([1, base])];
    let number = 0;
    function run(request: Request) {
      input(number, request.puzzle);
      const result = invoke(request);
      if (request.op === 'violations') {
        assert(result && typeof result === 'object' && !('error' in result) &&
          'supported' in result && result.supported === true && 'complete' in result && result.complete === true &&
          'violations' in result && Array.isArray(result.violations), 'Missing or incomplete violation report');
      }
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
      const { rows, request: { puzzle } } = checkProjection(installed, state, 'check');
      const cells = rows.flat();
      const { h, w, borders } = puzzle;
      assert(borders);
      const view = solverBoard(state);
      const prepared = prepareRuleBoard(installed, view.grid, view.problem);
      const solved = run(prepared.request);
      assert(solved && typeof solved === 'object' && 'status' in solved && solved.status === 'unique');
      const { answer } = view.result(prepared.result(solved));
      assert(answer);

      async function inspect(marks: PuzzleElements, expected?: ProgramViolation['reason'], ids: string[] = []) {
        const board = { ...state, puzzle: { ...state.puzzle, answer: marks } };
        for (const op of ['check', 'judge'] as const) {
          const count = exchanges.length;
          const issue = await explainProgram(installed, board, op, new AbortController().signal);
          const context = program.doc.id + ' #' + number + ' ' + op + ' ' + (expected ?? 'solution');
          assert.equal(exchanges.length, count + 1, context);
          const { request, result } = exchanges[count];
          assert.equal(request.op, 'violations', context);
          assert('stage' in request && request.stage === (op === 'check' ? 'immediate' : 'all'), context);
          if (!expected || (op === 'check' && (expected === 'empty-cell' || expected === 'star-short'))) {
            assert.deepEqual(result, { complete: true, supported: true, violations: [] }, context);
            assert.equal(issue, undefined, context);
          } else {
            assert.equal(issue?.reason, expected, context);
            assert.equal(issue.ref, refs.get(expected), context);
            for (const lang of ['ja', 'en'] as const) {
              assert(installed.doc.constraintRefs?.[lang]?.some(keys => keys.includes(issue.ref)), context);
            }
            assert.equal(issue.cells.length, ids.length, context);
            assert.deepEqual(new Set(issue.cells), new Set(ids), context);
          }
        }
      }

      await inspect(state.puzzle.answer, star ? 'star-short' : 'empty-cell', star ? [] : cells);
      await inspect(answer);
      if (star) {
        const [placed] = Object.values(answer.symbols);
        assert(placed && placed.symbolType === 'star-filled');
        const symbols = { ...answer.symbols };
        delete symbols[placed.id];
        await inspect({ ...answer, symbols }, 'star-short');
        const enter = (ids: string[], cross = false) => {
          store.setState({ puzzle: state.puzzle });
          for (const cellId of ids) assert(state.addSymbol({ cellId, symbolType: cross ? 'cross' : 'star-filled',
            layer: 'answer', pointType: 'cell', size: 'large', rotation: 0, color: '#000' }));
          return store.getState().puzzle.answer;
        };
        const pair = [rows[0][0], rows[1][1]];
        await inspect(enter(pair), 'star-touch', pair);
        const quota = puzzle.clusterSize ?? 1;
        const excess = rows[0].filter((_, i) => i % 2 === 0).slice(0, quota + 1);
        assert.equal(excess.length, quota + 1, 'Need a row wide enough for nonadjacent extra stars');
        await inspect(enter(excess), 'star-excess', excess);
        await inspect(enter(rows[0], true), 'star-blocked', rows[0]);
      } else {
        const last = Object.values(answer.numbers).find(d => d.cellId === cells.at(-1));
        assert(last);
        const numbers = { ...answer.numbers };
        delete numbers[last.id];
        await inspect({ ...answer, numbers }, 'empty-cell', [last.cellId]);
        const pair = orderedAdjacencies(rows).find((_, i) => borders[i] === 0);
        assert(pair, 'Need a section with two editable cells');
        for (const cellId of pair) assert(state.addNumber({ cellId, layer: 'answer', value: '1',
          position: 'center', size: 'large', color: '#1155aa' }));
        await inspect(store.getState().puzzle.answer, 'section-repeat', pair);

        // The player rejects out-of-range digits before dispatch. Exercise this
        // diagnostic at the provider boundary without inserting a bad Kit mark.
        const value = [Math.max(h, w) + 1, ...Array(cells.length - 1).fill(null)];
        for (const stage of ['immediate', 'all']) {
          const query = { op: 'violations', puzzle, constraints, state: { value }, stage };
          const result = run(query);
          assert(result && typeof result === 'object' && 'violations' in result && Array.isArray(result.violations));
          const range = result.violations.find(v => v.rule === 'section-range');
          assert.deepEqual(range?.places, [['value', 0]]);
          assert.equal(range.stage, 'immediate');
        }
      }
    }
    if (cli) compare(exchanges, cli, 'engine');
    const diagnostics = exchanges.filter(e => e.request.op === 'violations');
    assert.equal(diagnostics.length, cases.length * (star ? 12 : 10));
    console.log(JSON.stringify({ id: program.doc.id, examples: cases.length, diagnostics: diagnostics.length,
      responses: exchanges.length, comparedWithCli: !!cli, data: digest(bytes),
      requests: digest(JSON.stringify(exchanges.map(e => e.request))),
      results: digest(JSON.stringify(exchanges.map(e => e.result))) }));
  });
}

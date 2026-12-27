import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { afterAll, afterEach, it, vi } from 'vitest';
import { readBoardFile, writeBoardFile } from '../src/rule-kit/boardFile';
import { branchProgram } from '../src/rule-kit/branchExamples';
import { puzzleKitHost } from '../src/rule-kit/host';
import { prepareRuleBoard } from '../src/rule-kit/nativeProgram';
import { checkProgram, programRequest } from '../src/rule-kit/programCheck';
import { engineExampleFile, engineVariantFile } from '../src/rule-kit/engineExamples';
import { exampleFile } from '../src/rule-kit/ringProblem';
import type { InstalledProgram, RuleRuntime, RuntimeFamily } from '../src/rule-kit/runtime';
import { createProgramSession } from '../src/rule-kit/session';
import { solverBoard } from '../src/rule-kit/solverBoard';
import { loadProgramExample, requestProgram } from '../src/rule-kit/worker';

import { compare, loadWasm, type Exchange, type Request } from './pack-provider';
import { digest, loadManifest } from './pack-input';
import { verifyInputs } from './verify-input-tools';
import { checkEngineInput } from './engine-input';
import { packReport, savePackReport, type PackHeader, type PackSeries } from './pack-report';

const report = (row: object) => console.log(JSON.stringify(row));

async function verify(runtime: RuleRuntime, program: InstalledProgram, number: number) {
  const signal = new AbortController().signal;
  const mounted = program.branch ? program : await loadProgramExample(program, number, signal);
  const session = createProgramSession(mounted, program.name, true);
  const state = session.store.getState();
  const view = solverBoard(state);
  const prepared = prepareRuleBoard(mounted, view.grid, view.problem);
  const data = await requestProgram(prepared.request, signal);
  assert(data && typeof data === 'object' && 'status' in data && data.status === 'unique');
  const { answer } = view.result(prepared.result(data));
  assert(answer);
  assert.equal(await checkProgram(mounted, state, 'check', signal), true);

  if (mounted.board?.shared) return verifyInputs(session, runtime, answer, signal, number);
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
    if (!clue && symbol.pointType === 'vertex') {
      assert.notDeepEqual(edited.puzzle.vertexClues, prepared.request.puzzle.vertexClues);
      assert.deepEqual(edited.puzzle.cells, prepared.request.puzzle.cells);
    } else assert.notDeepEqual(edited.puzzle.cells, prepared.request.puzzle.cells);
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

  if (mounted.board?.relation && mounted.board.answer === 'shade') {
    // The player must be able to enter every dark cell not provided by the problem.
    state.setActiveLayer('answer');
    for (const surface of Object.values(answer.surfaces)) {
      assert(state.addSurface(surface), 'Cannot shade a solution cell');
    }
    assert.deepEqual(programRequest(mounted, session.store.getState(), 'judge'),
      programRequest(mounted, { ...state, puzzle: { ...state.puzzle, answer } }, 'judge'));
    state.setActiveLayer('problem');
  }

  const solved = { ...state.puzzle, answer };
  const original = programRequest(mounted, { ...state, puzzle: solved }, 'judge');
  if (mounted.board?.edgeCrosses && (number === 1 || number === program.examples.base)) {
    // Loading the solution directly can hide a stroke that a player cannot draw.
    // Exercise both end examples through the same placement actions as the canvas.
    for (const line of Object.values(answer.lines)) assert(state.addLine(line), 'Cannot place a solution line');
    for (const symbol of Object.values(answer.symbols)) assert(state.addSymbol(symbol), 'Cannot place a solution cross');
    assert.deepEqual(programRequest(mounted, session.store.getState(), 'judge'), original);
  }
  session.store.setState({ puzzle: solved });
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
  } else if (mounted.board?.answer === 'number' && original.state.value && mounted.board.digits.blank !== undefined &&
      isDeepStrictEqual(programRequest(mounted, state, 'judge'), original)) {
    // A sparse solution may already have all its numbers printed. Check the
    // unedited submission first, then fill one known blank with a wrong digit.
    assert.equal(await checkProgram(mounted, state, 'judge', signal), true);
    const value = [...original.state.value];
    const { blank, min } = mounted.board.digits;
    const slot = value.findIndex((n, i) => n === blank && prepared.answerCells[i] === null &&
      prepared.limits && prepared.limits[i] >= min);
    assert(slot >= 0, 'Expected a blank with space for an extra digit');
    value[slot] = min;
    const changed = view.result(prepared.result({ status: 'unique', facts: { value } })).answer;
    assert(changed);
    const wrong = { ...state, puzzle: { ...solved, answer: changed } };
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
      const path = (branches ? engineVariantFile : engine ? engineExampleFile : exampleFile)(program, description);
      const bytes = readFileSync(join(dir, path.slice(('/rule-' + family + '/').length)));
      const checkInput = engine ? checkEngineInput(program, JSON.parse(bytes.toString()), branches) : undefined;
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
          if (request.op !== 'describe') checkInput?.(current, request.puzzle);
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
            await verify(runtime, mounted, number);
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

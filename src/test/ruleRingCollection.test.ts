import { createHash, webcrypto } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { catalogSummary } from '../../scripts/catalog-summary';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import shading from '../../e2e/fixtures/shading-set.json';
import { readRingInput } from '../constraints/helpers/runValues';
import { puzzleKitHost } from '../rule-kit/host';
import { boardPlan } from '../rule-kit/boardPlan';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { exampleFile, ringProblem, ringSample } from '../rule-kit/ringProblem';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import { runBoardSolve } from '../rule-kit/useBoardSolver';
import { EXAMPLE_TIMEOUT_MS, loadCollectionExample, ProgramTimeout, requestProgram } from '../rule-kit/worker';
import { attachRuntime, localPresets } from '../rules/database';
import { guideLines } from '../rules/guideLines';
import { variantBoard } from '../rules/variantStore';
import { createEmptyElements } from '../store/slices/elements/state';

const id = 'renamed';
const rules = [{ type: 'whiteClues' }, { type: 'tapaBoard', grid: 'square' }, { type: 'ringRuns' }];
const elements = [{ ref: '/tools/0', value: 'ring-runs' }, { ref: '/actions/0', value: 'shade' },
  ...rules.map((value, i) => ({ ref: '/rules/' + i, value }))];
const set = { tools: ['ring-runs'], actions: ['shade'], rules };
const pack = {
  family: 'tapa', format: 'puzzle-engine/rule-kit', version: 1, examples: 1,
  collection: [{ id, no: 18, author: 'A', category: 'test' }],
  records: [{
    id, name: 'Unrelated title', source: 'elements', ja: ['周囲の長さ'], en: ['Lengths'],
    editor: { tools: set.tools }, player: { layers: ['shade'] }, ruleSet: set,
    elements: elements.map(e => ({ ...e, numbers: [1] })),
    items: [{ number: 1, ja: '周囲の長さ', en: 'Lengths', refs: elements.map(e => e.ref) }],
    solver: { genre: id, constraints: [{ type: 'output', layer: 'shade' },
      ...rules.map(rule => ({ type: 'rule', rule })), { type: 'tool', tool: 'ring-runs' }, { type: 'action', action: 'shade' }] },
    examples: { base: 1, variants: 0 },
    boardSample: { h: 1, w: 1, cells: ['seq:7'] },
  }],
};
const runtime = readRuleRuntime(pack, puzzleKitHost, 'tapa');
const [program] = runtime.programs;
const constraints = [...program.constraints].reverse();
const puzzle = { topo: 'square', size: 2, h: 2, w: 2, clues: [[0, [1, -1]]], m: 'shade', items: [], params: [] };
const description = { id, key: 'example', modes: 'shade', shapes: [], paintClues: false, composite: false, constraints };
const sample = ringSample(puzzle, program.board!);
const request = { op: 'analyze', constraints, puzzle: sample };

it('counts a linked series once even when multiple branches offer all its examples', () => {
  const node = { id: 'rv-a', target: id, name: 'Private branch name' };
  const nodes = [node, { ...node, id: 'rv-b' }, { ...node, id: 'rv-other', target: 'missing' },
    { ...node, id: 'rv-custom', constraints }, { ...node, id: 'rv-numbered', examples: [1] }];
  const row = attachRuntime(localPresets(), runtime).rows.find(r => r.program === program)!;
  const series = { ...program, examples: { base: 12, variants: 0 } };
  const snapshot = {
    source: 'bundle' as const, rows: [{ ...row, program: series }],
    runtime: { ...runtime, programs: [series], variantTrees: [{ root: row.key, nodes }] },
  };
  const shown = catalogSummary(snapshot);
  expect(variantBoard(snapshot.rows[0], node, 12)).toBe(series);
  for (const invalid of [0, 1.5, 13]) expect(variantBoard(snapshot.rows[0], node, invalid)).toBeUndefined();
  expect(shown.tapaBranches).toEqual({ reachableLinks: 2, series: 1, examples: 12 });
  expect(shown.numbered.tapaWithoutDigest).toEqual(shown.numbered.tapa);
  expect(shown.branches.reachableLinks).toBe(0);
  expect(JSON.stringify(shown)).not.toContain(node.name);
  for (const hidden of [
    { ...snapshot, source: 'file' as const },
    { ...snapshot, rows: [{ ...row, board: undefined }] },
    { ...snapshot, rows: [{ ...row, program: { ...program, examples: { base: 0, variants: 0 } } }] },
  ]) {
    expect(catalogSummary(hidden).tapaBranches).toEqual({ reachableLinks: 0, series: 0, examples: 0 });
  }
});

function session() {
  const board = boardPlan(constraints, sample);
  return createProgramSession({ ...program, constraints, board }, 'Example', true).store;
}

it('groups only verbatim installed guide lines in one language and keeps the original references', () => {
  const ja = ['黒マス', '黒マス。', '黒マス', '黒マス '];
  const mapping = [['/constraints/1'], ['/constraints/2'], ['/constraints/3', '/constraints/1'], ['/constraints/0']];
  const doc = { ...program.doc, ja, en: ['Black', 'Black'], constraintRefs: { ja: mapping } };
  const session = { program: { ...program, doc }, text: doc };
  const snapshot = structuredClone(doc);
  expect(guideLines(session, 'ja')).toEqual([
    { text: '黒マス', numbers: [1, 3], refs: ['/constraints/1', '/constraints/3'] },
    { text: '黒マス。', numbers: [2], refs: ['/constraints/2'] },
    { text: '黒マス ', numbers: [4], refs: ['/constraints/0'] },
  ]);
  expect(doc).toEqual(snapshot);
  expect(guideLines(session, 'en').map(line => line.text)).toEqual(doc.en);
  for (const other of [
    { ...session, text: { ...doc } },
    { ...session, program: { ...session.program, collection: undefined } },
    { ...session, text: { ja, en: [] } },
  ]) {
    const lines = guideLines(other, 'ja');
    expect(lines.map(line => line.text)).toEqual(ja);
    expect(lines.flatMap(line => line.refs)).toEqual([]);
  }
});

it('selects the direct board by the input vocabulary and keeps other collections embedded', () => {
  const row = attachRuntime(localPresets(), runtime).rows.find(r => r.program === program)!;
  expect(row.board?.ring).toBe('runs');
  expect(row.board?.sample).toBeUndefined();
  expect(boardPlan(constraints, sample)?.sample).toEqual(sample);
  for (const type of ['tool', 'output', 'action', 'rule']) expect(boardPlan(constraints.filter(c => c.type !== type))).toBeUndefined();
  for (const rule of rules) {
    expect(boardPlan(constraints.filter(c => c.type !== 'rule' || c.rule.type !== rule.type))).toBeUndefined();
  }
  for (const type of ['tapaBoard', 'whiteClues', 'readClue', 'unknown'])
    expect(boardPlan([...constraints, { type: 'rule', rule: { type } }])).toBeUndefined();
  expect(boardPlan([...constraints, { type: 'tool', tool: 'number' }])).toBeUndefined();
  expect(boardPlan(constraints.map(c => c.type === 'rule' && c.rule.type === 'tapaBoard' ?
    { ...c, rule: { ...c.rule, grid: 'hex' } } : c))).toBeUndefined();
});

const custom = constraints.map(c => c.type === 'rule' && c.rule.type === 'ringRuns'
  ? { ...c, rule: { type: 'readClue', operator: 'test-reading' } } : c);

const customBoard = boardPlan(custom)!;

it('recognizes a single named reading with white clues irrespective of order or title', () => {
  expect(boardPlan(custom)?.ring).toBe('digits');
  expect(boardPlan([...custom].reverse())?.ring).toBe('digits');
  for (const operator of ['', ' ', 1, true, ['test']]) {
    expect(boardPlan(custom.map(c => c.type === 'rule' && c.rule.type === 'readClue'
      ? { ...c, rule: { ...c.rule, operator } } : c))).toBeUndefined();
  }
  expect(boardPlan([...custom, { type: 'rule', rule: { type: 'ringRuns' } }])).toBeUndefined();
  expect(boardPlan(custom.map(c => c.type === 'rule' && c.rule.type === 'readClue'
    ? { ...c, rule: { ...c.rule, extra: true } } : c))).toBeUndefined();
});

it('separates multi-digit clues from compact runs and respects the provider limits', () => {
  expect(readRingInput('11', 'runs')).toEqual([1, 1]);
  expect(readRingInput('１１', 'digits')).toEqual([11]);
  expect(readRingInput('１、１ ？, ＋', 'digits')).toEqual([1, 1, '?', '+']);
  expect(readRingInput('0 1,2,003,4 ? + 127', 'digits')).toEqual([0, 1, 2, 3, 4, '?', '+', 127]);
  for (const raw of ['', '1,', ',1', '128', '1000', '-1', '2.1', '1+', '??', '0 1 2 3 4 5 6 7 8'])
    expect(readRingInput(raw, 'digits')).toBeNull();
  for (const raw of ['11,5', '0,1', '+']) expect(readRingInput(raw, 'runs')).toBeNull();
  for (const values of [[128], [-3], [1.2], ['+'], [], Array(9).fill(1)])
    expect(() => ringSample({ ...puzzle, clues: [[0, values]] }, customBoard)).toThrow();
  for (const mark of ['seq:01', 'seq:1 1', 'seq:1,+,', 'seq:-2', 'seq:128', 'seq:'])
    expect(() => ringProblem(custom, { ...sample, cells: [mark, null, null, null] })).toThrow();
});

it('round-trips digit groups, symbols and edits without weakening ordinary run checks', () => {
  const external = { ...puzzle, clues: [[0, [11]], [1, [1, 1]], [2, [-1, -2, 127]]] };
  const input = ringSample(external, customBoard);
  expect(input.cells).toEqual(['seq:11', 'seq:1,1', 'seq:?,+,127', null]);
  const board = boardPlan(custom, input);
  const active = { ...program, constraints: custom, board };
  const { store } = createProgramSession(active, 'Example', true);
  const state = store.getState();
  const read = () => ringProblem(custom, programRequest(active, store.getState(), 'check').puzzle);
  expect(read()).toEqual(external);
  expect(() => ringProblem(constraints, input)).toThrow();
  const clue = Object.values(state.puzzle.problem.numbers).find(n => n.value === '11')!;
  expect(state.setRingClue(clue.cellId, '128')).toBe(false);
  state.updateNumber(clue.id, '-2');
  expect(read()).toEqual(external);
  expect(state.setRingClue(clue.cellId, '１、＋、？')).toBe(true);
  expect(read().clues[0]).toEqual([0, [1, -2, -1]]);
  const reopened = createProgramSession(active, 'Reopened', false).store;
  expect(reopened.getState().importPuzzle(store.getState().exportPuzzle())).toBe(true);
  expect(programRequest(active, reopened.getState(), 'check').puzzle.cells[0]).toBe('seq:1,+,?');
  state.undo();
  expect(read()).toEqual(external);
  state.setActiveLayer('answer');
  expect(state.addSurface({ cellId: clue.cellId, color: '#000', layer: 'answer' })).toBe('');
});

const shadable = custom.filter(c => c.type !== 'rule' || c.rule.type !== 'whiteClues');
const paintBoard = boardPlan(shadable)!;

it('keeps the installed clue policy authoritative over the example file and the description', () => {
  expect(paintBoard.ring).toBe('digits');
  expect(paintBoard.numberClues).toBeUndefined();
  expect(customBoard.numberClues).toBe('white');
  const active = { ...program, board: paintBoard, constraints: shadable };
  const spec = { ...description, constraints: shadable, paintClues: true };
  expect(exampleFile(active, spec)).toBe('/rule-tapa/data/example.json');
  for (const paintClues of [undefined, false, 1, 'true'])
    expect(() => exampleFile(active, { ...spec, paintClues })).toThrow();
  for (const pc of [false, undefined, 0, '1', 2]) expect(() => ringSample({ ...puzzle, pc }, paintBoard)).toThrow();
  for (const pc of [1, true]) {
    expect(() => ringSample({ ...puzzle, pc }, customBoard)).toThrow();
    expect(ringSample({ ...puzzle, pc }, paintBoard)).toEqual(sample);
  }
  expect(boardPlan([...custom, { type: 'rule', rule: { type: 'whiteClues' } }])).toBeUndefined();
  expect(boardPlan([...shadable, { type: 'rule', rule: { type: 'whiteClues', invalid: true } }])).toBeUndefined();
});

it('allows a shadable clue in player input, undo, hint edits and solver projection', () => {
  const board = boardPlan(shadable, sample);
  const active = { ...program, constraints: shadable, board };
  const { store } = createProgramSession(active, 'Shadable', true);
  const state = store.getState();
  const [clue] = Object.values(state.puzzle.problem.numbers);
  const value = (op: 'check' | 'judge') => programRequest(active, store.getState(), op).state;
  state.setActiveLayer('answer');
  expect(value('check')).toEqual({ shade: [null, null, null, null] });
  expect(state.addSurface({ cellId: clue.cellId, color: '#000', layer: 'answer' })).not.toBe('');
  expect(value('check')).toEqual({ shade: [1, null, null, null] });
  const shade = [1, 0, 0, 0];
  expect(value('judge')).toEqual({ shade });
  state.undo();
  expect(value('judge')).toEqual({ shade: [0, 0, 0, 0] });
  state.redo();
  state.setActiveLayer('problem');
  expect(state.setRingClue(clue.cellId, '2')).toBe(true);
  expect(value('judge')).toEqual({ shade });
  const view = solverBoard(store.getState());
  const { result } = prepareRuleBoard(active, view.grid, view.problem);
  const answer = view.result(result({ status: 'unique', facts: { shade } })).answer!;
  expect(Object.values(answer.surfaces).map(cell => cell.cellId)).toEqual([clue.cellId]);
});

it('checks the description before any data file is requested', () => {
  expect(exampleFile(program, description)).toBe('/rule-tapa/data/example.json');
  for (const override of [{ id: 'other' }, { key: '../test' }, { composite: true }, { constraints: constraints.slice(1) },
    { paintClues: true }, { shapes: ['x'] }, { modes: 'line' }, { error: true }])
    expect(() => exampleFile(program, { ...description, ...override })).toThrow();
});

it('rejects malformed or overlapping external slots and unsupported extra fields', () => {
  expect(ringProblem(constraints, sample)).toEqual(puzzle);
  for (const clues of [[[0, [1]], [0, [1]]], [[-1, [2]]], [[4, [1]]], [[false, [2]]], [[1, [0, 1]]],
    [[0, []]], [[0, [11]]], [[0, [1, 6]]], [[0, ['1']]], [[0, [1], 1]], [[0, [-2]]], [null]])
    expect(() => ringSample({ ...puzzle, clues }, program.board!)).toThrow();
  for (const fields of [{ m: 'line' }, { topo: 'hex' }, { items: [1] }, { extra: [] }, { w: 51 }, { pc: true }, { size: 3 }])
    expect(() => ringSample({ ...puzzle, ...fields }, program.board!)).toThrow();
  for (const mark of ['seq:11', 'seq:1,01', 'seq:1,', 'seq:8,?', '1', 1])
    expect(() => ringProblem(constraints, { ...sample, cells: [mark, null, null, null] })).toThrow();
  expect(() => ringProblem(constraints, { ...sample, variants: [] })).toThrow();
});

it('locks white clues and round-trips edits, undo and solution projection', () => {
  const store = session();
  const state = store.getState();
  const [clue] = Object.values(state.puzzle.problem.numbers);
  expect(clue.value).toBe('1,?');
  expect(state.setRingClue(clue.cellId, '6,2')).toBe(false);
  expect(state.setRingClue(clue.cellId, '１、２')).toBe(true);
  expect(programRequest(program, store.getState(), 'check').puzzle.cells[0]).toBe('seq:1,2');
  state.undo();
  expect(programRequest(program, store.getState(), 'check').puzzle).toEqual(sample);
  state.setActiveLayer('answer');
  expect(state.addSurface({ cellId: clue.cellId, color: '#000', layer: 'answer' })).toBe('');
  const view = solverBoard(state);
  const { result } = prepareRuleBoard(program, view.grid, view.problem);
  expect(() => result({ status: 'unique', facts: { shade: [1, 0, 0, 1] } })).toThrow('Shaded white clue');
  const shade = [0, 1, 0, 1];
  const answer = view.result(result({ status: 'unique', facts: { shade } })).answer!;
  expect(programRequest(program, { ...state, puzzle: { ...state.puzzle, answer } }, 'judge').state).toEqual({ shade });
});

it('resolves a ring using only the current cell map even if its key looks like a slot or matches an edge and vertex', () => {
  const store = session();
  const problem = createEmptyElements();
  const run = (file: string, cellId: string) => {
    expect(store.getState().importPuzzle(file)).toBe(true);
    const { grid, topology, useTopology } = store.getState();
    problem.numbers.clue = { cellId, id: 'n', position: 'center', size: 'medium', color: '#000', value: '1,1', layer: 'problem' };
    const state = { grid, topology, useTopology, currentSchemaId: null, puzzle: { problem, answer: createEmptyElements() } };
    return ringProblem(constraints, programRequest(program, state, 'judge').puzzle).clues;
  };
  const file = JSON.stringify(opaque);
  expect(run(file, 'a|b')).toEqual([[0, [1, 1]]]);
  const renamed = file.replaceAll('"a|b"', '"42"');
  expect(run(renamed, '42')).toEqual([[0, [1, 1]]]);
  const moved = renamed.replaceAll('"42"', '"swap"').replaceAll('"cell-0-0"', '"42"').replaceAll('"swap"', '"cell-0-0"');
  expect(run(moved, '42')).toEqual([[1, [1, 1]]]);
  expect(() => run(moved, 'cell-1-0')).toThrow();
});

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const other = { ...puzzle, clues: [[1, [1]]] };
const body = JSON.stringify([puzzle, other]);
const examplesFile = { key: description.key, sha256: createHash('sha256').update(body).digest('hex') };
const entry = { ...pack.collection[0], examplesFile };
const numbered = { ...pack, examples: 2, collection: [entry],
  records: [{ ...pack.records[0], examples: { base: 2, variants: 0 } }] };

function serveCollection() {
  vi.stubGlobal('crypto', webcrypto);
  const fetcher = vi.fn(async () => new Response(body));
  vi.stubGlobal('fetch', fetcher);
  vi.stubGlobal('Worker', class {
    onmessage!: (e: { data: unknown }) => void;
    postMessage() { this.onmessage({ data: { id: 1, result: description } }); }
    terminate() {}
  });
  return fetcher;
}

it('checks the installed collection before using the requested ordinal, including after a retry', async () => {
  const installed = readRuleRuntime(numbered, puzzleKitHost, 'tapa');
  const [active] = installed.programs;
  const stats = catalogSummary(attachRuntime(localPresets(), installed)).numbered;
  expect(stats.tapa.examples).toBe(2);
  expect(stats.tapaWithoutDigest.examples).toBe(0);
  const fetcher = serveCollection();
  const { signal } = new AbortController();
  expect(() => exampleFile(active, { ...description, key: 'other' })).toThrow();
  for (const wrong of [JSON.stringify([other, puzzle]), JSON.stringify([other, other]), body + ' ']) {
    fetcher.mockResolvedValueOnce(new Response(wrong));
    await expect(loadCollectionExample(active, 1, signal)).rejects.toThrow('Mismatched example file');
  }
  expect((await loadCollectionExample(active, 1, signal)).board?.sample).toEqual(sample);
  expect((await loadCollectionExample(active, 2, signal)).board?.sample).toEqual(ringSample(other, program.board!));
  expect(active.board?.sample).toBeUndefined();
});

it('accepts a previous export without file metadata but rejects malformed or partial metadata', async () => {
  const read = (collection: unknown[]) => readRuleRuntime({ ...pack, collection }, puzzleKitHost, 'tapa');
  const old = read(pack.collection).programs[0];
  serveCollection().mockResolvedValueOnce(new Response(JSON.stringify([puzzle])));
  expect((await loadCollectionExample(old, 1, new AbortController().signal)).board?.sample).toEqual(sample);
  for (const file of [null, {}, { ...examplesFile, key: '../data' }, { ...examplesFile, key: '' },
    { ...examplesFile, sha256: '0' }, { ...examplesFile, sha256: 'X'.repeat(64) }]) {
    expect(() => read([{ ...entry, examplesFile: file }])).toThrow();
  }
  const copy = { ...pack.records[0], id: 'another', solver: { ...pack.records[0].solver, genre: 'another' } };
  const another = { ...pack.collection[0], id: 'another', no: 2 };
  for (const second of [another, { ...another, examplesFile }]) {
    const changed = { ...pack, examples: 2, records: [copy, pack.records[0]], collection: [entry, second] };
    expect(() => readRuleRuntime(changed, puzzleKitHost, 'tapa')).toThrow(/runtime\./);
  }
});

it('discards a collection if the user cancels while the file is being checked', async () => {
  const active = readRuleRuntime(numbered, puzzleKitHost, 'tapa').programs[0];
  const controller = new AbortController();
  serveCollection();
  vi.stubGlobal('crypto', { subtle: { digest: async (algorithm: string, bytes: ArrayBuffer) => {
    controller.abort(Error('Selection changed'));
    return webcrypto.subtle.digest(algorithm, bytes);
  } } });
  await expect(loadCollectionExample(active, 1, controller.signal)).rejects.toThrow('Selection changed');
});

it('distinguishes an expired example request from malformed data and stops its worker', async () => {
  vi.useFakeTimers();
  const terminate = vi.fn(), fetcher = vi.fn();
  vi.stubGlobal('Worker', class { postMessage = vi.fn(); terminate = terminate; });
  vi.stubGlobal('fetch', fetcher);
  const example = loadCollectionExample(program, 1, new AbortController().signal);
  vi.advanceTimersByTime(EXAMPLE_TIMEOUT_MS);
  await expect(example).rejects.toBeInstanceOf(ProgramTimeout);
  expect(terminate).toHaveBeenCalledOnce();
  expect(fetcher).not.toHaveBeenCalled();
});

it('isolates pending workers and rejects wrong IDs, failure envelopes, stale jobs and guessed filenames', async () => {
  const jobs: StubWorker[] = [];
  class StubWorker {
    postMessage = vi.fn();
    terminate = vi.fn();
    onmessage!: (ev: { data: unknown }) => void;
    constructor(public url: string) { jobs.push(this); }
  }
  vi.stubGlobal('Worker', StubWorker);
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  const controller = new AbortController();
  const { signal } = controller;
  for (const reply of [{ id: 2, result: {} }, { id: 1, failed: true }, { id: 1 }]) {
    const task = requestProgram(request, signal);
    const job = jobs.at(-1)!;
    expect(job.url).toBe('/rule-tapa/js/kit/worker.js');
    expect(job.postMessage).toHaveBeenCalledWith({ id: 1, request: { op: 'analyze', constraints, puzzle } });
    job.onmessage({ data: reply });
    await expect(task).rejects.toThrow();
    expect(job.terminate).toHaveBeenCalledOnce();
  }
  const store = session();
  const solved = runBoardSolve(store, { schemaId: null, program });
  jobs.at(-1)!.onmessage({ data: { id: 1, result: { status: 'none' } } });
  await solved;
  expect(store.getState()).toMatchObject({ solverBackend: 'rule-tapa', solverStatus: 'unsolvable' });
  const none = requestProgram(request, signal);
  jobs.at(-1)!.onmessage({ data: { id: 1, result: { status: 'none' } } });
  await expect(none).resolves.toEqual({ status: 'none', facts: {} });
  await expect(loadCollectionExample(program, 2, signal)).rejects.toThrow();
  const example = loadCollectionExample(program, 1, signal);
  const job = jobs.at(-1)!;
  controller.abort();
  job.onmessage({ data: { id: 1, result: description } });
  await expect(example).rejects.toThrow();
  expect(job.terminate).toHaveBeenCalledOnce();
  expect(fetcher).not.toHaveBeenCalled();
});

it('uses the playable area accepted by the ring provider at every sample and request boundary', () => {
  for (const [h, w] of [[40, 40], [50, 32], [32, 50], [50, 33], [41, 40], [50, 50], [1, 51], [0, 1]]) {
    const input = { h, w, cells: Array(h * w).fill(null) };
    const external = { ...puzzle, size: h, h, w, clues: [] };
    if (h < 1 || w > 50 || w * h > 1600) {
      expect(boardPlan(constraints, input)?.sample).toBeUndefined();
      expect(() => ringProblem(constraints, input)).toThrow();
      expect(() => ringSample(external, program.board!)).toThrow();
      expect(() => createProgramSession({ ...program, board: { ...program.board!, sample: input } }, 'Oversized', true)).toThrow();
    } else {
      expect(boardPlan(constraints, input)?.sample).toEqual(input);
      expect(ringSample(external, program.board!)).toEqual(input);
      expect(ringProblem(constraints, input)).toEqual(external);
    }
  }
  const ordinary = readRuleRuntime(shading, puzzleKitHost).programs[0].constraints;
  const full = { h: 50, w: 50, cells: Array(2500).fill(null) };
  expect(boardPlan(ordinary, full)?.sample).toEqual(full);
});

it('keeps the active board and its history when a size change or file exceeds the installed limits', () => {
  const store = session();
  const current = store.getState();
  const original = JSON.parse(current.exportPuzzle());
  const clue = Object.values(current.puzzle.problem.numbers)[0];
  expect(current.setRingClue(clue.cellId, '2')).toBe(true);
  const before = store.getState();
  for (const update of [{ rows: 50, cols: 33 }, { rows: 51 }, { cols: 1.5 }, { rows: 0 },
    { gridType: 'hex' as const }]) {
    current.newPuzzle(update);
    current.resizeGrid(update);
    current.setGrid(update);
    const grid = { ...original.grid, ...update };
    expect(current.importPuzzle(JSON.stringify({ ...original, grid }))).toBe(false);
    expect(() => prepareRuleBoard(program, grid, createEmptyElements())).toThrow('Unsupported board');
    expect(store.getState()).toBe(before);
  }
  current.undo();
  expect(programRequest(program, store.getState(), 'check').puzzle).toEqual(sample);
  current.resizeGrid({ rows: 50, cols: 32, marginTop: 1, marginRight: 1 });
  expect(store.getState().grid).toMatchObject({ rows: 50, cols: 32, marginTop: 1, marginRight: 1 });
  expect(programRequest(program, store.getState(), 'check').puzzle.cells).toHaveLength(1600);
});

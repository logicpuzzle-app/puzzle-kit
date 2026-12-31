import { createHash, webcrypto } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { combinationSeries, engineSeries } from '../../e2e/fixtures/engine-examples';
import elements from '../../e2e/fixtures/room-shading-set.json';
import { engineExampleFile, engineExample } from '../rule-kit/engineExamples';
import { puzzleKitHost } from '../rule-kit/host';
import { readRuleRuntime } from '../rule-kit/runtime';
import { loadProgramExample } from '../rule-kit/worker';
import { bindProgramCheck, hasProgramCheck } from '../rule-kit/programProvider';
import { assessProgram } from '../rule-kit/diagnostics/assess';
import { programRequest } from '../rule-kit/programCheck';
import { createProgramSession } from '../rule-kit/session';
import { attachRuntime, importRows } from '../rules/database';

const { entries, body, pack, record } = engineSeries();
const runtime = readRuleRuntime(pack, puzzleKitHost);
const [program] = runtime.programs;
const description = { id: program.doc.id, tools: ['region'], layers: ['shade'], composite: false,
  constraints: [...program.constraints].reverse() };

afterEach(() => vi.unstubAllGlobals());

function setup(data: string) {
  vi.stubGlobal('crypto', webcrypto);
  const fetcher = vi.fn(async () => new Response(data));
  vi.stubGlobal('fetch', fetcher);
  vi.stubGlobal('Worker', class {
    constructor(url: string) { expect(url).toBe('/rule-engine/js/solver.worker.js'); }
    onmessage!: (event: { data: unknown }) => void;
    postMessage(request: unknown) {
      expect(request).toEqual({ op: 'describe', puzzle: {}, constraints: program.constraints });
      this.onmessage({ data: description });
    }
    terminate() {}
  });
  return fetcher;
}

it('keeps only verified numbered boards on the checker of their original installation', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const loaded = readRuleRuntime(pack, puzzleKitHost);
  const source = loaded.programs[0];
  const file = new TextEncoder().encode(body);
  const pending = engineExample(source, 2, file.buffer);
  file.fill(0);
  const next = await pending;
  const other = await engineExample(program, 2, new TextEncoder().encode(body).buffer);
  const session = createProgramSession(next, 'Second', true);
  const state = session.store.getState();
  const signal = new AbortController().signal;
  let calls = 0;
  const release = bindProgramCheck(loaded, source, request => {
    calls++;
    expect(request.program).toBe(source);
    expect(request.board.puzzle).toBe(state.puzzle);
    return request.op === 'check' ? 'clear' : 'incorrect';
  });
  expect(hasProgramCheck(next)).toBe(true);
  expect(hasProgramCheck(other)).toBe(false);
  expect(hasProgramCheck({ ...next })).toBe(false);
  expect(hasProgramCheck(structuredClone(next))).toBe(false);
  await expect(assessProgram(next, state, 'check', signal)).resolves.toEqual({ partial: 'clear' });
  await expect(assessProgram(next, state, 'judge', signal)).resolves.toEqual({ ok: false });
  const original = next.board;
  next.board = { ...original };
  expect(hasProgramCheck(next)).toBe(false);
  await expect(assessProgram(next, state, 'check', signal)).rejects.toThrow('Inactive');
  next.board = original;
  const inFlight = assessProgram(next, state, 'check', signal);
  release();
  await expect(inFlight).rejects.toThrow('Stale');
  expect(hasProgramCheck(next)).toBe(false);
  expect(calls).toBe(3);
});

it('can open a matching installed example without starting a separate worker', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const other = readRuleRuntime(pack, puzzleKitHost);
  const source = other.programs[0];
  const worker = vi.fn();
  vi.stubGlobal('Worker', worker);
  const signal = new AbortController().signal;
  const read = vi.fn(() => new TextEncoder().encode(body));
  const close = bindProgramCheck(other, source, () => 'clear', read);
  const next = await loadProgramExample(source, 2, signal);
  expect(hasProgramCheck(next)).toBe(true);
  expect(next.board.sample?.borders).toEqual(entries[1].borders);
  expect(read).toHaveBeenCalledWith(signal);
  await expect(loadProgramExample(source, 0, signal)).rejects.toThrow('Missing');
  expect(read).toHaveBeenCalledTimes(1);
  close();
  for (const bytes of [new TextEncoder().encode(body + ' '), new Uint8Array(2_000_001)]) {
    const release = bindProgramCheck(other, source, () => 'clear', () => bytes);
    await expect(loadProgramExample(source, 1, signal)).rejects.toThrow(/example file/);
    release();
  }
  expect(worker).not.toHaveBeenCalled();
});

it('does not reopen an example from a replaced binding or a cancelled load', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const other = readRuleRuntime(pack, puzzleKitHost);
  const source = other.programs[0];
  const controller = new AbortController();
  const read = () => new TextEncoder().encode(body);
  const close = bindProgramCheck(other, source, () => 'clear', read);
  const pending = loadProgramExample(source, 1, controller.signal);
  close();
  const release = bindProgramCheck(other, source, () => 'clear', read);
  await expect(pending).rejects.toThrow('Inactive');
  const cancelled = loadProgramExample(source, 1, controller.signal);
  controller.abort();
  await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' });
  release();
});

it('uses only the installed program, complete description and base example numbers', async () => {
  const file = { ...record, name: 'Copy', id: 'another', solver: { ...record.solver, genre: 'another' },
    exampleDigest: '0'.repeat(64), examples: { base: 1000, variants: 0 } };
  const [entry] = attachRuntime({ rows: importRows(file), source: 'file' }, runtime).rows;
  expect(entry.program).toBe(program);
  expect(entry.program?.exampleDigest).toBe(record.exampleDigest);
  expect(entry.program?.examples).toEqual(record.examples);
  const request = setup(body);
  const { signal } = new AbortController();
  for (const n of [0, -1, NaN, 1.5, 3]) await expect(loadProgramExample(program, n, signal)).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
  const loaded = await loadProgramExample(entry.program!, 2, signal);
  expect(request).toHaveBeenCalledWith('/rule-engine/data/lots.json', {
    signal, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
  });
  const state = createProgramSession(loaded, 'Copy', true).store.getState();
  expect(programRequest(loaded, state, 'check').puzzle.borders).toEqual([1, 1, 0, 0]);
  expect(program.board?.sample?.borders).toEqual([0, 0, 0, 0]);
  expect((await loadProgramExample(program, 1, signal)).board?.sample).toEqual(program.board?.sample);
});

it('rejects stale or composite descriptors and never accepts a document path', () => {
  const mismatch = [...description.constraints, { type: 'relation', operator: 'other' }];
  for (const diff of [{ id: 'same-name' }, { composite: true }, { tools: [] }, { error: 'stale' },
    { layers: ['shade', 'value'] }, { constraints: mismatch }]) {
    expect(() => engineExampleFile(program, { ...description, ...diff })).toThrow();
  }
  for (const id of ['../data', 'a/b', 'custom', 'a?b', 'a%2fb']) {
    const changed = { ...program, doc: { ...program.doc, id } };
    expect(() => engineExampleFile(changed, { ...description, id })).toThrow();
  }
  for (const exampleDigest of [null, 'bad', undefined]) {
    const old = readRuleRuntime({ ...pack, records: [{ ...record, exampleDigest }] }, puzzleKitHost).programs[0];
    expect(old.exampleDigest).toBeUndefined();
    expect(old.board?.sample).toEqual(record.boardSample);
  }
});

it('checks the bytes, numbering, count, preview and every field of the selected puzzle', async () => {
  const signal = new AbortController().signal;
  setup(body + ' ');
  await expect(loadProgramExample(program, 2, signal)).rejects.toThrow('Mismatched');
  setup(' '.repeat(2_000_001));
  await expect(loadProgramExample(program, 2, signal)).rejects.toThrow('Oversized');
  const [a, b] = entries;
  for (const data of [[a], [a, a], [b, a], [a, { ...b, genre: 'other' }], [a, { ...b, variants: ['plus'] }],
    [a, { ...b, cells: [0, null, null, null] }], [a, { ...b, borders: [1, 0] }], [a, { ...b, answer: [] }]]) {
    const input = JSON.stringify(data);
    setup(input);
    const exampleDigest = createHash('sha256').update(input).digest('hex');
    await expect(loadProgramExample({ ...program, exampleDigest }, 2, signal)).rejects.toThrow();
  }
  setup(body);
  const changed = { ...program, board: { ...program.board!, sample: { ...record.boardSample, borders: [1, 1, 0, 0] } } };
  await expect(loadProgramExample(changed, 1, signal)).rejects.toThrow('Unrepresentable');
});

it('also validates ordinary element-based examples with room numbers', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const [source] = elements.records;
  const first = { genre: source.id, n: 1, ...source.boardSample };
  const second = { ...first, n: 2, cells: first.cells.map(() => null) };
  const bytes = new TextEncoder().encode(JSON.stringify([first, second]));
  const exampleDigest = createHash('sha256').update(bytes).digest('hex');
  const runtime = readRuleRuntime({ ...elements, examples: 2,
    records: [{ ...source, exampleDigest, examples: { base: 2, variants: 0 } }] }, puzzleKitHost);
  const current = await engineExample(runtime.programs[0], 2, bytes.buffer);
  await expect(engineExample(runtime.programs[0], 0, bytes.buffer)).rejects.toThrow('Missing program example');
  expect(current.board.sample?.cells).toEqual(second.cells);
  expect(current.board.sample?.borders).toEqual(first.borders);
});

it('links a shared provider genre only to its installed source and full rule set', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const { pack, file, body } = combinationSeries();
  const [installed] = readRuleRuntime(pack, puzzleKitHost).programs;
  const descriptor = { id: 'custom', tools: file.ruleSet.tools, layers: ['shade'], composite: false,
    constraints: installed.constraints, ruleSet: file.ruleSet };
  expect(engineExampleFile(installed, descriptor)).toBe('/rule-engine/data/kit/' + installed.exampleDigest + '.json');
  const changed = { ...file.ruleSet, rules: [] };
  expect(() => engineExampleFile(installed, { ...descriptor, ruleSet: changed })).toThrow();
  expect(() => engineExampleFile({ ...installed, exampleDigest: '../other' }, descriptor)).toThrow();
  const bytes = (value: string) => new TextEncoder().encode(value).buffer;
  const next = await engineExample(installed, 2, bytes(body));
  expect(next.board.sample?.cells).toEqual(file.data[1].cells);
  for (const invalid of [{ ...file, recordId: 'rule-9999' }, { ...file, ruleSet: changed },
    { ...file, source: 'other' }, file.data]) {
    const source = JSON.stringify(invalid);
    const exampleDigest = createHash('sha256').update(source).digest('hex');
    await expect(engineExample({ ...installed, exampleDigest }, 1, bytes(source))).rejects.toThrow('Mismatched');
  }
});

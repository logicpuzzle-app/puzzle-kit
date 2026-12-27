import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkEngineInput } from '../engine-input.ts';

export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const keyFor = spec => sha(JSON.stringify([spec.key, spec.program, spec.doc.id, spec.constraints, spec.number])).slice(0, 20);
const complete = '唯一解です。';
// These editors surface rule violations immediately, even without player marks.
const initialViolations = new Set(['nikakoku', 'nikakoku-mashu', 'pento-loop', 'road-planning', 'tetro-junction']);
const unfinished = '未完成です。ここまでの入力に矛盾はありません。';

// Parallel export from the same menu snapshot. Do not resolve by display name.
export function workbenchSeries({ dedicated, inputs, rows, menu }) {
  assert.equal(inputs.catalog, null);
  const enabled = rows.filter(r => r.route === 'embedded');
  const byKey = new Map(enabled.map(r => [r.key, r]));
  assert.equal(byKey.size, menu.embedded);
  assert.equal(enabled.length, byKey.size);
  assert.equal(dedicated.length, byKey.size);
  const programs = new Set();
  const entries = dedicated.flatMap(spec => {
    const row = byKey.get(spec.key);
    assert(row && row.family === 'engine' && row.program === spec.program);
    assert.equal(row.examples, spec.examples.base);
    assert(Number.isInteger(row.examples) && row.examples > 0 && Number.isInteger(spec.examples.variants) && spec.examples.variants >= 0 && Array.isArray(spec.constraints) && spec.constraints.length);
    assert(/^[a-z0-9][a-z0-9-]*$/.test(spec.doc.id) && spec.doc.id !== 'custom', 'Unsupported series ' + row.key);
    assert(!programs.has(spec.doc.id));
    programs.add(spec.doc.id);
    byKey.delete(spec.key);
    // Narrowfence 1 is already solved by fixed borders. Keep it and also
    // exercise the editor on a board which needs a player's input.
    const numbers = spec.doc.id === 'narrowfence' && row.examples >= 2 ? [1, 2] : [1];
    return numbers.map(number => ({
      ...spec, name: row.name, en: row.en, number, id: keyFor({ ...spec, number }), provider: inputs.engine,
    }));
  });
  assert.equal(byKey.size, 0);
  assert.equal(new Set(entries.map(s => s.id)).size, entries.length);
  return entries;
}

export function analyzeRequests({ constraints, puzzle, initial }, facts) {
  return [
    { op: 'analyze', constraints, puzzle },
    { op: 'judge', constraints, puzzle, state: facts },
    { op: 'check', constraints, puzzle, state: facts },
    { op: 'judge', constraints, puzzle, state: initial },
  ];
}

// The workbench returns its own format. None of these are Kit board files.
export function validateWorkbench(spec, run) {
  const { input, answer, analysis, judged, check, blank, labels } = run;
  assert.equal(run.number, spec.number);
  assert.deepEqual([run.key, run.id, run.program, run.provider], [spec.key, spec.id, spec.program, spec.provider]);
  assert.deepEqual([run.language, run.device, run.browser], ['ja', 'pc', 'chromium']);
  assert.deepEqual(input.constraints, spec.constraints);
  assert.equal(input.puzzle.genre, spec.doc.id);
  assert(Number.isInteger(input.puzzle.w) && input.puzzle.w > 0 && Number.isInteger(input.puzzle.h) && input.puzzle.h > 0);
  assert.equal(analysis.status, 'unique');
  const solvedAtOpen = spec.doc.id === 'narrowfence' && spec.number === 1;
  const expected = solvedAtOpen ? '正解です！' : initialViolations.has(spec.doc.id) ? '正解ではありません。' : unfinished;
  assert.deepEqual(labels, [expected, complete]);
  assert.equal(judged.solved, true);
  assert.equal(check.ok, true);
  assert.equal(blank.solved, solvedAtOpen);
  assert(Object.keys(input.initial).length && Object.values(input.initial).every(Array.isArray));
  assert.deepEqual(answer, analysis.facts);
  assert(Object.keys(answer).length && Object.values(answer).every(Array.isArray));
  assert(Object.values(answer).some(values => values.length));
  assert.equal(new Set(Object.values(run.images)).size, 3);
  assert.deepEqual(Object.keys(run.images).sort(), ['analyzed', 'empty', 'input']);
  for (const digest of [...Object.values(run.images), run.provider, run.index, run.source, run.wasm, ...(run.cli === null ? [] : [run.cli])])
    assert(/^[a-f0-9]{64}$/.test(digest));
}

const json = data => JSON.stringify(data, null, 2) + '\n';
const stages = ['input', 'empty', 'analyzed'];

export function buildWorkbenches(menu, directory, { put, checkRun, catalog, build, engineReport }) {
  const series = workbenchSeries(menu);
  assert.deepEqual(readdirSync(directory).toSorted(), series.map(s => s.id).toSorted());
  const engine = join(build, 'rule-engine');
  const index = sha(readFileSync(join(build, 'index.html')));
  assert.equal(sha(readFileSync(join(engine, 'manifest.json'))), menu.inputs.engine);
  assert.equal(sha(readFileSync(join(engine, 'js/wasm/kgen.wasm'))), engineReport.wasm);
  const byKey = new Map(catalog.map(row => [row.key, row]));
  return series.map(spec => {
    const folder = join(directory, spec.id);
    assert.deepEqual(readdirSync(folder).toSorted(), ['analyzed.png', 'empty.png', 'input.png', 'result.json']);
    const bytes = readFileSync(join(folder, 'result.json'));
    const run = JSON.parse(bytes.toString('utf8'));
    validateWorkbench(spec, run);
    assert.deepEqual([run.index, run.wasm, run.cli], [index, engineReport.wasm, engineReport.cli]);
    checkRun(run);
    const raw = readFileSync(join(engine, 'data', spec.doc.id + '.json'));
    assert.equal(sha(raw), run.source);
    const { genre, ...puzzle } = run.input.puzzle;
    checkEngineInput(spec, JSON.parse(raw.toString('utf8')), false)(spec.number, puzzle);
    const path = 'workbench/' + spec.id + '/';
    for (const stage of stages)
      put(path + stage + '.png', readFileSync(join(folder, stage + '.png')), run.images[stage]);
    put(path + 'input.json', json(run.input));
    put(path + 'answer.json', json(run.answer));
    put(path + 'result.json', bytes);
    const row = byKey.get(spec.key);
    (row.workbenches ??= []).push(spec.id);
    return {
      type: 'dedicated', code: row.key, key: spec.id, name: spec.name, en: spec.en, program: spec.program, genre,
      group: '専用画面', provider: 'engine', number: spec.number, rows: puzzle.h, cols: puzzle.w, path,
      labels: run.labels, initiallySolved: run.blank.solved, initialViolation: initialViolations.has(genre), status: '合格',
    };
  });
}

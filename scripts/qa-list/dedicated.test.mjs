import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { analyzeRequests, buildWorkbenches, sha, validateWorkbench, workbenchSeries } from './dedicated.mjs';

const constraints = [{ type: 'output', layer: 'shade' }];
const digest = sha('engine');
const inventory = (id = 'sample') => ({
  inputs: { engine: digest, catalog: null }, menu: { embedded: 1 },
  rows: [{ route: 'embedded', family: 'engine', key: 'rule', program: 'sample-prog', examples: 2, name: 'Example' }],
  dedicated: [{ key: 'rule', program: 'sample-prog', doc: { id }, constraints, examples: { base: 2, variants: 0 } }],
});
const runFor = spec => {
  const answer = { shade: [1, 0] };
  return {
    number: spec.number, key: spec.key, id: spec.id, program: spec.program, provider: spec.provider,
    language: 'ja', device: 'pc', browser: 'chromium', wasm: sha('wasm'), cli: null, index: sha('index'), source: digest,
    input: { constraints, puzzle: { genre: spec.doc.id, h: 1, w: 2 }, initial: { shade: [0, 0] } }, answer,
    blank: { solved: false }, analysis: { status: 'unique', facts: answer }, judged: { solved: true }, check: { ok: true },
    images: { input: sha('input'), empty: sha('empty'), analyzed: sha('analyzed') },
    labels: ['未完成です。ここまでの入力に矛盾はありません。', '唯一解です。'],
  };
};

test('only installed dedicated editors with traceable local sources can be covered', () => {
  const menu = inventory();
  const [first] = workbenchSeries(menu);
  assert.equal(first.number, 1);
  for (const id of ['../source', 'custom', 'missing/path']) assert.throws(() => workbenchSeries(inventory(id)));
  for (const update of [
    { dedicated: [] }, { inputs: { engine: digest, catalog: digest } },
    { rows: [...menu.rows, ...menu.rows] }, { rows: [{ ...menu.rows[0], route: 'board' }] },
    { dedicated: [{ ...menu.dedicated[0], program: 'different' }] },
    { dedicated: [{ ...menu.dedicated[0], constraints: [] }] },
  ]) assert.throws(() => workbenchSeries({ ...menu, ...update }));
});

test('initial judgement uses fixed marks, independently from analysis and answer verification', () => {
  const [one, two] = workbenchSeries(inventory('narrowfence'));
  assert.notEqual(one.id, two.id);
  const r = runFor(one);
  assert.throws(() => validateWorkbench(one, r));
  r.input.initial = { border: [1, 0] };
  r.labels[0] = '正解です！';
  r.blank.solved = true;
  validateWorkbench(one, r);
  validateWorkbench(two, runFor(two));
  const requests = analyzeRequests(r.input, r.answer);
  assert.deepEqual(requests.map(q => q.op), ['analyze', 'judge', 'check', 'judge']);
  assert.deepEqual(requests.map(q => q.state), [undefined, r.answer, r.answer, r.input.initial]);
  const [path] = workbenchSeries(inventory('nikakoku'));
  const empty = runFor(path);
  assert.throws(() => validateWorkbench(path, empty));
  empty.labels[0] = '正解ではありません。';
  validateWorkbench(path, empty);
});

test('reject a stale specimen, changed answer, verdict, runtime or reused capture', () => {
  const [spec] = workbenchSeries(inventory());
  const r = runFor(spec);
  validateWorkbench(spec, r);
  for (const fields of [
    { number: 2 }, { key: 'another' }, { source: null }, { provider: sha('other') }, { cli: 'wrong' },
    { language: 'en' }, { device: 'phone' }, { input: { ...r.input, constraints: [] } },
    { analysis: { ...r.analysis, status: 'unknown' } }, { images: { ...r.images, empty: r.images.input } },
    { answer: { shade: [0, 1] } }, { blank: { solved: true } }, { check: { ok: false } }, { judged: { solved: false } },
    { labels: ['正解です！', '唯一解です。'] }, { labels: [r.labels[0], '解がありません。'] },
  ]) assert.throws(() => validateWorkbench(spec, { ...r, ...fields }));
});

test('link each test to the right catalog row and reject different files or extra cases', t => {
  const build = mkdtempSync(join(tmpdir(), 'kit-qa-'));
  t.after(async () => {
    const { rm } = await import('node:fs/promises');
    await rm(build, { recursive: true });
  });
  const menu = inventory();
  const [spec] = workbenchSeries(menu);
  const run = runFor(spec);
  const source = JSON.stringify([1, 2].map(n => ({ ...run.input.puzzle, n })));
  run.source = sha(source);
  const cases = join(build, 'cases');
  const casePath = join('cases', spec.id);
  for (const dir of ['rule-engine/js/wasm', 'rule-engine/data', casePath]) mkdirSync(join(build, dir), { recursive: true });
  const write = (file, content) => writeFileSync(join(build, file), content);
  write('index.html', 'index');
  write('rule-engine/manifest.json', 'engine');
  write('rule-engine/data/sample.json', source);
  write('rule-engine/js/wasm/kgen.wasm', 'wasm');
  for (const key of Object.keys(run.images)) write(join(casePath, key + '.png'), key);
  const save = state => write(join(casePath, 'result.json'), JSON.stringify(state));
  save(run);
  function buildList() {
    const catalog = structuredClone(menu.rows);
    const files = [];
    const entries = buildWorkbenches(menu, cases, {
      put: (p, b, hash) => { if (hash) assert.equal(sha(b), hash); files.push(p); },
      catalog, checkRun: record => assert.equal(record.id, spec.id), build, engineReport: { wasm: run.wasm, cli: null },
    });
    assert.deepEqual(catalog[0].workbenches, [spec.id]);
    assert.equal(entries[0].code, 'rule');
    assert.equal(files.length, 6);
  }
  buildList();
  save({ ...run, source: sha('replaced') });
  assert.throws(buildList);
  save({ ...run, input: { ...run.input, puzzle: { ...run.input.puzzle, w: 3 } } });
  assert.throws(buildList, /Wrong Engine puzzle/);
  save(run);
  write(join(casePath, 'empty.png'), 'input');
  assert.throws(buildList);
  write(join(casePath, 'empty.png'), 'empty');
  write('cases/another', 'unlisted');
  assert.throws(buildList);
});

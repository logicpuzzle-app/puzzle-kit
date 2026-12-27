import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildWorkbenches } from './dedicated.mjs';

const read = file => JSON.parse(readFileSync(file, 'utf8'));
const stages = ['input', 'answer', 'changed'];
const routes = { preset: '標準の操作', board: 'Kitの盤面', embedded: '専用画面', manual: '手動確認' };
const needs = { layout: '盤面の形状', inputs: '入力の道具', layers: '解答レイヤー', mapping: '制約と操作の対応' };
const groups = { engine: 'Engine', tapa: 'Tapa', branches: '分岐例題' };
const unique = (array, field) => {
  const map = new Map(array.map(row => [row[field], row]));
  assert.equal(map.size, array.length, 'Duplicate ' + field);
  return map;
};

export function checkPackReport(report, family, selection, manifest) {
  assert.equal(report.family, family);
  assert.equal(report.selection, selection);
  assert.equal(report.manifest, manifest);
  assert.equal(report.status, 'complete');
  assert.deepEqual(report.failed, []);
  assert(report.programs > 0 && report.programs === report.series.length);
  assert.equal(report.programs, report.passed.programs);
  assert.equal(report.passed.examples, report.series.reduce((n, s) => n + s.examples, 0));
  assert.equal(report.passed.responses, report.series.reduce((n, s) => n + s.responses, 0));
  assert.equal(report.comparedWithCli, report.cli !== null);
  const base = unique(report.series, 'id');
  for (const record of base.values()) {
    assert(record.id && record.examples > 0 && record.responses > 0);
    for (const digest of [report.manifest, report.wasm, record.data, record.results, record.requests,
      ...(report.comparedWithCli ? [report.cli] : [])]) assert(/^[a-f0-9]{64}$/.test(digest));
  }
  return base;
}

export function checkPackBoards(boards, spec) {
  const { input, answer, changed } = boards;
  for (const file of [input, answer, changed]) {
    assert.equal(file.format, 'puzzle-kit/rule-board');
    assert.equal(file.mode, file === input ? 'edit' : 'play');
    assert.deepEqual(file.constraints, input.constraints);
    assert.deepEqual(file.branch, spec.branch ? { condition: spec.branch, number: spec.number } : null);
    assert.deepEqual(file.board.state.problem, input.board.state.problem);
    for (const key of ['grid', 'topologySettings', 'constraintSettings'])
      assert.deepEqual(file.board[key], input.board[key]);
  }
  const { gridType, rows, cols } = input.board.grid;
  assert.deepEqual([gridType, rows, cols], [spec.gridType, spec.rows, spec.cols]);
  assert.notDeepEqual(answer.board.state.answer, changed.board.state.answer);
}

export function buildPacks(directory, { put, checkRun, presets, workbenchBuild }) {
  const inventory = read(join(directory, 'menu.json'));
  const { inputs, menu, rows } = inventory;
  assert.equal(inputs.catalog, null);
  assert.equal(menu.total, rows.length);
  const manifests = { engine: inputs.engine, tapa: inputs.tapa };
  unique(rows, 'key');
  const standard = unique(presets, 'pid');
  const catalog = rows.map(row => {
    assert(/^[\w-]+$/.test(row.key) && Object.hasOwn(routes, row.route));
    if (row.pid) assert(standard.has(row.pid));
    return {
      ...row, code: row.key, group: routes[row.route], type: 'catalog', items: [],
      needs: row.needs.map(label => needs[label] || label),
    };
  });
  const entries = unique(catalog.filter(row => row.program), 'program');
  const samples = [];
  const counts = {};
  for (const [group, title] of Object.entries(groups)) {
    const family = group === 'tapa' ? 'tapa' : 'engine';
    const branch = group === 'branches';
    const report = read(join(directory, group + '.json'));
    const series = checkPackReport(report, family, branch ? 'branches' : 'sample', manifests[family]);
    const checked = new Map();
    const folder = join(directory, group);
    const images = join(directory, group + '-pc');
    const keys = readdirSync(folder);
    assert.deepEqual(keys.toSorted(), readdirSync(images).toSorted());
    for (const key of keys) {
      assert(/^[a-f0-9]{20}$/.test(key));
      const spec = read(join(folder, key, 'spec.json'));
      const run = read(join(images, key, 'result.json'));
      assert.equal(run.pid, key);
      assert.equal(spec.key, key);
      assert.equal(spec.family, family);
      assert.equal(!!spec.branch, branch);
      assert(Number.isInteger(spec.number) && spec.number >= 1 && (branch || spec.number === 1));
      const row = entries.get(spec.program);
      assert(row && row.family === family && (branch ? row.branches : row.route === 'board'));
      const record = series.get(spec.id);
      assert(record && record.examples === (branch ? row.branches : Math.min(2, row.examples)));
      checked.set(spec.id, (checked.get(spec.id) ?? 0) + 1);
      checkRun(run);
      assert.deepEqual(run.packs, manifests);
      assert.deepEqual([run.language, run.device, run.browser], ['ja', 'pc', 'chromium']);
      assert.deepEqual(run.files, spec.files);
      assert.equal(run.decisions[0], 'correct');
      assert(['incorrect', 'incompleteBorder'].includes(run.decisions[1]));
      assert(run.labels.length === 2 && run.labels.every(Boolean));
      assert.equal(new Set(stages.map(k => run.images[k].sha256)).size, stages.length);
      const path = 'packs/' + key + '/';
      const boards = {};
      for (const stage of stages) {
        const file = readFileSync(join(folder, key, stage + '.json'));
        boards[stage] = JSON.parse(file.toString('utf8'));
        put(path + stage + '.json', file, spec.files[stage]);
        put(path + stage + '.png', readFileSync(join(images, key, stage + '.png')), run.images[stage].sha256);
      }
      checkPackBoards(boards, spec);
      put(path + 'result.json', JSON.stringify({ spec, run }, null, 2));
      row.items.push(key);
      samples.push({
        type: 'pack', code: row.key, key, name: spec.name, en: spec.en, number: spec.number, branch: spec.branch,
        group: title, provider: family, change: spec.change, rows: spec.rows, cols: spec.cols, path,
        labels: run.labels, status: '合格', parent: row.name, program: spec.program,
      });
    }
    for (const s of series.values()) assert.equal(checked.get(s.id), branch ? s.examples : 1, s.id);
    counts[group] = { ...report.passed, compared: report.comparedWithCli };
    put('packs/' + group + '.json', JSON.stringify(report, null, 2));
  }
  const byKey = unique(samples, 'key');
  for (const row of catalog) {
    const tests = row.items.map(key => byKey.get(key));
    assert.equal(tests.filter(r => r.branch).length, row.branches);
    assert.equal(tests.filter(r => !r.branch).length, Number(row.route === 'board'));
    row.items.sort((a, b) => byKey.get(a).number - byKey.get(b).number);
  }
  const sort = (a, b) => a.name.localeCompare(b.name, 'ja', { numeric: true }) || a.code.localeCompare(b.code);
  const workbenches = workbenchBuild ? buildWorkbenches(inventory, join(directory, 'dedicated'), {
    put, checkRun, catalog, build: workbenchBuild, engineReport: read(join(directory, 'engine.json')),
  }).sort((a, b) => sort(a, b) || a.number - b.number) : undefined;
  return { manifests, counts, menu, catalog: catalog.sort(sort), samples: samples.sort(sort), workbenches };
}

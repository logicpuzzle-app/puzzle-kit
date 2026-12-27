// Join the actual screen runs with the files that produced them. A folder
// with missing or mismatched artifacts must never yield a green report.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPacks } from './packs.mjs';
import { issues, siteOrigin, validateFeatures } from './cases.mjs';
import { standardSamples } from '../../e2e/fixtures/native-samples.ts';

const [boardDir, pc, phone, output, ...groups] = process.argv.slice(2);
assert(boardDir && pc && phone && output && groups.length,
  'Usage: node scripts/qa-list/build.mjs BOARDS JA_PC EN_PHONE NEW_OUTPUT FEATURE_RUNS...');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const list = location => readdirSync(location, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name);
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const source = dirname(fileURLToPath(import.meta.url));
const sdk = read(join(source, '../solver-kit.lock.json'));
const kit = process.env.KIT_QA_REVISION;
assert(kit && /^[a-f0-9]{40}$/.test(kit), 'Supply the app commit in KIT_QA_REVISION');
const previous = process.env.KIT_QA_COMPARE ? read(process.env.KIT_QA_COMPARE) : undefined;
const same = new Set(previous?.records);
const published = siteOrigin(process.env.KIT_QA_SITE);
if (previous) assert(/^[a-f0-9]{40}$/.test(previous.revision) && Array.isArray(previous.records) &&
  previous.records.length > 0 && same.size === previous.records.length);
const fileList = {};
const environments = new Map();
const date = new Set();
let index;
let numImages = 0;
function checkRun(run) {
  index ??= run.index;
  assert(index && index === run.index, 'Mismatched builds');
  assert(Number.isFinite(Date.parse(run.timestamp)), 'Invalid date');
  if (environments.has(run.browser)) assert.equal(environments.get(run.browser), run.version, 'Different browser versions');
  date.add(run.timestamp);
  environments.set(run.browser, run.version);
}
function put(file, bytes, sha) {
  assert(/^[a-zA-Z0-9_./-]+$/.test(file) && !file.includes('..') && !file.startsWith('/') && !Object.hasOwn(fileList, file), file);
  assert(bytes.length > 0, file);
  const digest = hash(bytes);
  if (sha) assert.equal(digest, sha, file);
  if (file.endsWith('.png')) {
    assert.equal(bytes.readUInt32BE(0), 0x89504e47);
    assert(bytes.readUInt32BE(16) > 0 && bytes.readUInt32BE(20) > 0, file);
    numImages++;
  }
  fileList[file] = digest;
  const dest = join(output, file);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, bytes, { flag: 'wx' });
}
const names = {
  lines: '線', surfaces: '塗り', numbers: '数字', symbols: '記号', colClues: '列ヒント',
  rowClues: '行ヒント', clueCells: 'ヒントマス', ruleParameters: '条件', roomMap: '部屋情報',
};
const units = { lines: '本', surfaces: 'マス', numbers: '個', symbols: '個', colClues: '列', rowClues: '行',
  ruleParameters: '件', roomMap: '件' };
const counts = obj => Object.entries(obj).map(([key, n]) =>
  (names[key] ?? key) + n + (units[key] ?? '件')).join('、');
function location(point) {
  const kind = { cell: 'マス', vertex: '格子点', h: '横辺', v: '縦辺' }[point.type];
  assert(kind && Number.isInteger(point.row) && Number.isInteger(point.col));
  return kind + '（' + (point.row + 1) + '行' + (point.col + 1) + '列）';
}
function edit(m) {
  const [a, b] = m.points.map(location);
  if (m.layer === 'lines') return a + 'と' + b + 'を結ぶ線を消す';
  const label = m.layer === 'numbers' ? '数字「' + m.value + '」' : names[m.layer];
  return a + 'の' + label + (m.to ? 'を「' + m.to + '」に変える' : 'を消す');
}
const stages = ['input', 'solver', 'answer', 'answer-check', 'changed', 'changed-check'];
const boardFiles = ['input', 'answer', 'changed'];
const ids = list(boardDir);
assert.equal(ids.length, standardSamples.length);
assert.deepEqual(new Set(ids), new Set(list(pc)));
assert.deepEqual(new Set(ids), new Set(list(phone)));
mkdirSync(output);
const presets = ids.map(pid => {
  assert(/^[a-z0-9_-]+$/.test(pid));
  const path = 'standard/' + pid + '/';
  const row = read(join(boardDir, pid, 'check.json'));
  assert(pid === row.pid && row.complete && !row.changed.complete && row.changed.errors.length > 0);
  assert(row.sdk.status === 'ok' && row.sdk.answerKind === 'full');
  const runs = {};
  for (const [language, dir] of [['ja', pc], ['en', phone]]) {
    const folder = join(dir, pid);
    const run = read(join(folder, 'result.json'));
    checkRun(run);
    assert(run.pid === pid && run.language === language);
    const ja = language === 'ja';
    assert.equal(run.device, ja ? 'pc' : 'phone');
    assert.equal(run.browser, ja ? 'chromium' : 'webkit');
    assert.deepEqual(run.viewport, ja ? { width: 1280, height: 900 } : { width: 390, height: 844 });
    assert.deepEqual(run.labels, [ja ? '正解!' : 'Correct!', row.changed.undecided ?
      (ja ? '未確定' : 'Undecided') : (ja ? '不正解' : 'Incorrect')]);
    assert.equal(new Set(stages.map(s => run.images[s].sha256)).size, stages.length);
    for (const step of stages) {
      const image = readFileSync(join(folder, step + '.png'));
      assert.equal(image.readUInt32BE(16), run.viewport.width);
      assert.equal(image.readUInt32BE(20), run.viewport.height);
      put(path + language + '/' + step + '.png', image, run.images[step].sha256);
    }
    put(path + language + '/result.json', readFileSync(join(folder, 'result.json')));
    for (const key of boardFiles) {
      const bytes = readFileSync(join(boardDir, pid, key + '.json'));
      assert.equal(hash(bytes), run.files[key]);
      if (ja) put(path + key + '.json', bytes);
    }
    runs[language] = run.labels;
  }
  put(path + 'check.json', readFileSync(join(boardDir, pid, 'check.json')));
  return { ...row, path, runs, type: 'standard', code: row.recordId, name: row.ja,
    group: Object.keys(row.answer).map(k => names[k]).join('＋'), status: '合格',
    clues: counts(row.problem), marks: counts(row.answer), edit: edit(row.mutation),
    recent: !!previous && !same.has(row.recordId) };
});
assert.deepEqual(new Set(presets.map(p => p.code)), new Set(standardSamples));
assert.equal(new Set(presets.map(p => p.sdk.kind)).size, presets.length);
presets.sort((a, b) => a.name.localeCompare(b.name, 'ja'));
const sections = { APP: '基本操作', DB: 'ルールDB', ED: 'マスター', GRID: '盤面設定', SHAPE: '盤面の形状', IO: 'ファイルと共有',
  OUT: '印刷用出力', NP: 'ナンプレ生成', DRAW: '描画ツール', PAINT: 'ペイント', PLAY: 'プレイ', EDIT: '編集', PACK: '追加パック' };
const features = [];
for (const dir of groups) {
  for (const id of list(dir)) {
    assert(/^[a-z0-9_-]+$/.test(id));
    const folder = join(dir, id);
    const run = read(join(folder, 'result.json'));
    const path = 'features/' + id + '/';
    checkRun(run);
    assert(run.id === id && run.cases.length && run.browser === 'chromium');
    put(path + 'result.json', readFileSync(join(folder, 'result.json')));
    for (const [file, sha] of Object.entries(run.hashes)) {
      assert(/^[a-z0-9_-]+\.[a-z0-9]+$/.test(file));
      put(path + file, readFileSync(join(folder, file)), sha);
    }
    for (const item of run.cases) {
      assert([item.image, ...item.links].every(f => fileList[path + f]));
      const section = item.code.split('-')[0];
      assert(sections[section]);
      features.push({ ...item, group: sections[section], path, route: run.route, type: 'feature', lang: run.lang,
        issue: issues[item.code] });
    }
  }
}
validateFeatures(features, fileList);
const idx = item => Object.values(sections).indexOf(item.group);
features.sort((a, b) => idx(a) - idx(b) || a.code.localeCompare(b.code));
const packs = process.env.KIT_QA_PACKS ?
  buildPacks(process.env.KIT_QA_PACKS, { put, checkRun, presets, workbenchBuild: process.env.KIT_QA_WORKBENCH_BUILD }) : undefined;
const data = {
  packs, kit, sdk: sdk.version, sdkRevision: sdk.commit, index, site: published, previous: previous?.revision,
  started: [...date].sort().at(0), finished: [...date].sort().at(-1),
  environments: Object.fromEntries(environments), numImages, stages, boardFiles, presets, features,
};
put('cases.json', JSON.stringify(data, null, 2));
put('data.js', 'window.PUZZLE_QA = ' + JSON.stringify(data).replaceAll('<', '\\u003c') + ';\n' +
  'window.PUZZLE_QA_REPORT = "' + hash(JSON.stringify(fileList)) + '";\n');
for (const file of ['index.html', 'list.css', 'recheck.js', 'recheck-ui.js', 'list.js']) put(file, readFileSync(join(source, file)));
writeFileSync(join(output, 'checksums.json'), JSON.stringify(fileList, null, 2), { flag: 'wx' });
console.log(JSON.stringify({ standard: presets.length, features: features.length, packs: packs?.samples.length,
  dedicated: packs?.workbenches?.length, photos: numImages, revision: kit,
  issues: features.filter(f => f.status !== '合格').map(f => f.code), files: Object.keys(fileList).length }));

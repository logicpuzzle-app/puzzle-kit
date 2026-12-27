import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { installedBuild, offlineOrigin, serveRuleAssets } from '../../e2e/offline-rules.ts';
import { checkEngineInput } from '../engine-input.ts';
import { compare } from '../pack-provider.ts';
import { analyzeRequests, sha, validateWorkbench, workbenchSeries } from './dedicated.mjs';

const [build, menu, folder, ...only] = process.argv.slice(2);
assert(folder, 'Usage: node scripts/qa-list/workbench.mjs BUILD MENU OUTPUT [RULE...]');
const root = installedBuild(build), list = JSON.parse(readFileSync(menu, 'utf8'));
const index = sha(readFileSync(join(root, 'index.html')));
const engine = join(root, 'rule-engine');
assert.equal(sha(readFileSync(join(engine, 'manifest.json'))), list.inputs.engine);
const wasm = sha(readFileSync(join(engine, 'js/wasm/kgen.wasm')));
const native = process.env.RULE_KIT_TEST_ENGINE && resolve(process.env.RULE_KIT_TEST_ENGINE);
const cli = native ? sha(readFileSync(native)) : null;
const all = workbenchSeries(list);
const series = all.filter(r => !only.length || only.includes(r.key));
assert(series.length && only.every(key => series.some(r => r.key === key)));
const write = (dest, bytes) => writeFileSync(dest, bytes, { flag: 'wx', mode: 0o600 });
const metadata = row => JSON.stringify(row, null, 2) + '\n';
const url = key => offlineOrigin + '/rules/?rule=' + encodeURIComponent(key);
const main = { width: 1440, height: 1050 };

async function capture(browser, spec) {
  const raw = readFileSync(join(engine, 'data', spec.doc.id + '.json'));
  const source = sha(raw);
  const sameInput = checkEngineInput(spec, JSON.parse(raw.toString()), false);
  const ctx = await browser.newContext({ viewport: main, locale: 'ja-JP', serviceWorkers: 'block', deviceScaleFactor: 1 });
  try {
    const blocked = await serveRuleAssets(ctx, root);
    const page = await ctx.newPage(), errors = [];
    page.setDefaultTimeout(18000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => { if (response.status() >= 400) errors.push(response.status() + ' ' + new URL(response.url()).pathname); });
    await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'ja'));
    await page.goto(url(spec.key));
    await page.locator('.rule-catalog[aria-busy=false]').waitFor();
    assert.equal(await page.locator('#rule-heading').innerText(), spec.name);
    const total = spec.examples.base + spec.examples.variants;
    await page.getByRole('button', { name: '例題 ' + total + '問', exact: true }).click();
    const board = page.frameLocator('iframe.program-board');
    await board.locator('#answer-mode[aria-pressed=true]').waitFor();
    await board.locator('svg.board:visible').first().waitFor();
    const frame = page.frames().find(r => r.url() === offlineOrigin + '/rule-engine/kit/index.html');
    assert(frame, 'Missing installed editor');
    const number = page.locator('.program-pager input[type=number]');
    assert.equal(await number.inputValue(), '1');
    assert.equal(await number.getAttribute('max'), String(total));
    if (spec.number === 2) {
      await page.getByRole('button', { name: '次の例題', exact: true }).click();
      await page.waitForFunction(() => {
        const number = document.querySelector('.program-pager input');
        return number && number.value === '2' && !number.disabled;
      });
      await board.locator('#answer-mode[aria-pressed=true]').waitFor();
    }
    const snapshot = () => frame.evaluate(() => window.ruleKit.snapshot());
    const start = await snapshot();
    assert.equal(start.mode, 'answer');
    const { genre, ...content } = start.puzzle;
    assert.equal(genre, spec.doc.id);
    sameInput(spec.number, content);
    // A player starts with the provider's fixed marks. An empty JSON
    // object would erase the boundaries of unusable cells in some genres.
    const initial = await frame.evaluate(async ({ puzzle, constraints }) => {
      const provider = await import('/rule-engine/js/model.js');
      const info = await window.ruleKit.describe(constraints);
      if (info.id !== puzzle.genre) throw Error('Wrong constraint descriptor');
      return provider.initial(puzzle, info.layers);
    }, { puzzle: start.puzzle, constraints: spec.constraints });
    const input = { constraints: spec.constraints, puzzle: start.puzzle, initial };
    const shots = {}, images = {};
    async function shot(name) {
      await page.mouse.move(0, 0);
      await page.evaluate(() => document.fonts.ready);
      const view = await frame.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].filter(i => i.getClientRects().length).map(i => i.decode()));
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        const doc = document.documentElement;
        return { x: doc.scrollWidth - innerWidth, y: doc.scrollHeight - innerHeight };
      });
      assert(view.x <= 1 && view.y < 1600, JSON.stringify(view));
      if (view.y > 1) await page.setViewportSize({ width: main.width, height: page.viewportSize().height + view.y + 8 });
      await frame.evaluate(() => scrollTo(0, 0));
      const rect = await board.locator('svg.board:visible').first().boundingBox();
      assert(rect && rect.width > 60 && rect.height > 60 && rect.x >= 0 && rect.y >= 0 &&
        rect.x + rect.width <= main.width + 1 && rect.y + rect.height <= page.viewportSize().height + 1, JSON.stringify(rect));
      if (name !== 'input') {
        const verdict = await board.locator(name === 'empty' ? '#result' : '#evaluation-result').boundingBox();
        assert(verdict && verdict.width > 0 && verdict.height > 0 && verdict.x >= 0 && verdict.y >= 0 &&
          verdict.x + verdict.width <= main.width + 1 && verdict.y + verdict.height <= page.viewportSize().height + 1,
          'Verdict outside screenshot ' + JSON.stringify(verdict));
      }
      shots[name] = await page.screenshot({ animations: 'disabled', caret: 'hide' });
      images[name] = sha(shots[name]);
    }
    await shot('input');
    await board.locator('#check').click();
    await board.locator('#result').filter({ hasText: /正解|未完成|完成できません/ }).waitFor({ timeout: 90000 });
    const empty = await board.locator('#result').innerText();
    assert.deepEqual((await snapshot()).answer, start.answer);
    await shot('empty');
    await board.locator('#evaluation-mode').click();
    await board.locator('#analyze').click();
    await board.locator('#evaluation-result').filter({ hasText: /唯一解です。|解がありません。|確定は/ }).waitFor({ timeout: 180000 });
    const label = await board.locator('#evaluation-result').innerText();
    await shot('analyzed');
    assert.deepEqual((await snapshot()).puzzle, input.puzzle);
    // Use the documented workbench API from this frame. Do not construct a solution.
    const invoke = request => frame.evaluate(async q => {
      let timer;
      try {
        return await Promise.race([
          window.ruleKit.invoke(q),
          new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Timeout: ' + q.op)), 180000); }),
        ]);
      } finally { clearTimeout(timer); }
    }, request);
    const analysis = await invoke({ op: 'analyze', constraints: input.constraints, puzzle: input.puzzle });
    const answer = analysis.facts;
    const requests = analyzeRequests(input, answer);
    const judged = await invoke(requests[1]);
    const check = await invoke(requests[2]);
    const blank = await invoke(requests[3]);
    const reply = [analysis, judged, check, blank];
    if (native) compare(requests.map((request, i) => ({ request, result: reply[i], number: spec.number })), native, 'engine');
    const run = {
      number: spec.number, key: spec.key, id: spec.id, program: spec.program, provider: spec.provider, source, index, wasm, cli,
      timestamp: new Date().toISOString(), browser: browser.browserType().name(), version: browser.version(),
      device: 'pc', language: 'ja', labels: [empty, label], input, analysis, answer, judged, check, blank, images,
    };
    assert.deepEqual(blocked, []); assert.deepEqual(errors, []);
    validateWorkbench(spec, run);
    const out = join(folder, spec.id);
    mkdirSync(out);
    for (const [key, bytes] of Object.entries(shots)) write(join(out, key + '.png'), bytes);
    write(join(out, 'result.json'), metadata(run));
    console.log(spec.key, spec.name, spec.number, empty, label);
  } finally { await ctx.close(); }
}

mkdirSync(folder, { mode: 0o700 });
const browser = await chromium.launch();
const failed = [];
try {
  async function next() {
    while (series.length) {
      const spec = series.shift();
      try { await capture(browser, spec); }
      catch (error) { failed.push(spec.key); console.error('FAIL', spec.key, String(error.stack).slice(0, 950)); }
    }
  }
  await Promise.all([next(), next()]);
} finally { await browser.close(); }
assert(!failed.length, 'Incomplete series: ' + failed.join(', '));

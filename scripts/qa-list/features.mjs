import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { offlineOrigin, serveRuleAssets } from '../../e2e/offline-rules.ts';
import { point } from '../../e2e/canvas-point.ts';
import { suites } from './registry.mjs';
import './start.mjs';
import './npgen.mjs';
import './editor.mjs';
import './geometry.mjs';
import './exchange.mjs';
import './paint.mjs';
import './play.mjs';

const [build, boards, output, ...filters] = process.argv.slice(2);
assert(build && boards && output, 'Usage: node scripts/qa-list/features.mjs BUILD BOARDS NEW_OUTPUT [GROUP ...]');
const root = realpathSync(build);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const index = digest(readFileSync(join(root, 'index.html')));
const device = { width: 1440, height: 972 };
const write = (path, bytes) => writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 });
async function browserTest(browser, id, { route, run, lang = 'ja', viewport = device, clipboard }) {
  const context = await browser.newContext({
    viewport, locale: lang === 'ja' ? 'ja-JP' : 'en-US', reducedMotion: 'reduce', offline: true,
    serviceWorkers: 'block', acceptDownloads: true, deviceScaleFactor: 1,
  });
  const blocked = await serveRuleAssets(context, root);
  const errors = [];
  try {
    await context.addInitScript(({ lang, clipboard }) => {
      if (!localStorage.getItem('puzzlekit-language')) localStorage.setItem('puzzlekit-language', lang);
      const original = document.execCommand?.bind(document);
      document.execCommand = (command, ...args) => command.toLowerCase() === 'copy' ? false : original?.(command, ...args) ?? false;
      // This never touches the host clipboard, including in the success case.
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: clipboard === 'missing' ? undefined : {
          async writeText(text) {
            if (clipboard !== 'ok') throw new DOMException('Clipboard permission denied', 'NotAllowedError');
            window.qaCopied = text;
          },
        },
      });
    }, { lang, clipboard });
    const page = await context.newPage();
    page.setDefaultTimeout(14_000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', r => { if (r.status() >= 400) errors.push(String(r.status()) + ' ' + new URL(r.url()).pathname); });
    const button = (name, scope = page) => scope.getByRole('button', { name, exact: true }).first();
    const text = (value, scope = page) => scope.getByText(value, { exact: true }).first();
    const title = (value, exact = true) => page.getByTitle(value, { exact }).first();
    const canvas = page.locator('#puzzle-canvas');
    const tap = async (x, y) => {
      const pos = await point(page, x, y);
      await page.mouse.click(pos.x, pos.y);
    };
    const drag = async (...positions) => {
      let down = false;
      for (const [x, y] of positions) {
        const pos = await point(page, x, y);
        await page.mouse.move(pos.x, pos.y, { steps: down ? 12 : 1 });
        if (!down) { await page.mouse.down(); down = true; }
      }
      await page.mouse.up();
    };
    const download = async control => {
      const [file] = await Promise.all([page.waitForEvent('download'), control.click()]);
      return readFileSync(await file.path());
    };
    const master = () => download(title('保存 (Ctrl+S)'));
    const input = (pid, kind = 'input') => readFileSync(join(boards, pid, kind + '.json'));
    const upload = async (control, name, buffer) => {
      const [picker] = await Promise.all([page.waitForEvent('filechooser'), control.click()]);
      await picker.setFiles({ name, mimeType: 'application/json', buffer });
    };
    const files = new Map(), cases = [];
    const save = (key, bytes) => {
      assert(/^[a-z\d][a-z\d._-]*$/.test(key) && !files.has(key) && bytes.length);
      files.set(key, bytes);
      return key;
    };
    async function record(code, name, action, expected, actual, links = [], status = '合格', aim = 'body') {
      assert(/^[A-Z]+-\d\d$/.test(code) && !cases.some(x => x.code === code));
      for (const file of links) assert(files.has(file), file);
      await page.locator(aim).first().waitFor();
      await page.mouse.move(1, 1);
      const size = await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].filter(i => i.getClientRects().length).map(i => i.decode()));
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        return { width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight };
      });
      assert(size.width <= page.viewportSize().width + 1, 'Horizontal overflow in ' + code);
      assert.equal(errors.length, 0, errors.join('\n'));
      assert.deepEqual(blocked, []);
      const image = save(code.toLowerCase() + '.png',
        await page.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css', fullPage: true }));
      cases.push({ code, name, action, expected, actual, status, image, links, view: page.viewportSize(), size });
      console.log(code, name, status);
    }
    await page.goto(offlineOrigin + route);
    await page.locator('button:visible').first().waitFor();
    try {
      await run({ output, page, button, text, title, tap, drag, canvas, download, master, upload, input, save, record, errors });
    } catch (error) {
      console.error(id, errors, blocked, (await page.locator('body').innerText()).slice(-360));
      throw error;
    }
    assert(cases.length);
    assert.deepEqual(errors, []);
    assert.deepEqual(blocked, []);
    const folder = join(output, id);
    mkdirSync(folder);
    const hashes = {};
    for (const [key, bytes] of files) {
      write(join(folder, key), bytes);
      hashes[key] = digest(bytes);
    }
    write(join(folder, 'result.json'), JSON.stringify({ id, route, index, lang, cases, hashes, timestamp: new Date(),
      browser: browser.browserType().name(), version: browser.version() }, null, 2));
  } finally {
    await context.close();
  }
}

for (const key of filters) assert(suites.has(key), 'Unknown group: ' + key);
mkdirSync(output, { mode: 0o700 });
const browser = await chromium.launch();
const failed = [];
try {
  for (const key of filters.length ? filters : suites.keys()) {
    try { await browserTest(browser, key, suites.get(key)); }
    catch (error) {
      console.error('FAIL', key, String(error.stack).slice(0, 810));
      failed.push(key);
    }
  }
} finally {
  await browser.close();
}
assert(!failed.length, 'Incomplete groups: ' + failed.join(', '));

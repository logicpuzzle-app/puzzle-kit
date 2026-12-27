import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, webkit, type Locator, type Page } from '@playwright/test';
import { offlineOrigin, serveRuleAssets } from '../e2e/offline-rules.ts';

const [dist, input, output, language, device, ...selection] = process.argv.slice(2);
assert(dist && input && output && ['ja', 'en'].includes(language) && ['pc', 'phone'].includes(device),
  'Usage: node scripts/qa-preset-screens.ts BUILD BOARDS NEW_OUTPUT ja|en pc|phone [PID ...]');
const root = realpathSync(dist);
const hash = (data: Buffer) => createHash('sha256').update(data).digest('hex');
const index = hash(readFileSync(join(root, 'index.html')));
const ids = selection.length ? selection : readdirSync(input, { withFileTypes: true })
  .filter(entry => entry.isDirectory()).map(entry => entry.name);
assert(ids.length && new Set(ids).size === ids.length && ids.every(id => /^[a-z0-9_-]+$/.test(id)));
const ja = language === 'ja';
const mobile = device === 'phone';
const viewport = mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 };
const button = (scope: Page | Locator, jp: string, en: string) =>
  scope.getByRole('button', { name: ja ? jp : en, exact: true }).first();
const click = (target: Locator) => mobile ? target.tap() : target.click();

async function capture(page: Page) {
  await page.mouse.move(2, 2);
  const box = await page.locator('#puzzle-canvas').evaluate(async canvas => {
    await document.fonts.ready;
    await Promise.all(Array.from(document.images).filter(image => image.getClientRects().length)
      .map(image => image.decode()));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const rect = canvas.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height, page: document.documentElement.scrollWidth };
  });
  assert(box.page <= viewport.width + 1 && box.width > 0 && box.height > 0 &&
    box.x < viewport.width && box.x + box.width > 0 && box.y < viewport.height && box.y + box.height > 0,
    'Board not visible or page overflow: ' + JSON.stringify(box));
  const bytes = await page.screenshot({ animations: 'disabled', scale: 'css', caret: 'hide' });
  return { box, bytes, sha256: hash(bytes) };
}

mkdirSync(output, { mode: 0o700 });
const browser = await (mobile ? webkit : chromium).launch();
async function run(pid: string) {
  const source = join(input, pid);
  const test = JSON.parse(readFileSync(join(source, 'check.json'), 'utf8'));
  assert.equal(test.pid, pid);
  const context = await browser.newContext({
    // As in playwright.rules.config.ts, WebKit rejects even fulfilled navigations
    // in offline mode. serveRuleAssets blocks every non-build request in both.
    offline: !mobile, serviceWorkers: 'block', viewport, hasTouch: mobile, isMobile: mobile,
    acceptDownloads: true, locale: ja ? 'ja-JP' : 'en-US', reducedMotion: 'reduce', deviceScaleFactor: 1,
  });
  const blocked = await serveRuleAssets(context, root);
  const errors: string[] = [];
  const sdk = new Set<string>();
  const screens = new Map<string, Awaited<ReturnType<typeof capture>>>();
  const labels: string[] = [];
  const files: Record<string, string> = {};
  let step = 'catalog';
  try {
    await context.addInitScript(lang => localStorage.setItem('puzzlekit-language', lang), language);
    const page = await context.newPage();
    page.setDefaultTimeout(30_000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (/^\/rule-(catalog|tapa|engine)/.test(path)) errors.push('Rule pack request: ' + path);
      if (path.startsWith('/solver-kit/')) sdk.add(path);
    });
    page.on('response', r => { if (r.status() >= 400) errors.push(String(r.status()) + ' ' + r.url()); });
    const bar = page.locator('.rule-workspace-bar');
    const catalog = page.locator('.rule-catalog[aria-busy=false]');
    const canvas = page.locator('#puzzle-canvas');
    await page.goto(offlineOrigin + '/rules/?source=presets');
    for (const kind of ['input', 'answer', 'changed']) {
      step = kind + ' import';
      await catalog.waitFor();
      const buffer = readFileSync(join(source, kind + '.json'));
      files[kind] = hash(buffer);
      await page.locator('.rule-db-bar input[type=file]').setInputFiles({
        name: kind + '.json', buffer, mimeType: 'application/json',
      });
      await canvas.waitFor();
      assert.equal(await bar.locator('strong').innerText(), test[language]);
      const mode = kind === 'input' ? button(bar, '作問', 'Editor') : button(bar, '解答', 'Player');
      assert.equal(await mode.getAttribute('aria-pressed'), 'true');
      step = kind + ' save';
      const [download] = await Promise.all([
        page.waitForEvent('download'), click(button(bar, 'ルール付き保存', 'Save with rules')),
      ]);
      const saved = JSON.parse(readFileSync(await download.path(), 'utf8'));
      const original = JSON.parse(buffer.toString('utf8'));
      for (const field of ['set', 'format', 'mode', 'version']) assert.deepEqual(saved[field], original[field], field);
      for (const field of ['grid', 'constraintSettings', 'topologySettings', 'state'])
        assert.deepEqual(saved.board[field], original.board[field], field);
      screens.set(kind, await capture(page));
      if (kind === 'input') {
        step = 'solver-kit';
        assert.equal(sdk.size, 0);
        await click(button(page, '解く', 'Solve'));
        await canvas.locator('.solver-layer > *').first().waitFor({ state: 'attached', timeout: 60_000 });
        assert([...sdk].some(path => path.endsWith('.wasm')));
        screens.set('solver', await capture(page));
      } else {
        step = kind + ' check';
        await click(button(page, '解答をチェック', 'Check Answer'));
        const label = kind === 'answer' ? (ja ? '正解!' : 'Correct!') :
          test.changed.undecided ? (ja ? '未確定' : 'Undecided') : (ja ? '不正解' : 'Incorrect');
        const result = page.getByText(label, { exact: true }).first();
        await result.waitFor();
        labels.push(await result.innerText());
        if (kind === 'changed') {
          const message = test.changed.errors[0][language];
          await page.getByText(message, { exact: false }).first().waitFor();
        }
        screens.set(kind + '-check', await capture(page));
        await click(button(page, '閉じる', 'Close'));
      }
      if (kind !== 'changed') await click(button(bar, '一覧に戻る', 'Back to rules'));
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(blocked, []);
    assert.equal(new Set(Array.from(screens.values(), item => item.sha256)).size, screens.size);
    const folder = join(output, pid);
    mkdirSync(folder);
    const images = Object.fromEntries([...screens].map(([key, { box, bytes, sha256 }]) => {
      writeFileSync(join(folder, key + '.png'), bytes, { flag: 'wx' });
      return [key, { box, sha256 }];
    }));
    writeFileSync(join(folder, 'result.json'), JSON.stringify({
      pid, language, device, viewport, index, timestamp: new Date(), browser: browser.browserType().name(),
      version: browser.version(), labels, sdk: [...sdk], files, images,
    }, null, 2), { flag: 'wx' });
    console.log(pid, ...labels);
  } catch (error) {
    console.error(pid, step, errors, blocked);
    throw error;
  } finally {
    await context.close();
  }
}

try {
  const failures = [];
  for (const pid of ids) {
    try { await run(pid); }
    catch (error) {
      console.error(pid, String(error).slice(0, 500));
      failures.push(pid);
      if (failures.length === 3) break;
    }
  }
  assert.deepEqual(failures, [], 'Incomplete capture: ' + failures.join(', '));
} finally {
  await browser.close();
}

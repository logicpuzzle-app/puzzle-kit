import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { chromium, type Browser, type Locator, type Page } from '@playwright/test';
import { installedBuild, offlineOrigin, ruleAsset, serveRuleAssets } from '../e2e/offline-rules.ts';
import { compareScreens, screenOptions } from './rule-screen-options.ts';

const options = screenOptions(process.argv.slice(2));
const hash = (data: Buffer) => createHash('sha256').update(data).digest('hex');
const write = (name: string, bytes: Buffer | string) =>
  writeFileSync(join(options.output, name), bytes, { flag: 'wx', mode: 0o600 });

function build(directory: string) {
  const root = installedBuild(directory);
  const fingerprint = (path: string) => {
    const file = ruleAsset(root, new URL(path, offlineOrigin), 'GET');
    assert(file);
    return hash(readFileSync(file.path));
  };
  return { root, inputs: {
    index: fingerprint('/'), engine: fingerprint('/rule-engine/manifest.json'), tapa: fingerprint('/rule-tapa/manifest.json'),
  } };
}

async function launchExample(page: Page, kit: boolean, ja: boolean) {
  await page.goto(offlineOrigin + options.route);
  await page.locator('.rule-catalog[aria-busy=false]').waitFor();
  assert.equal(await page.locator('.rule-db-error').count(), 0, 'Catalog failed to load');
  const current = await page.locator('.rule-results [aria-current=true] code').textContent();
  assert(current?.split(' · ').includes(options.rule), 'Unexpected rule');
  const panel = page.locator(options.branch ? '.variant-preview' : kit ? '.rule-builtin' : '.rule-heading-row');
  const example = ja ? '例題を解く' : 'Play example';
  const direct = ja ? 'Kit本体で開く' : 'Open in Kit';
  if (options.branch) {
    const branch = page.locator('.variant-nodes [aria-current=true]');
    assert.equal(await branch.evaluate(el => el.closest('[data-branch]')?.getAttribute('data-branch')), options.branch);
    // Wait for the local tree to finish loading before reading its selector.
    if (kit) await panel.getByRole('button', { name: direct, exact: true }).waitFor();
  }
  const select = panel.locator('select');
  const numbered = !!await select.count();
  if (options.number && numbered) {
    const values = await select.locator('option').evaluateAll(items => items.map(option => option.getAttribute('value')));
    assert(values.includes(options.number), 'Example is missing from this series');
    await select.selectOption(options.number);
  } else if (kit && !numbered && (options.branch || options.number && options.number !== '1')) {
    throw Error('Cannot confirm the requested example number');
  }
  const number = numbered ? await select.inputValue() : options.number ?? '1';
  assert(/^[1-9][0-9]*$/.test(number) && Number.isSafeInteger(Number(number)), 'Invalid example number');
  const button = options.branch || kit ?
    panel.getByRole('button', { name: options.branch && kit ? direct : example, exact: true }) :
    panel.getByRole('button', { name: ja ? /^例題 [0-9]+問$/ : /^[0-9]+ examples$/ });
  await button.click();
  if (kit) {
    const canvas = page.locator('#puzzle-canvas');
    await canvas.waitFor();
    assert.equal(await page.locator('iframe.program-board').count(), 0);
    assert(!await select.isVisible(), 'Example selector still visible');
    const title = await page.locator('.rule-workspace-bar strong').innerText();
    if (numbered) assert(title.endsWith('#' + number), 'Incorrect example opened');
    return { board: canvas, number };
  }
  const frame = page.frameLocator('iframe.program-board');
  const pager = page.locator('.program-pager');
  const input = pager.locator('input[type=number]');
  const submit = pager.locator('button[type=submit]:enabled');
  await submit.waitFor();
  if (!numbered && await input.inputValue() !== number) {
    assert(Number(number) <= Number(await input.getAttribute('max')), 'Example outside embedded series');
    await input.fill(number);
    await submit.click();
    await submit.waitFor();
  }
  assert.equal(await input.inputValue(), number, 'Incorrect embedded example');
  assert.equal(await page.locator('.rule-db-error').count(), 0);
  const board = frame.locator('svg.board, svg[class*=grid], canvas, #board svg').first();
  await board.waitFor();
  return { board, number };
}

async function ready(board: Locator) {
  return board.evaluate(async element => {
    await document.fonts.ready;
    await Promise.all(Array.from(document.images, image => image.decode()));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
}

type View = { width: number; height: number };
async function capture(browser: Browser, root: string, language: string, viewport: View, kit: boolean, file: string) {
  const context = await browser.newContext({
    offline: true, serviceWorkers: 'block', viewport, hasTouch: viewport.width < 600,
    locale: language === 'ja' ? 'ja-JP' : 'en-US', reducedMotion: 'reduce', deviceScaleFactor: 1,
  });
  const errors: string[] = [];
  const blocked = await serveRuleAssets(context, root);
  try {
    await context.addInitScript(lang => localStorage.setItem('puzzlekit-language', lang), language);
    const page = await context.newPage();
    page.setDefaultTimeout(45_000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400) errors.push(new URL(response.url()).pathname);
    });
    const { board, number } = await launchExample(page, kit, language === 'ja');
    await page.mouse.move(2, 2);
    assert(await ready(board), 'Empty puzzle area');
    await ready(page.locator('body'));
    const box = await board.boundingBox();
    assert(box && box.x < viewport.width && box.y < viewport.height &&
      box.x + box.width > 0 && box.y + box.height > 0, 'Puzzle outside viewport');
    const bytes = await page.screenshot({ animations: 'disabled', caret: 'hide' });
    assert.deepEqual(errors, []);
    assert.deepEqual(blocked, []);
    write(file, bytes);
    return { bytes, entry: { file, number, mode: kit ? 'kit' : 'embedded', box, sha256: hash(bytes) } };
  } finally {
    await context.close();
  }
}

const before = build(options.before), after = build(options.after);
mkdirSync(dirname(options.output), { recursive: true });
mkdirSync(options.output, { mode: 0o700 });
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ offline: true, serviceWorkers: 'block' });
  const comparisons = [];
  for (const language of options.languages) for (const viewport of [{ width: 390, height: 855 }, { width: 1220, height: 920 }]) {
    const stem = language + '-' + viewport.width;
    const a = await capture(browser, before.root, language, viewport, options.from === 'kit', stem + '-before.png');
    const b = await capture(browser, after.root, language, viewport, true, stem + '-after.png');
    assert.equal(a.entry.number, b.entry.number, 'Different examples selected');
    const pair: [string, string] = [a.bytes.toString('base64'), b.bytes.toString('base64')];
    const { changed, pixels, image } = await page.evaluate(compareScreens, pair);
    const diff = stem + '-diff.png';
    write(diff, Buffer.from(image, 'base64'));
    comparisons.push({ language, viewport, before: a.entry, after: b.entry, changed, pixels, diff });
    console.log(stem, changed + '/' + pixels, 'changed pixels');
  }
  const result = { route: options.route, chromium: browser.version(), before: before.inputs, after: after.inputs, comparisons };
  write('comparison.json', JSON.stringify(result, null, 2) + '\n');
  const rows = comparisons.map(({ language, viewport, before, after, changed, pixels, diff }) =>
    `<h2>${language} · ${viewport.width} × ${viewport.height} · #${before.number} · ${changed} / ${pixels} pixels changed</h2>` +
    '<section>' + [before.file, after.file, diff].map((file, i) =>
      `<figure><figcaption>${['Before', 'After', 'Changes'][i]}</figcaption><a href="${file}"><img src="${file}" alt="${file}"></a></figure>`
    ).join('') + '</section>').join('\n');
  write('index.html', `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Puzzle Kit screen comparison</title><style>body{font:16px system-ui;margin:2rem;color:#162037}section{display:flex;gap:1rem;flex-wrap:wrap}figure{margin:0;flex:1 1 300px}figcaption{margin:.6rem 0}img{width:100%;max-width:640px;border:1px solid #d5d9df}h2{font-size:1.1rem;margin-top:2rem}</style>
<h1>Puzzle Kit</h1><p>${options.rule}${options.branch ? ' / ' + options.branch : ''} · ${options.from} → kit · <a href="comparison.json">Report</a></p>${rows}</html>`);
  console.log(join(options.output, 'index.html'));
  if (options.identical && comparisons.some(row => row.changed)) throw Error('Screens differ');
} finally {
  await browser.close();
}

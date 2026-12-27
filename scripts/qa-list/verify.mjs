import { verifyRecheck } from './verify-recheck.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, webkit } from '@playwright/test';

const dir = realpathSync(process.argv[2]);
const read = key => readFileSync(join(dir, key));
const files = JSON.parse(read('checksums.json'));
for (const [file, digest] of Object.entries(files)) {
  assert(/^[a-z0-9_./-]+$/i.test(file) && !file.includes('..') && !file.startsWith('/'));
  assert.equal(createHash('sha256').update(read(file)).digest('hex'), digest, file);
}
const rows = JSON.parse(read('cases.json'));
const keys = [...rows.presets.map(r => 'standard/' + r.pid), ...rows.features.map(r => 'feature/' + r.code)];
if (rows.packs) {
  keys.push(...rows.packs.samples.map(r => 'pack/' + r.key), ...rows.packs.catalog.map(r => 'catalog/' + r.key));
}
const screens = rows.packs?.workbenches;
if (screens) {
  const linked = rows.packs.catalog.flatMap(r => (r.workbenches ?? []).map(key => [key, r.key]));
  assert.deepEqual(linked.toSorted(), screens.map(r => [r.key, r.code]).toSorted());
  for (const row of screens) {
    for (const file of ['input', 'answer', 'result']) assert(files[row.path + file + '.json']);
    assert.deepEqual(JSON.parse(read(row.path + 'input.json')), JSON.parse(read(row.path + 'result.json')).input);
    assert.deepEqual(JSON.parse(read(row.path + 'answer.json')), JSON.parse(read(row.path + 'result.json')).answer);
    keys.push('dedicated/' + row.key);
  }
}
assert.equal(new Set(keys).size, keys.length);
const url = pathToFileURL(join(dir, 'index.html')).href;
const problems = rows.features.filter(row => row.status !== '合格');
for (const [engine, width, height] of [[chromium, 1440, 960], [webkit, 390, 844], [chromium, 320, 640]]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    const failures = [];
    page.on('pageerror', error => failures.push(error.message));
    page.on('requestfailed', request => failures.push(request.url()));
    await page.route(/^https?:/, route => route.abort());
    await page.goto(url);
    await page.locator('[data-tab=standard]').click();
    assert.equal(await page.locator('#cases a').count(), rows.presets.length);
    await page.locator('[data-view=en]').click();
    await page.locator('[data-pair=check]').click();
    await page.locator('[data-zoom]').first().click();
    await page.locator('#large').evaluate(img => img.decode());
    await page.locator('#zoom button').click();
    await page.locator('#search').fill('slitherlink');
    assert.equal(await page.locator('#details h2').innerText(), 'スリザーリンク');
    await page.locator('[data-show=issue]').click();
    assert.equal(await page.locator('#cases a').count(), problems.length);
    await page.locator('[data-tab=feature]').click();
    await page.locator('#about').click();
    await page.locator('#method button').click();
    const checked = width === 1440 ? keys : ['feature/PLAY-06', 'standard/sudoku', 'feature/SHAPE-10'];
    if (rows.packs) {
      const { catalog, samples } = rows.packs;
      await page.locator('[data-tab=pack]').click();
      assert.equal(await page.locator('#cases a').count(), samples.length);
      await page.locator('[data-compare=edit]').click();
      assert.match(await page.locator('#details img').last().getAttribute('src'), /changed\.png$/);
      await page.locator('[data-tab=catalog]').click();
      assert.equal(await page.locator('#cases a').count(), catalog.length);
      await page.locator('#filter').selectOption('tested');
      assert.equal(await page.locator('#cases a').count(), catalog.filter(r => r.items.length).length);
      if (width !== 1440) {
        checked.push(...['Engine', 'Tapa', '分岐例題'].map(g => 'pack/' + samples.find(s => s.group === g).key));
        checked.push('catalog/' + catalog.toSorted((a, b) => b.items.length - a.items.length)[0].key);
      }
    }
    if (screens?.length) {
      await page.locator('#filter').selectOption('screens');
      assert.equal(await page.locator('#cases a').count(), rows.packs.menu.embedded);
      await page.locator('[data-tab=dedicated]').click();
      assert.equal(await page.locator('#cases a').count(), screens.length);
      await page.locator('[data-initial=verdict]').click();
      assert.match(await page.locator('#details img').first().getAttribute('src'), /empty\.png$/);
      await page.locator('[data-initial=board]').click();
      assert.match(await page.locator('#details img').first().getAttribute('src'), /input\.png$/);
      await page.locator('#filter').selectOption('initial');
      assert.equal(await page.locator('#cases a').count(), screens.filter(r => r.initiallySolved).length);
      await page.locator('#filter').selectOption('');
      const screen = screens.find(r => r.number === 2) ?? screens[0];
      await page.locator('#cases a[href="#dedicated/' + screen.key + '"]').click();
      await page.locator('#details a[href="#catalog/' + screen.code + '"]').click();
      await page.locator('#details a[href="#dedicated/' + screen.key + '"]').click();
      await page.locator('#details a[href="#catalog/' + screen.code + '"]').waitFor();
      if (width !== 1440) {
        checked.push('catalog/' + screen.code, 'dedicated/' + screen.key, 'dedicated/' + screens[0].key);
      }
    }
    for (const key of checked) {
      const ok = await page.evaluate(async key => {
        if (location.hash !== '#' + key) {
          await new Promise(resolve => {
            window.addEventListener('hashchange', resolve, { once: true });
            location.hash = key;
          });
        }
        await document.fonts.ready;
        const imgs = [...document.querySelectorAll('#details img')];
        await Promise.all(imgs.map(img => img.decode()));
        const attached = [...document.querySelectorAll('#details .actions a[href^="#"]')];
        const valid = key.startsWith('catalog/') ? imgs.length === 0 :
          imgs.length > 0 && imgs.every(i => i.naturalWidth > 0);
        return valid && attached.every(a => a.hash.startsWith('#pack/') || a.hash.startsWith('#standard/') ||
          a.hash.startsWith('#catalog/') || a.hash.startsWith('#dedicated/')) &&
          document.documentElement.scrollWidth <= innerWidth &&
          document.querySelector('#cases a[aria-current]')?.getAttribute('href') === '#' + key;
      }, key);
      assert(ok, key + ' at width ' + width);
    }
    await verifyRecheck(page, rows);
    assert.deepEqual(failures, []);
    console.log(engine.name(), width, checked.length, 'detail views');
  } finally {
    await browser.close();
  }
}

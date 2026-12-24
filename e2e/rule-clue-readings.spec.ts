import { expect, requireRulePack, test } from './fixtures';

requireRulePack('tapa');

test('the selected reading preserves multi-digit numbers, separators and symbols through edits', async ({ page }, info) => {
  const sample = { topo: 'square', size: 3, h: 3, w: 3, clues: [[4, [11]], [1, [1, 1]]],
    items: [], params: [], m: 'shade' };
  let installed = false;
  await page.route('**/rule-tapa/manifest.json', async route => { installed = true; await route.continue(); });
  await page.route('**/rule-tapa/data/briquet.json', route => route.fulfill({ json: Array(100).fill(sample) }));
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=tapa-briquet');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
  await button('Play example').click();
  const hints = page.locator('#puzzle-canvas .ring-hints');
  const texts = (key: string) => hints.locator(`[aria-label="${key}"] text`);
  await expect(texts('11')).toHaveText(['11']);
  await expect(texts('1,1')).toHaveText(['1', '1']);
  await button('Editor').click();
  const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
  const box = (await grid.boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  if (info.project.use.hasTouch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  const label = 'Numbers or symbols, separated by commas';
  const field = page.getByRole('textbox', { name: label });
  const apply = button('Apply clue ' + label);
  await expect(field).toHaveValue('11');
  await field.fill('128');
  await apply.click();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(texts('11')).toHaveCount(1);
  await field.fill('１１、１２ ＋,？ 0 1 111 127');
  await apply.click();
  const entries = ['11', '12', '+', '?', '0', '1', '111', '127'];
  await expect(texts(entries.join(','))).toHaveText(entries);
  // Every text stays within its own slot and none share a rectangle.
  const bounds = await texts(entries.join(',')).evaluateAll(items => items.map(item => {
    const { x, y, width, height } = item.getBoundingClientRect();
    return { x, y, right: x + width, bottom: y + height };
  }));
  for (const [i, a] of bounds.entries()) {
    for (const b of bounds.slice(i + 1)) {
      expect(a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y).toBe(true);
    }
  }
  await button('Undo').click();
  await expect(texts('11')).toHaveText(['11']);
  await expect(texts('1,1')).toHaveText(['1', '1']);
});

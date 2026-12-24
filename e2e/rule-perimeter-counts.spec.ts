import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';

requireRulePack('tapa');

test('opposing clues stay independent when editing, undoing and reopening a ring puzzle', async ({ page }) => {
  let installed = false;
  page.on('response', response => { if (new URL(response.url()).pathname === '/rule-tapa/manifest.json') installed = true; });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules/?rule=tapa-skyscrapers');
  const ready = () => expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await ready();
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  const click = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
  await page.locator('.rule-builtin').getByRole('combobox', { name: 'Example number' }).selectOption('31');
  await click('Play example');
  await expect(page.locator('.rule-workspace-bar')).toContainText('#31');
  const tools = page.locator('.rule-board-tools');
  const position = (side: string, index: number) =>
    page.locator('.outside-clue-layer [data-clue-side="' + side + '"][data-clue-index="' + index + '"] text');
  const top = position('top', 4), bottom = position('bottom', 4);
  await expect(top).toHaveText('2');
  await expect(bottom).toHaveText('1');
  await expect(position('left', 4)).toHaveText('2');
  await expect(position('right', 0)).toHaveText('1');
  // WebKit's automation protocol can report the SVG origin for a text
  // element. Use the rendered client rect for both the grid and its labels.
  const rect = (el: Element) => el.getBoundingClientRect().toJSON();
  const grid = await page.locator('.topology-grid-lines,.square-grid-lines').first().evaluate(rect);
  const above = await top.evaluate(rect), below = await bottom.evaluate(rect);
  expect(Math.abs(above.x + above.width / 2 - below.x - below.width / 2)).toBeLessThan(1);
  expect(above.bottom).toBeLessThan(grid.top);
  expect(below.top).toBeGreaterThan(grid.bottom);
  expect((await position('left', 4).evaluate(rect)).right).toBeLessThan(grid.left);
  expect((await position('right', 0).evaluate(rect)).left).toBeGreaterThan(grid.right);
  const expectedX = grid.x + grid.width * 4.5 / 6;
  expect(Math.abs(below.x + below.width / 2 - expectedX)).toBeLessThan(2);
  await click('Editor');
  const side = tools.getByRole('combobox', { name: 'Side of grid' });
  const index = tools.getByRole('combobox', { name: 'Row or column number' });
  const count = tools.getByRole('combobox', { name: 'Visible runs' });
  await index.selectOption({ label: '5' });
  await expect(count).toHaveValue('2');
  await side.selectOption('bottom');
  await expect(count).toHaveValue('1');
  await count.selectOption('0');
  await expect(bottom).toHaveText('0');
  await expect(top).toHaveText('2');
  await count.selectOption('');
  await expect(bottom).toHaveCount(0);
  await expect(top).toHaveText('2');
  await click('Undo');
  await expect(bottom).toHaveText('0');
  await click('Undo');
  await expect(bottom).toHaveText('1');
  const [download] = await Promise.all([page.waitForEvent('download'), click('Save with rules')]);
  const buffer = await readFile(await download.path());
  await page.reload();
  await ready();
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer, name: 'opposite.json', mimeType: 'application/json',
  });
  await expect(top).toHaveText('2');
  await expect(bottom).toHaveText('1');
  await click('Player');
  await click('Check progress');
  await expect(tools.getByRole('status')).toHaveAttribute('data-result', 'possible');
});

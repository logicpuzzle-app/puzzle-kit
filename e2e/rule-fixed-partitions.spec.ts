import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';

requireRulePack('tapa');

test('fixed regions follow valid resizes and reject a misleading saved grid', async ({ page }, info) => {
  let installed = false;
  await page.route('**/rule-tapa/manifest.json', async route => { installed = true; await route.continue(); });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  if (info.project.use.hasTouch) await page.setViewportSize({ width: 320, height: 666 });
  await page.goto('/rules/?rule=tapa-progressive');
  const ready = () => expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await ready();
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
  const bar = page.locator('.rule-workspace-bar');
  const dividers = page.locator('.topology-grid-lines line[stroke-width="3"]');
  await button('Play example').click();
  await expect(dividers).toHaveCount(12);
  await bar.getByRole('button', { name: 'Editor' }).click();
  await expect(button('Region borders')).toHaveCount(0);
  await button('Grid Settings').click();
  const height = page.getByRole('spinbutton', { name: 'Rows' });
  const width = page.getByRole('spinbutton', { name: 'Columns' });
  await height.fill('7');
  await expect(button('Apply')).toBeDisabled();
  await height.press('Enter');
  await expect(page.getByText(/Use a multiple of 2/)).toBeVisible();
  await expect(dividers).toHaveCount(12);
  const bounds = (await height.boundingBox())!;
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  await height.fill('8');
  await width.fill('10');
  await expect(button('Apply')).toBeEnabled();
  await button('Apply').click();
  await expect(dividers).toHaveCount(18);
  const [download] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
  const buffer = await readFile(await download.path());
  const doc = JSON.parse(buffer.toString('utf8'));
  expect(doc.board.grid).toMatchObject({ rows: 8, cols: 10, gridStyle: 'sudoku', blockRows: 4, blockCols: 5 });
  await page.reload();
  await ready();
  const load = (body: Buffer) => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'rule-board.json', mimeType: 'application/json', buffer: body,
  });
  doc.board.grid.blockRows = 2;
  await load(Buffer.from(JSON.stringify(doc)));
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  await expect(bar).toHaveCount(0);
  await load(buffer);
  await expect(dividers).toHaveCount(18);
  await expect(bar).toContainText('Imported');
  await bar.getByRole('button', { name: 'Player' }).click();
  await button('Check progress').click();
  await expect(page.locator('.rule-board-tools [role=status]')).toHaveAttribute('data-result', /possible|conflict/);
});

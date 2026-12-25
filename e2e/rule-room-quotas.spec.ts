import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { quotaRooms } from './fixtures/room-relations';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

test('a room preset opens its selected quota without borrowing another example or answer', async ({ page }, info) => {
  const { button, cell, verify } = await openBoardExample(page, info, quotaRooms(), { branch: 'rv-b' });
  const title = page.locator('.rule-workspace-bar strong');
  await expect(title).toContainText('#3');
  await verify('possible');
  await cell(0, 0);
  await cell(1, 0);
  await cell(1, 1);
  await cell(1, 2);
  await verify('correct');
  const [file] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
  const saved = await readFile(await file.path());
  expect(JSON.parse(saved.toString()).branch).toEqual({ number: 3, condition: 'plus' });
  await button('Back to rules').click();
  await page.locator('.variant-nodes').getByRole('button', { name: 'First' }).click();
  const panel = page.locator('.variant-preview');
  const choices = panel.getByRole('combobox');
  await expect(choices.locator('option')).toHaveCount(2);
  await choices.selectOption('4');
  await panel.getByRole('button', { name: 'Open in Kit' }).click();
  await expect(title).toContainText('#4');
  await verify('conflict');
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'room-quota.json', mimeType: 'application/json', buffer: saved,
  });
  await expect(title).toContainText('#3');
  await verify('correct');
});

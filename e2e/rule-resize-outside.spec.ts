import { readFile } from 'node:fs/promises';
import { test, expect } from './fixtures';
import { openBoardExample } from './rule-board-example';

test('shrinking a board keeps its surviving counts visible, undoable and usable in a saved puzzle', async ({ page }, info) => {
  const { mode, button, verify } = await openBoardExample(page, info, 'checker-counts.json', 'vertex-checker');
  const outside = page.locator('.outside-clue-layer text');
  await mode('Editor');
  await expect(outside).toHaveCount(6);
  const panel = page.getByRole('heading', { name: 'Grid Settings', exact: true }).locator('..');
  const size = async () => {
    await button('Grid Settings').click();
    await panel.getByRole('spinbutton', { name: 'Rows', exact: true }).fill('2');
    await expect(panel.getByRole('status')).toContainText('one outside clue');
    await panel.getByRole('spinbutton', { name: 'Columns', exact: true }).fill('2');
    await expect(panel.getByRole('status')).toContainText('2 outside clues');
  };
  await size();
  await panel.getByRole('button', { name: 'Cancel' }).click();
  await expect(outside).toHaveCount(6);
  await size();
  await panel.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(outside).toHaveText(['1', '1', '1', '1']);
  await button('Undo').click();
  await expect(outside).toHaveCount(6);
  await button('Redo').click();
  await expect(outside).toHaveCount(4);
  const [download] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
  const buffer = await readFile(await download.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer, mimeType: 'application/json', name: 'smaller.json',
  });
  await expect(outside).toHaveCount(4);
  await mode('Player');
  await verify('possible');
});

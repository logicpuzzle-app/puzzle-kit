import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

test('district ranks use distinct areas and protect the printed numbers after reopening', async ({ page }, info) => {
  const { button, cell, verify, mode } = await openBoardExample(page, info, 'number-city.json', 'region');
  const key = (value: string) => page.locator('.rule-board-tools').getByRole('button', { name: value, exact: true });
  const answer = page.locator('.number-layer-answer text');
  await cell(0, 0);
  await expect(key('1')).toBeDisabled();
  await cell(0, 1);
  await expect(key('3')).toBeEnabled();
  await expect(key('4')).toBeDisabled();
  await key('1').click();
  await verify('possible');
  await verify('incorrect');
  await cell(1, 1);
  await key('1').click();
  await verify('conflict');
  await button('Undo').click();
  await cell(1, 1);
  await key('2').click();
  await verify('correct');
  const [file] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'districts.json', mimeType: 'application/json', buffer: await readFile(await file.path()),
  });
  await expect(answer).toHaveCount(2);
  await verify('correct');
  await mode('Editor');
  await button('Solve').click();
  await expect(page.locator('.solver-layer text')).toHaveCount(2);
  await expect(answer).toHaveCount(0);
  await button('Exit').click();
  await expect(answer).toHaveCount(2);
});

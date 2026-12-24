import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

test('section digits respond to individual walls and survive reopening with no printed clues', async ({ page }, info) => {
  const { cell, mode, stroke, button, verify } = await openBoardExample(page, info, 'one-up.json', 'region');
  const borders = page.locator('#puzzle-canvas .line-layer-problem path:not([stroke-opacity])');
  const answers = page.locator('.number-layer-answer text');
  const key = (name: string) => page.locator('.rule-board-tools').getByRole('button', { name, exact: true });
  await expect(borders).toHaveCount(3);
  await expect(page.locator('.rule-board-tools')).toContainText('Use 1 to N once each');
  await expect(page.locator('.rule-board-tools')).not.toContainText('Given numbers are fixed');
  await verify('possible');
  await cell(0, 0);
  await expect(answers).toHaveText(['1']);
  await expect(key('2')).toBeDisabled();
  await page.keyboard.press('2');
  await expect(answers).toHaveText(['1']);
  await button('Undo').click();
  await expect(answers).toHaveCount(0);
  await mode('Editor');
  await expect(key('Region borders')).toHaveAttribute('aria-pressed', 'true');
  await expect(key('1')).toHaveCount(0);
  await stroke(1, 1, 1, 0);
  await expect(borders).toHaveCount(2);
  await mode('Player');
  await cell(0, 0);
  await expect(key('2')).toBeEnabled();
  await expect(answers).toHaveText(['1']);
  await button('Undo').click();
  await expect(answers).toHaveCount(0);
  await button('Undo').click();
  await expect(borders).toHaveCount(3);
  await expect(key('2')).toBeDisabled();
  await cell(0, 0);
  await expect(answers).toHaveText(['1']);
  await verify('incorrect');
  for (const [r, c, value] of [[0, 1, 2], [0, 2, 1], [1, 0, 1], [1, 1, 1], [1, 2, 2]]) {
    await cell(r, c);
    await key(String(value)).click();
  }
  await verify('correct');
  const [file] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'sections.json', mimeType: 'application/json', buffer: await readFile(await file.path()),
  });
  await expect(answers).toHaveCount(6);
  await expect(borders).toHaveCount(3);
  await verify('correct');
  await mode('Editor');
  await button('Solve').click();
  await expect(page.locator('.solver-layer text')).toHaveCount(6);
  await expect(answers).toHaveCount(0);
  await button('Exit').click();
  await expect(answers).toHaveCount(6);
});

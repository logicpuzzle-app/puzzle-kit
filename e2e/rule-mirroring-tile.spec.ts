import { readFile } from 'node:fs/promises';
import { test, expect, requireRulePack } from './fixtures';
import { mirroringTile } from './fixtures/mirroring-tile';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

test('repeated size clues and a solid circle stay shaded on a rotated pair', async ({ page }, info) => {
  const { button, cell, mode, verify } = await openBoardExample(page, info, mirroringTile(), 'black');
  const clues = page.locator('.number-layer-problem text');
  await expect(clues).toHaveText(['2', '2', '2']);
  await verify('correct');
  await cell(0, 1);
  await cell(2, 2);
  await expect(button('Undo')).toBeDisabled();
  await verify('correct');
  await cell(1, 1);
  await verify('conflict');
  await verify('incorrect');
  await button('Undo').click();
  await verify('correct');

  await mode('Editor');
  await button('Black circle').click();
  await cell(0, 1);
  await expect(clues).toHaveCount(2);
  await button('Undo').click();
  await expect(clues).toHaveCount(3);
  await mode('Player');
  await verify('correct');
  const [file] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
  const bytes = await readFile(await file.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'rotated-tiles.json', mimeType: 'application/json', buffer: bytes,
  });
  await expect(clues).toHaveText(['2', '2', '2']);
  await verify('correct');
});

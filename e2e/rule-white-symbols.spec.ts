import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { whiteSymbols } from './fixtures/white-symbols';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

for (const tool of ['circle', 'star'] as const) {
  test('a given ' + tool + ' stays white when solving, editing and reopening', async ({ page }, info) => {
    const { button, cell, mode, verify } = await openBoardExample(page, info, whiteSymbols(tool), tool);
    const marks = page.locator('#puzzle-canvas .surface-layer-answer');
    await cell(0, 1);
    await expect(marks.locator('rect,path,circle,polygon')).toHaveCount(0);
    await verify('possible');
    await verify('incorrect');
    if (tool === 'circle') await cell(0, 0);
    await cell(1, 1);
    await verify('correct');

    await mode('Editor');
    await button(tool === 'star' ? 'Star' : 'Circle').click();
    await cell(1, 1);
    await mode('Player');
    await verify('incorrect');
    await button('Undo').click();
    await verify('correct');
    await button('Redo').click();
    await verify('incorrect');
    await button('Undo').click();
    await verify('correct');

    const [file] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
    await page.reload();
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    await page.locator('.rule-db-bar input[type=file]').setInputFiles({
      name: 'fixed.json', mimeType: 'application/json', buffer: await readFile(await file.path()),
    });
    await verify('correct');
    await cell(0, 1);
    await verify('correct');
  });
}

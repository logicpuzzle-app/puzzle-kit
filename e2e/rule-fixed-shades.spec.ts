import { readFile } from 'node:fs/promises';
import { test, expect, requireRulePack } from './fixtures';
import { fixedShades } from './fixtures/fixed-shades';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

for (const rooms of [false, true]) {
  const name = rooms ? 'room boundaries' : 'white circles';
  test('fixed black circles stay locked next to ' + name + ' through editing and reload', async ({ page }, info) => {
    const { button, cell, mode, verify } = await openBoardExample(page, info, fixedShades(rooms), 'black');
    const marks = page.locator('#puzzle-canvas .surface-layer-answer');
    await cell(0, 0);
    if (!rooms) await cell(1, 1);
    await expect(marks.locator('rect,path,circle,polygon')).toHaveCount(0);
    await verify('possible');
    if (!rooms) {
      await verify('incorrect');
      await cell(0, 1);
      await cell(1, 0);
      await cell(1, 2);
      await cell(2, 1);
    }
    await verify('correct');
    await mode('Editor');
    await expect(page.getByRole('button', { name: 'White circle', exact: true })).toHaveCount(rooms ? 0 : 1);
    await button('Black circle').click();
    await cell(1, 1);
    await mode('Player');
    await verify('incorrect');
    await button('Undo').click();
    await verify('correct');
    await button('Redo').click();
    await verify('incorrect');
    await button('Undo').click();

    const [file] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
    await page.reload();
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    await page.locator('.rule-db-bar input[type=file]').setInputFiles({
      name: 'shading.json', mimeType: 'application/json', buffer: await readFile(await file.path()),
    });
    await verify('correct');
    await cell(0, 0);
    await verify('correct');
  });
}

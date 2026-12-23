import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { shadedIslands } from './fixtures/shaded-islands';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

for (const corner of [true, false]) {
  const type = corner ? 'corner' : 'side';
  test('identical island clues keep both givens and follow ' + type + ' adjacency', async ({ page }, info) => {
    const { button, cell, verify } = await openBoardExample(page, info, shadedIslands(corner), 'sea');
    const marks = page.locator('#puzzle-canvas .surface-layer-answer');
    await cell(0, 0);
    await cell(1, 2);
    await verify('possible');
    await expect(marks.locator('rect,path,circle')).toHaveCount(0);
    await cell(1, 1);
    await verify(corner ? 'incorrect' : 'correct');
    await button('Undo').click();
    await cell(2, 0);
    await verify(corner ? 'correct' : 'incorrect');
  });
}

test('a board solved by givens remains solved when reopened and rejects an additional mark', async ({ page }, info) => {
  const { button, cell, mode, verify } = await openBoardExample(page, info, shadedIslands(true, true), 'number');
  await verify('correct');
  await cell(0, 1);
  await verify('conflict');
  await verify('incorrect');
  await button('Undo').click();
  await verify('correct');
  await mode('Editor');
  await button('Given black cell').click();
  await cell(1, 1);
  await expect(page.locator('.number-layer-problem text')).toHaveCount(0);
  await button('Undo').click();
  await expect(page.locator('.number-layer-problem text')).toHaveText('2');
  await mode('Player');
  await verify('correct');
  const [file] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'complete.json', mimeType: 'application/json', buffer: await readFile(await file.path()),
  });
  await verify('correct');
});

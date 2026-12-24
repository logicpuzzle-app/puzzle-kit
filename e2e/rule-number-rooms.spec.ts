import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { numberRooms } from './fixtures/number-rooms';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

for (const kind of ['Cojun', 'Meander', 'Ripple'] as const) {
  test(kind + ' skips unused cells in the room size, answer and saved board', async ({ page }, info) => {
    const { button, cell, verify, mode } = await openBoardExample(page, info, numberRooms(kind), 'unused');
    const key = (value: string) => page.locator('.rule-board-tools').getByRole('button', { name: value, exact: true });
    const answers = page.locator('.number-layer-answer text');
    await verify('possible');
    await verify('incorrect');
    await cell(0, 1);
    await expect(key('1')).toBeDisabled();
    await page.keyboard.press('1');
    await expect(answers).toHaveCount(0);
    await cell(1, 0);
    await expect(key('2')).toBeEnabled();
    await expect(key('3')).toBeDisabled();
    await key('1').click();
    if (kind === 'Cojun') {
      await cell(0, 2);
      await key('2').click();
    }
    await cell(1, 2);
    await key(kind === 'Cojun' ? '1' : '2').click();
    await verify('correct');
    await button('Undo').click();
    await verify('incorrect');
    await button('Redo').click();
    await verify('correct');
    const [file] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
    await page.reload();
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    await page.locator('.rule-db-bar input[type=file]').setInputFiles({
      name: 'numbers.json', mimeType: 'application/json', buffer: await readFile(await file.path()),
    });
    await expect(answers).toHaveCount(kind === 'Cojun' ? 3 : 2);
    await verify('correct');
    const saved = await answers.allTextContents();
    await mode('Editor');
    await button('Solve').click();
    await expect(page.locator('.solver-layer text')).toHaveCount(saved.length);
    await expect(answers).toHaveCount(0);
    await button('Exit').click();
    await expect(answers).toHaveText(saved);
    await mode('Player');
    await verify('correct');
  });
}

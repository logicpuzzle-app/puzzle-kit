import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import directions from './fixtures/direction-letters.json' with { type: 'json' };
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

for (const record of directions.records) {
  test('edit, solve and reopen ' + record.name, async ({ page }, info) => {
    const sample = { ...directions, examples: 1, records: [record] };
    const { button, mode, cell, stroke, verify } = await openBoardExample(page, info, sample, record.editor.tools[0]);
    const tool = (name: string) => page.locator('.rule-board-tools').getByRole('button', { name, exact: true });
    const holdSpace = async () => {
      await page.keyboard.down('Space');
      await page.keyboard.down('Space');
      await page.keyboard.up('Space');
    };
    const answers = page.locator('.symbol-layer-answer > g');
    const digits = page.locator('.number-layer-answer text');
    const lines = page.locator('.line-layer-answer path:not([stroke-opacity])');
    const letters = page.locator('.symbol-layer-problem [data-cell-glyph]');
    const walls = page.locator('.symbol-layer-problem [data-wall-arrow]');
    const arrow = page.locator('.symbol-layer-problem [data-arrow-clue]');
    const route = page.getByRole('checkbox', { name: /L-Route/ });
    await verify('possible');
    await verify('incorrect');
    switch (record.id) {
      case 'toichika':
        await expect(arrow).toHaveCount(2);
        await tool('Up').click();
        await cell(0, 0);
        await expect(answers).toHaveCount(0);
        await cell(0, 2);
        await page.keyboard.press('Delete');
        await expect(answers).toHaveCount(0);
        await holdSpace();
        await expect(answers).toHaveCount(1);
        await page.keyboard.press('Space');
        await expect(answers).toHaveCount(0);
        await page.keyboard.press('Space');
        await tool('Up').press('Space');
        await expect(answers).toHaveCount(1);
        await verify('conflict');
        await page.keyboard.press('Shift+ArrowLeft');
        await expect(tool('Left')).toHaveAttribute('aria-pressed', 'true');
        await expect(answers).toHaveCount(1);
        await verify('possible');
        await tool('Right').click();
        await cell(1, 1);
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('x');
        await expect(tool('No arrow')).toHaveAttribute('aria-pressed', 'true');
        await expect(answers).toHaveCount(3);
        await button('Undo').click();
        await expect(answers).toHaveCount(2);
        await button('Redo').click();
        await expect(answers).toHaveCount(3);
        break;
      case 'makaro':
        await mode('Editor');
        await expect(walls).toHaveCount(2);
        await tool('Right').click();
        await cell(0, 1);
        await expect(walls.filter({ has: page.locator('rect') })).toHaveCount(2);
        await expect(page.locator('[data-wall-arrow="right"]')).toHaveCount(1);
        await mode('Player');
        await verify('conflict');
        await mode('Editor');
        await button('Undo').click();
        await expect(page.locator('[data-wall-arrow="left"]')).toHaveCount(1);
        await mode('Player');
        await cell(1, 1);
        await expect(tool('1')).toBeDisabled();
        await page.keyboard.press('1');
        await expect(digits).toHaveCount(0);
        await cell(1, 0);
        await expect(tool('2')).toBeEnabled();
        await expect(tool('3')).toBeDisabled();
        await tool('1').click();
        await cell(1, 2);
        await page.keyboard.press('2');
        await expect(digits).toHaveCount(2);
        break;
      case 'sashigane':
        await mode('Editor');
        await expect(route).toBeDisabled();
        await tool('Circle').click();
        await cell(0, 0);
        await expect(page.locator('[data-bend]')).toHaveCount(2);
        await route.check();
        await expect(tool('Circled number')).toHaveCount(0);
        await tool('?').click();
        await cell(0, 0);
        await expect(page.locator('[data-bend]')).toHaveCount(1);
        await button('Undo').click();
        await expect(page.locator('[data-bend]')).toHaveCount(2);
        await mode('Player');
        await stroke(0, 2, 1, 2);
        await stroke(1, 2, 1, 1);
        await stroke(1, 1, 2, 1);
        await expect(lines).toHaveCount(3);
        break;
      case 'nikoji': {
        await mode('Editor');
        const choose = page.getByRole('combobox', { name: 'Choose a letter' });
        await expect(choose.locator('option')).toHaveCount(52);
        await choose.selectOption('z');
        await cell(0, 1);
        await expect(letters.filter({ hasText: /^z$/ })).toHaveCount(1);
        await page.keyboard.press('Z');
        await expect(letters.filter({ hasText: /^Z$/ })).toHaveCount(1);
        await page.keyboard.press('Delete');
        await expect(letters.filter({ hasText: /^Z$/ })).toHaveCount(0);
        await holdSpace();
        await expect(letters.filter({ hasText: /^Z$/ })).toHaveCount(1);
        await page.keyboard.press('Space');
        await expect(letters.filter({ hasText: /^Z$/ })).toHaveCount(0);
        await page.keyboard.press('a');
        await expect(letters.filter({ hasText: /^a$/ })).toHaveCount(1);
        await mode('Player');
        await stroke(0, 1, 2, 1);
        await stroke(1, 2, 2, 2);
        await stroke(1, 0, 1, 2);
        await expect(lines).toHaveCount(5);
        break;
      }
    }
    await verify('correct');
    const [file] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
    await page.reload();
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    await page.locator('.rule-db-bar input[type=file]').setInputFiles({
      name: 'directions.json', mimeType: 'application/json', buffer: await readFile(await file.path()),
    });
    await verify('correct');
    if (record.id === 'toichika') {
      await expect(arrow).toHaveCount(2);
      await expect(answers).toHaveCount(3);
    }
    if (record.id === 'makaro') await expect(digits).toHaveCount(2);
    if (record.id === 'nikoji') {
      await expect(letters.filter({ hasText: /^A$/ })).toHaveCount(2);
      await expect(letters.filter({ hasText: /^a$/ })).toHaveCount(1);
    }
    await mode('Editor');
    if (record.id === 'sashigane') await expect(route).toBeChecked();
    await button('Solve').click();
    await expect(page.locator('.solver-layer').first()).toBeVisible();
    await button('Exit').click();
    await mode('Player');
    await verify('correct');
  });
}

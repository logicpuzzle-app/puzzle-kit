import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import tours from './fixtures/room-tours.json' with { type: 'json' };
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

for (const record of tours.records) {
  test('room dividers are independent of paths and exclusions in ' + record.name, async ({ page }, info) => {
    const sample = { ...tours, examples: 1, records: [record] };
    const { button, mode, verify, stroke, tap } = await openBoardExample(page, info, sample, 'region');
    const tool = (name: string) => page.locator('.rule-board-tools').getByRole('button', { name, exact: true });
    const paths = (layer: string) => page.locator('#puzzle-canvas .line-layer-' + layer + ' path:not([stroke-opacity])');
    const marks = page.locator('.symbol-layer-answer > g');
    const clues = page.locator('.number-layer-problem [data-room-count]');
    await expect(clues).toHaveCount(2);
    await expect(paths('problem')).toHaveCount(2);
    await verify('possible');
    await verify('incorrect');
    await stroke(0.5, 1.5, 0.5, 2.5);
    await expect(paths('answer')).toHaveCount(1);
    await tool('No line').click();
    await tap(0.5, 0);
    await expect(marks).toHaveCount(0);
    await tap(0.5, 2);
    await expect(marks).toHaveCount(1);
    await expect(paths('answer')).toHaveCount(0);
    await expect(paths('problem')).toHaveCount(2);
    await button('Undo').click();
    await expect(paths('answer')).toHaveCount(1);
    await expect(marks).toHaveCount(0);
    await button('Redo').click();
    await expect(marks).toHaveCount(1);
    await tool('Cell lines').click();
    await stroke(0.5, 1.5, 0.5, 2.5);
    await expect(marks).toHaveCount(0);
    await stroke(0.5, 0.5, 0.5, 1.5);
    await stroke(0.5, 0.5, 1.5, 0.5);
    await stroke(0.5, 2.5, 1.5, 2.5);
    await stroke(1.5, 0.5, 1.5, 2.5);
    await expect(paths('answer')).toHaveCount(6);
    await tool('No line').click();
    await tap(1, 1.5);
    await verify('correct');
    await mode('Editor');
    await tool('Number (0 and up)').click();
    await tap(0.5, 1.5);
    await tool('0').click();
    await expect(clues).toHaveCount(3);
    await tool('?').click();
    await expect(clues.last()).toHaveText('?');
    await expect(paths('answer')).toHaveCount(6);
    await button('Undo').click();
    await expect(clues.last()).toHaveText('0');
    await button('Undo').click();
    await expect(clues).toHaveCount(2);
    await tool('Region borders').click();
    await stroke(0, 2, 1, 2);
    await expect(paths('problem')).toHaveCount(1);
    await button('Undo').click();
    await expect(paths('problem')).toHaveCount(2);
    await mode('Player');
    await verify('correct');
    const [file] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
    await page.reload();
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    await page.locator('.rule-db-bar input[type=file]').setInputFiles({
      name: 'tour.json', mimeType: 'application/json', buffer: await readFile(await file.path()),
    });
    await expect(paths('answer')).toHaveCount(6);
    await expect(marks).toHaveCount(1);
    await verify('correct');
    if (record.id === 'detour') {
      await mode('Editor');
      await button('Solve').click();
      await expect(page.locator('.solver-layer > line')).toHaveCount(6);
      await expect(page.locator('.solver-layer > g')).toHaveCount(1);
      await button('Exit').click();
      await expect(paths('answer')).toHaveCount(6);
    }
  });
}

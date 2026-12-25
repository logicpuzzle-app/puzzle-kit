import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import geometry from './fixtures/diagonal-vertices.json' with { type: 'json' };
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

for (const record of geometry.records) {
  test('edit the frame, solve and reopen ' + record.name, async ({ page }, info) => {
    const sample = { ...geometry, examples: 1, records: [record] };
    const { button, mode, cell, stroke, verify, tap } = await openBoardExample(page, info, sample, record.editor.tools[0]);
    const tool = (name: string) => page.locator('.rule-board-tools').getByRole('button', { name, exact: true });
    const vertex = (mark: string) => page.locator('.symbol-layer-problem [data-vertex-clue="' + mark + '"]');
    const tiles = page.locator('.symbol-layer-answer [data-answer-tile]');
    const lines = page.locator('.line-layer-answer path:not([stroke-opacity])');
    const marks = page.locator('[data-marked-vertices] [role=button]');
    const zoom = page.locator('[data-canvas-zoom]');
    await verify('possible');
    await verify('incorrect');
    await zoom.getByRole('button', { name: 'Zoom In' }).click();
    await expect(zoom).toContainText('180%');
    if (record.id === 'slant') {
      await expect(vertex('1')).toHaveCount(4);
      await mode('Editor');
      await tool('0').click();
      await tap(0, 0);
      await expect(vertex('0')).toHaveCount(1);
      await expect(vertex('1')).toHaveCount(3);
      await button('Undo').click();
      await expect(vertex('1')).toHaveCount(4);
      await mode('Player');
      await tool('Upward diagonal').click();
      await cell(0, 0);
      await verify('conflict');
      await tool('Downward diagonal').click();
      await cell(0, 0);
      await expect(tiles).toHaveCount(1);
      await verify('possible');
      await cell(1, 1);
      await tool('Upward diagonal').click();
      await cell(1, 0);
      await cell(0, 1);
      await expect(tiles).toHaveCount(4);
      await cell(0, 1);
      await expect(tiles).toHaveCount(3);
      await button('Undo').click();
    } else if (record.id === 'shakashaka') {
      await tool('Upper left').click();
      await cell(0, 2);
      await cell(1, 2);
      await expect(tiles).toHaveCount(0);
      await tool('White cell').click();
      await cell(0, 0);
      await expect(tiles).toHaveAttribute('data-answer-tile', 'triangle-white');
      await verify('conflict');
      await tool('Upper left').click();
      await cell(0, 0);
      await expect(tiles).toHaveAttribute('data-answer-tile', 'triangle-nw');
      await verify('possible');
      await tool('Upper right').click();
      await cell(0, 1);
      await tool('Lower left').click();
      await cell(1, 0);
      await tool('Lower right').click();
      await cell(1, 1);
      await verify('correct');
      await mode('Editor');
      await tool('Black cell').click();
      await cell(1, 1);
      await expect(tiles).toHaveCount(3);
      await button('Undo').click();
      await expect(tiles).toHaveCount(4);
      await mode('Player');
    } else {
      await expect(marks).toHaveCount(5);
      await tap(0, 0);
      await tap(0, 4);
      await expect(lines).toHaveCount(1);
      // The segment skips the question mark halfway along the top.
      await verify('conflict');
      await tap(0, 4);
      await tap(0, 0);
      await expect(lines).toHaveCount(0);
      await tap(0, 0);
      await tap(0, 2);
      await verify('possible');
      await tap(0, 2);
      await tap(0, 4);
      // A diagonal drag must end at the actual mark, even at a 2:3 slope.
      await stroke(0, 4, 2, 1);
      await expect(lines).toHaveCount(3);
      const key = (r: number, c: number) => page.getByRole('button', {
        name: 'Vertex at row ' + r + ', column ' + c, exact: true,
      });
      await key(3, 2).press('Enter');
      await key(3, 1).press('Space');
      await tap(2, 0);
      await tap(0, 0);
      await expect(lines).toHaveCount(5);
      await verify('correct');
      await mode('Editor');
      await tool('Obtuse').click();
      await tap(2, 1);
      await expect(vertex('obtuse')).toHaveCount(0);
      await expect(lines).toHaveCount(3);
      await button('Undo').click();
      await expect(vertex('obtuse')).toHaveCount(1);
      await expect(lines).toHaveCount(5);
      await mode('Player');
    }
    await verify('correct');
    const [file] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
    await page.reload();
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    await page.locator('.rule-db-bar input[type=file]').setInputFiles({
      name: 'angles.json', mimeType: 'application/json', buffer: await readFile(await file.path()),
    });
    await verify('correct');
    if (record.id === 'angle-loop') await expect(lines).toHaveCount(5);
    else await expect(tiles).toHaveCount(4);
    await mode('Editor');
    await button('Solve').click();
    const shape = record.id === 'angle-loop' ? 'line' : '[data-answer-tile]';
    await expect(page.locator('.solver-layer ' + shape)).toHaveCount(record.id === 'angle-loop' ? 5 : 4);
    await button('Exit').click();
    await mode('Player');
    await verify('correct');
  });
}

import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

for (const [rule, gray, frames, answer] of [
  ['chain', [18, 13, 40], [22, 41, 44], [3, 10, 11, 21, 29, 46, 49, 51, 53, 54, 55, 57, 58, 59, 62]],
  ['cyclic', [24, 5, 41, 54], [28, 33, 45, 18], [0, 1, 2, 3, 9, 22, 30, 35, 38, 43, 46, 49, 50, 51, 59]],
] as const) {
  test(rule + ' matches run lengths, with each pair kept white and no copying of the black cells', async ({ page, isMobile }) => {
    const { mark, key, paint, verify } = await playCellBoard(page, rule, 8, isMobile);
    const hint = page.locator('.rule-board-tools');
    await expect(hint).toContainText('Match the lengths of the surrounding black runs');
    if (rule === 'cyclic') await expect(hint).toContainText('back to the first');
    else await expect(hint).not.toContainText('back to the first');
    await expect(page.locator('.grid-transfers polygon')).toHaveCount(frames.length);
    await expect(page.locator('.topology-grid-lines line[stroke-width="3"]')).toHaveCount(16);
    await key('Black');
    for (const slot of [...gray, ...frames]) await mark(slot);
    await expect(paint).toHaveCount(0);
    await verify('possible');
    for (const slot of answer) await mark(slot);
    await verify('correct');
    await key('Undo');
    await verify('incorrect');
    await key('Redo');
    await verify('correct');
  });

  test(rule + ' derives the outline on edit, resize and reload', async ({ page, isMobile }) => {
    const { mark, key, markOn } = await playCellBoard(page, rule, 8, isMobile);
    const outlines = page.locator('.grid-transfers polygon');
    const sites = page.locator('.surface-layer-problem [fill="#d4d4d4"]');
    await key('Editor');
    await key('Gray source');
    await mark(63);
    const changed = rule === 'chain' ? gray.length : gray.length + 1;
    await expect(sites).toHaveCount(changed);
    await expect(outlines).toHaveCount(changed);
    await mark(gray[0]);
    await expect(outlines).toHaveCount(changed - 1);
    await key('Undo');
    await expect(outlines).toHaveCount(changed);
    await key('Grid Settings');
    const size = page.getByRole('combobox', { name: 'Size', exact: true });
    await expect(size.locator('option')).toHaveText(['Four 4 × 4 grids', 'Four 5 × 5 grids']);
    await size.selectOption({ label: 'Four 5 × 5 grids' });
    await key('Apply');
    await expect(page.locator('.topology-grid-lines line[stroke-width="3"]')).toHaveCount(20);
    await expect(outlines).toHaveCount(changed);
    await key('Gray source');
    await markOn(10, 10)(rule === 'chain' ? 22 : 30);
    await expect(outlines).toHaveCount(changed - 1);
    await key('Undo');
    const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
    const buffer = await readFile(await download.path());
    const doc = JSON.parse(buffer.toString('utf8'));
    const records = Object.values(doc.board.state.problem.surfaces) as { cellId: string }[];
    expect(records).toHaveLength(changed);
    records[0].cellId = 'cell-99-97';
    await page.reload();
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    const open = (data: Buffer) => page.locator('.rule-db-bar input[type=file]').setInputFiles({
      buffer: data, name: 'paired-sites.json', mimeType: 'application/json',
    });
    await open(Buffer.from(JSON.stringify(doc)));
    await expect(page.getByText(/Cannot open this board/)).toBeVisible();
    await expect(page.locator('#puzzle-canvas')).toHaveCount(0);
    await open(buffer);
    await expect(outlines).toHaveCount(changed);
    await expect(sites).toHaveCount(changed);
  });
}

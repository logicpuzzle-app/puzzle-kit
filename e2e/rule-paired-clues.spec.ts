import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

for (const [name, n, hints, shade, interchangeable] of [
  ['twopa', 3, [8, 11], [0, 1, 2, 3, 4, 6, 9, 12, 13, 15, 16, 17], true],
  ['tapaandpata', 4, [2, 6, 17, 21], [7, 10, 11, 14, 15, 19, 23, 24, 25, 26, 27, 28, 29, 30, 31], false],
] as const) {
  for (const swap of [false, true]) {
    test(name + (swap ? ' with the solutions swapped' : ' in the original order'), async ({ page, isMobile }) => {
      const { key, mark, verify, paint } = await playCellBoard(page, name, n, isMobile, 1, n * 2);
      await expect(page.locator('.rule-board-tools')).toContainText(interchangeable ? 'Either solution' : 'white runs on the right');
      await expect(page.locator('.topology-grid-lines line[stroke-width="3"]')).toHaveCount(n);
      await verify('possible');
      await key('Black');
      for (const site of hints) await mark(site);
      await expect(paint).toHaveCount(0);
      for (const site of shade) await mark(!swap ? site : site % (2 * n) < n ? site + n : site - n);
      await expect(paint).toHaveCount(shade.length);
      const ok = !swap || interchangeable;
      await verify(ok ? 'possible' : 'conflict');
      await verify(ok ? 'correct' : 'incorrect');
      await key('Undo');
      await verify('incorrect');
    });
  }
}

test('twopa edits either copy, resizes the grids together and rejects a missing partner', async ({ page, isMobile }) => {
  const { key, mark } = await playCellBoard(page, 'twopa', 3, isMobile, 1, 6);
  await key('Editor');
  const both = (digits: string) => page.locator('.ring-hints > g[aria-label="' + digits + '"]');
  const field = page.getByRole('textbox', { name: 'Shared clues' });
  await expect(both('1,2')).toHaveCount(2);
  await mark(11);
  await expect(field).toHaveValue('1,2');
  await field.fill('3');
  await key('Apply clue Shared clues');
  await expect(both('3')).toHaveCount(2);
  await mark(8);
  await expect(field).toHaveValue('3');
  await field.fill('');
  await key('Apply clue Shared clues');
  await expect(both('3')).toHaveCount(0);
  await key('Undo');
  await expect(both('3')).toHaveCount(2);
  await key('Grid Settings');
  const size = page.getByRole('combobox', { name: 'Size', exact: true });
  await expect(size.locator('option')).toHaveText(['Two 3 × 3 grids', 'Two 4 × 4 grids']);
  await size.selectOption('4x8');
  await key('Apply');
  await expect(page.locator('.topology-grid-lines line[stroke-width="3"]')).toHaveCount(4);
  await expect(both('3')).toHaveCount(2);
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await download.path());
  const doc = JSON.parse(buffer.toString('utf8'));
  expect(doc.board.grid).toMatchObject({ rows: 4, cols: 8, blockRows: 4, blockCols: 4 });
  const numbers = doc.board.state.problem.numbers;
  expect(Object.keys(numbers)).toHaveLength(2);
  delete numbers[Object.keys(numbers)[0]];
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  const open = (data: Buffer) => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer: data, name: 'paired.json', mimeType: 'application/json',
  });
  await open(Buffer.from(JSON.stringify(doc)));
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  await expect(page.locator('#puzzle-canvas')).toHaveCount(0);
  await open(buffer);
  await expect(both('3')).toHaveCount(2);
  await expect(page.locator('.topology-grid-lines line[stroke-width="3"]')).toHaveCount(4);
});

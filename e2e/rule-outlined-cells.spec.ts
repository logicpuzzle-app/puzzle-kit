import { readFile } from 'node:fs/promises';
import { expect, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

test('outlined cells distinguish the notch from both arms of an L and save a complete answer', async ({ page, isMobile }) => {
  const { key, verify } = await playCellBoard(page, 'irregular', 6, isMobile);
  const board = page.locator('[data-face-board]');
  await expect(board.locator('[data-face]')).toHaveCount(31);
  const ink = board.locator('[data-mark=ink]');
  const tap = async (x: number, y: number) => {
    const box = (await board.boundingBox())!;
    const position: [number, number] = [box.x + (x + .5) * box.width / 6, box.y + (y + .5) * box.height / 6];
    if (isMobile) await page.touchscreen.tap(...position);
    else await page.mouse.click(...position);
  };
  await key('Black');
  await tap(0, 3);
  await tap(1, 4);
  await expect(ink).toHaveCount(0);
  await tap(1, 3);
  await expect(ink).toHaveCount(1);
  await key('Undo');
  await tap(3, 0);
  await tap(4, 0);
  await expect(ink).toHaveCount(0);
  for (const [y, cols] of [[0, [2, 3]], [1, [2, 4]], [2, [4, 5]], [3, [5]],
    [4, [3, 5]], [5, [0, 1, 2, 3, 5]]] as const)
    for (const x of cols) await tap(x, y);
  await expect(ink).toHaveCount(14);
  await verify('possible');
  await verify('correct');
  await key('Undo');
  await verify('incorrect');
  await key('Redo');
  const [file] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await file.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'outline.json', mimeType: 'application/json' });
  await expect(ink).toHaveCount(14);
  await verify('correct');
});

test('outlined cell clues keep an unchanged location and undo a change of dissection', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'irregular', 6, isMobile);
  const all = page.locator('[data-face] polygon[role]');
  await key('Editor');
  const first = page.getByRole('button', { name: /^Row 1, cell 1 from the left / });
  await first.click();
  const label = 'Shaded runs around the outline';
  const field = page.locator('.rule-board-tools').getByLabel(label, { exact: true });
  await field.fill('1,0');
  await key('Apply clue ' + label);
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await field.fill('１、２');
  await key('Apply clue ' + label);
  await expect(first).toHaveAccessibleName(/Clue 1,2$/);
  await key('Grid Settings');
  const size = page.getByRole('combobox', { name: 'Size', exact: true });
  await expect(size.locator('option')).toHaveText(['Size 6 (31 cells)', 'Size 8 (52 cells)', 'Size 10 (85 cells)']);
  await size.selectOption({ label: 'Size 10 (85 cells)' });
  await expect(page.getByText(/Only cells with the same shape/)).toBeVisible();
  await key('Apply');
  await expect(all).toHaveCount(85);
  await expect(first).not.toHaveAccessibleName(/Clue/);
  await key('Undo');
  await expect(all).toHaveCount(31);
  await expect(first).toHaveAccessibleName(/Clue 1,2$/);
  await key('Undo');
  await key('Solve');
  await expect(page.locator('[data-face][data-mark=ink]')).toHaveCount(14);
});

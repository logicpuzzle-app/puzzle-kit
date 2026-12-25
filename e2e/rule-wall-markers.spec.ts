import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

for (const item of [
  { id: 'star', name: 'Star', mark: 'star', clue: 0, marked: [1, 7, 8, 14], plain: [2, 6, 9, 10] },
  { id: 'blackhole', name: 'Black hole', mark: 'hole', clue: 4, marked: [2, 7, 9, 12], plain: [1, 3, 5, 8] },
]) {
  test(item.id + ' keeps the wall while adding or removing a mark and reopens with the same answer', async ({ page }, info) => {
    const { key, mark, verify } = await playCellBoard(page, item.id, 4, !!info.project.use.hasTouch);
    const entries = (n: string) => page.locator('.symbol-layer-answer [data-wall-marker="' + n + '"]');
    const panel = page.locator('.rule-board-tools');
    await expect(panel.getByRole('button', { name: 'Black cell', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await mark(item.clue);
    await expect(entries('wall')).toHaveCount(0);
    for (const slot of [...item.marked, ...item.plain]) await mark(slot);
    await expect(entries('wall')).toHaveCount(8);
    await verify('possible');
    await verify('incorrect');
    await key(item.name);
    await expect(panel.getByRole('button', { name: item.name, exact: true })).toHaveAttribute('aria-pressed', 'true');
    for (const slot of item.marked) await mark(slot);
    await expect(entries('wall')).toHaveCount(4);
    await expect(entries(item.mark)).toHaveCount(4);
    await verify('correct');
    await mark(item.plain[0]);
    await verify('conflict');
    await key('Undo');
    await verify('correct');
    await key('White cell');
    await mark(item.marked[0]);
    await expect(entries('white')).toHaveCount(1);
    await expect(entries(item.mark)).toHaveCount(3);
    await verify('conflict');
    await key('Undo');
    await verify('correct');
    const [file] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
    const buffer = await readFile(await file.path());
    await page.reload();
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'wall.json', mimeType: 'application/json' });
    await expect(entries(item.mark)).toHaveCount(4);
    await expect(entries('wall')).toHaveCount(4);
    await verify('correct');
    await key('Editor');
    await key('Solve');
    await expect(page.locator('.solver-layer [data-wall-marker="' + item.mark + '"]')).toHaveCount(4);
    await expect(page.locator('.solver-layer [data-wall-marker="wall"]')).toHaveCount(4);
  });
}

test('editing a weight retains the number per line, and undo restores only the last setting', async ({ page }, info) => {
  const { key, mark, verify } = await playCellBoard(page, 'blackhole', 4, !!info.project.use.hasTouch);
  const panel = page.locator('.rule-board-tools');
  const count = panel.getByRole('combobox', { name: 'Black holes in each row and column' });
  const weight = panel.getByRole('combobox', { name: 'Cells counted per black hole' });
  await key('Editor');
  await mark(6);
  const field = page.getByRole('textbox', { name: 'Run lengths including black holes' });
  await expect(field).toHaveValue('12');
  await expect(count).toHaveValue('1');
  await expect(weight).toHaveValue('3');
  await weight.selectOption('32');
  await count.selectOption('2');
  await expect(weight).toHaveValue('32');
  await key('Undo');
  await expect(count).toHaveValue('1');
  await expect(weight).toHaveValue('32');
  const [file] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await file.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'weight.json', mimeType: 'application/json' });
  await expect(count).toHaveValue('1');
  await expect(weight).toHaveValue('32');
  await weight.selectOption('3');
  await key('Player');
  await verify('possible');
});

test('a larger board may require two stars on each line', async ({ page }, info) => {
  const { key, mark, verify } = await playCellBoard(page, 'star', 8, !!info.project.use.hasTouch, 55);
  await expect(page.locator('.rule-board-tools')).toContainText('Stars per row and column · 2');
  await key('Star');
  await mark(1);
  await mark(3);
  await verify('possible');
  await mark(8);
  await verify('conflict');
  await key('Undo');
  await verify('possible');
  await key('Editor');
  await key('Solve');
  await expect(page.locator('.solver-layer [data-wall-marker="star"]')).toHaveCount(16);
  await expect(page.locator('.solver-layer [data-wall-marker="wall"]')).toHaveCount(23);
});

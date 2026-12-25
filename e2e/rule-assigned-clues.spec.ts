import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

for (const [keyName, gray, black] of [
  ['place', [0, 5, 8, 10, 15, 19, 20, 21, 22, 23, 28, 29, 30, 32, 34, 35],
    [1, 2, 3, 4, 7, 12, 13, 14, 18, 24, 25, 26, 27, 31]],
  ['combination', [0, 4, 6, 20, 23, 25, 30],
    [3, 7, 8, 9, 10, 11, 13, 15, 17, 18, 19, 21, 22, 24, 26, 28, 31, 32, 33, 34, 35]],
] as const) {
  test(keyName + ' fixes each site to white and derives its clue from the answer', async ({ page, isMobile }) => {
    const { mark, key, verify, paint } = await playCellBoard(page, keyName, 6, isMobile);
    await expect(page.locator('.surface-layer-problem [fill="#d4d4d4"]')).toHaveCount(gray.length);
    await expect(page.locator('.rule-board-tools')).toContainText(
      keyName === 'place' ? 'Use each group as many times as shown' : 'length of the first black run');
    await key('Black');
    for (const slot of gray) await mark(slot);
    await expect(paint).toHaveCount(0);
    await verify('possible');
    for (const slot of black) await mark(slot);
    await verify('correct');
    await key('Undo');
    await verify('incorrect');
    await key('Redo');
    await verify('correct');
    const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
    const buffer = await readFile(await download.path());
    const doc = JSON.parse(buffer.toString('utf8'));
    const problem = doc.board.state.problem;
    if (keyName === 'place') problem.ruleParameters.list.pop();
    else (Object.values(problem.rowClues) as { values: number[] }[])[0].values = [0];
    await page.reload();
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    const load = (data: Buffer) => page.locator('.rule-db-bar input[type=file]').setInputFiles({
      buffer: data, name: 'sites.json', mimeType: 'application/json',
    });
    await load(Buffer.from(JSON.stringify(doc)));
    await expect(page.getByText(/Cannot open this board/)).toBeVisible();
    await expect(page.locator('#puzzle-canvas')).toHaveCount(0);
    await load(buffer);
    await verify('correct');
  });
}

test('place keeps copies of zero and repeated groups, and reports a site count mismatch', async ({ page, isMobile }) => {
  const { mark, key } = await playCellBoard(page, 'place', 6, isMobile);
  const counts = page.locator('[data-hint-counts]');
  await expect(counts.locator('[data-hint="0"]')).toHaveText('0 × 3');
  await expect(counts.locator('[data-hint="1"]')).toHaveText('1 × 5');
  await expect(counts.locator('[data-hint="12"]')).toHaveText('1·2 × 1');
  await key('Editor');
  const list = page.getByRole('textbox', { name: 'Clue list', exact: true });
  const form = page.locator('form[data-board-list]');
  await expect(form.getByRole('status')).toHaveCount(0);
  await key('Gray cells for clues');
  await mark(0);
  await expect(form.getByRole('status')).toContainText('Gray cells 15, clues 16');
  const original = await list.inputValue();
  await list.fill(original.slice(3));
  await key('Apply list');
  await expect(form.getByRole('status')).toHaveCount(0);
  await expect(counts.locator('[data-hint="0"]')).toHaveText('0 × 2');
  await key('Undo');
  await expect(list).toHaveValue(original);
  await expect(form.getByRole('status')).toBeVisible();
  await key('Undo');
  await expect(form.getByRole('status')).toHaveCount(0);
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(page.locator('.solver-layer rect,.solver-layer polygon')).toHaveCount(14);
});

test('combination reads the first run from all sides and keeps edge clues separate from sites', async ({ page, isMobile }) => {
  const { key, mark } = await playCellBoard(page, 'combination', 6, isMobile);
  await key('Editor');
  const tools = page.locator('.rule-board-tools');
  const side = tools.getByRole('combobox', { name: 'Side of grid' });
  const run = tools.getByRole('combobox', { name: 'Length of the first black run' });
  await expect(side.locator('option')).toHaveCount(4);
  await expect(run.locator('option')).toHaveCount(7);
  await expect(run.locator('option[value="0"]')).toHaveCount(0);
  const outside = page.locator('.outside-clue-layer text');
  const gray = page.locator('.surface-layer-problem [fill="#d4d4d4"]');
  await expect(outside).toHaveCount(9);
  await side.selectOption('bottom');
  await expect(run).toHaveValue('2');
  await run.selectOption('6');
  const bottom = page.locator('[data-clue-side="bottom"][data-clue-index="0"] text');
  await expect(bottom).toHaveText('6');
  await key('Gray cells for clues');
  await mark(4);
  await expect(gray).toHaveCount(6);
  await expect(bottom).toHaveText('6');
  await key('Undo');
  await expect(gray).toHaveCount(7);
  await key('Undo');
  await expect(bottom).toHaveText('2');
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(page.locator('.solver-layer rect,.solver-layer polygon')).toHaveCount(21);
});

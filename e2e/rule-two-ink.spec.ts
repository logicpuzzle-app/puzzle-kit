import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

test('two colors share a cell and a single undo restores the previous wall', async ({ page }, info) => {
  const { key, mark, paint, verify } = await playCellBoard(page, 'double', 4, !!info.project.use.hasTouch);
  const choice = (name: string) => page.locator('.rule-board-tools').getByRole('button', { name, exact: true });
  await expect(choice('Black')).toHaveAttribute('aria-pressed', 'true');
  await key('Gray');
  await expect(choice('Gray')).toHaveAttribute('aria-pressed', 'true');
  await expect(choice('Black')).toHaveAttribute('aria-pressed', 'false');
  await mark(2);
  await expect(paint).toHaveCount(0);
  for (const slot of [7, 10, 11, 15]) await mark(slot);
  await verify('possible');
  await key('Black');
  for (const slot of [1, 4, 5]) await mark(slot);
  await expect(paint).toHaveCount(7);
  await verify('correct');
  await mark(10);
  await expect(paint).toHaveCount(7);
  await verify('conflict');
  await verify('incorrect');
  await key('Undo');
  await verify('correct');
  await key('White');
  await mark(7);
  await expect(paint).toHaveCount(6);
  await verify('conflict');
  await key('Undo');
  await verify('correct');
  await key('Editor');
  await key('Solve');
  await expect(page.locator('.solver-layer [data-wall-color="black"]')).toHaveCount(3);
  await expect(page.locator('.solver-layer [data-wall-color="gray"]')).toHaveCount(4);
  await expect(page.locator('.solver-layer text')).toHaveCount(0);
});

test('exchanging both walls remains correct after saving with rules', async ({ page }, info) => {
  const { key, mark, paint, verify } = await playCellBoard(page, 'double', 4, !!info.project.use.hasTouch);
  await key('Gray');
  await mark(1);
  await verify('possible');
  for (const slot of [4, 5]) await mark(slot);
  await key('Black');
  for (const slot of [7, 10, 11, 15]) await mark(slot);
  await verify('correct');
  const [file] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await file.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'walls.json', mimeType: 'application/json' });
  await expect(paint.and(page.locator('[fill="#999999"]'))).toHaveCount(3);
  await expect(paint.and(page.locator('[fill="#000000"]'))).toHaveCount(4);
  await verify('correct');
});

test('one palette links both actions and the meaning of the two colors to the written rules', async ({ page }) => {
  let installed = false;
  page.on('response', response => {
    if (new URL(response.url()).pathname === '/rule-tapa/manifest.json') installed = true;
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules/?rule=tapa-double');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  const controls = page.locator('[data-source="kit"] button');
  const ink = controls.filter({ hasText: 'Black / Gray / White' });
  await expect(controls).toHaveCount(2);
  await ink.click();
  const linked = page.locator('[data-source="program"] button.is-linked');
  await expect(linked).toHaveCount(3);
  for (const text of ['shade', 'cellValue', 'two-independent-walls']) {
    await expect(linked.filter({ hasText: text })).toHaveCount(1);
  }
  const lines = page.locator('.rule-lines button');
  // The paragraph about empty clue cells has no wall action. Additional
  // sentences about reading the two colors belong to the same palette.
  await expect(page.locator('.rule-lines button.is-linked')).toHaveCount(await lines.count() - 1);
  await expect(lines.nth(1)).not.toHaveClass(/is-linked/);
  await controls.filter({ hasText: 'Runs of either black or gray' }).click();
  await expect(linked.filter({ hasText: 'one-of-two-colors' })).toHaveCount(1);
  await expect(ink).not.toHaveClass(/is-linked/);
});

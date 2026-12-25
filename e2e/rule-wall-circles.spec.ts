import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

test('white circles belong to the wall and a number selects the counted color by its background', async ({ page }, info) => {
  const { key, mark, verify } = await playCellBoard(page, 'circled', 5, !!info.project.use.hasTouch, 2);
  const circles = page.locator('.symbol-layer-answer circle');
  const gray = page.locator('.surface-layer-problem [fill="#d4d4d4"]');
  const panel = page.locator('.rule-board-tools');
  const select = (name: string) => panel.getByRole('button', { name, exact: true });
  const background = 'Gray background for black circles';
  await expect(gray).toHaveCount(2);
  await key('White circle');
  await expect(select('White circle')).toHaveAttribute('aria-pressed', 'true');
  await expect(select('Black circle')).toHaveAttribute('aria-pressed', 'false');
  await mark(6);
  await expect(circles).toHaveCount(0);
  for (const slot of [0, 2, 10, 12, 20]) await mark(slot);
  await verify('possible');
  await key('Black circle');
  for (const slot of [1, 5, 7, 15]) await mark(slot);
  await expect(circles).toHaveCount(9);
  await verify('correct');
  await mark(12);
  await expect(circles).toHaveCount(9);
  await verify('conflict');
  await key('Undo');
  await verify('correct');
  await key('No circle');
  await mark(12);
  await expect(circles).toHaveCount(8);
  await verify('incorrect');
  await key('Undo');
  await verify('correct');
  // Both colors occur once around the bottom clue. Only the black circle
  // satisfies the clue beside the upper right corner.
  for (const slot of [21, 8]) {
    await key('Editor');
    await key(background);
    await mark(3);
    await expect(gray).toHaveCount(2);
    await mark(slot);
    await expect(gray).toHaveCount(1);
    await key('Player');
    await verify(slot === 21 ? 'correct' : 'incorrect');
    await key('Undo');
    await expect(gray).toHaveCount(2);
    await verify('correct');
  }
  const [file] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await file.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'circles.json', mimeType: 'application/json' });
  await expect(gray).toHaveCount(2);
  await expect(circles).toHaveCount(9);
  await verify('correct');
  await key('Editor');
  await key('Circle counts per run');
  await mark(8);
  await page.getByRole('button', { name: /^Delete Circle counts/ }).click();
  await expect(gray).toHaveCount(1);
  await key('Undo');
  await expect(gray).toHaveCount(2);
  await key('Solve');
  await expect(page.locator('[data-wall-circle="black"]')).toHaveCount(4);
  await expect(page.locator('[data-wall-circle="white"]')).toHaveCount(5);
});

test('three zero counts describe three nonempty runs', async ({ page }, info) => {
  const { key, mark } = await playCellBoard(page, 'circled', 7, !!info.project.use.hasTouch, 45);
  const triple = page.locator('.ring-hints > [aria-label="0,0,0"]');
  await expect(triple).toHaveCount(1);
  await key('Editor');
  await key('Circle counts per run');
  await mark(26);
  const input = page.getByRole('textbox', { name: 'Circle counts per run' });
  await expect(input).toHaveValue('0,0,0');
  await input.fill('0,0,0,1');
  await page.getByRole('button', { name: /^Apply.*Circle counts/ }).click();
  await expect(page.locator('.rule-board-tools [role=alert]')).toBeVisible();
  await expect(triple).toHaveCount(1);
  await input.fill('０、０');
  await page.getByRole('button', { name: /^Apply.*Circle counts/ }).click();
  await expect(triple).toHaveCount(0);
  await expect(page.locator('.ring-hints > [aria-label="0,0"]')).toHaveCount(1);
  await key('Undo');
  await expect(triple).toHaveCount(1);
});

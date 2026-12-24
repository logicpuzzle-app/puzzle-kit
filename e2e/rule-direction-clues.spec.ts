import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

test('changing only the direction of two numbers changes the verdict and survives a save', async ({ page }, info) => {
  const { key, verify, mark, paint } = await playCellBoard(page, 'guard', 5, !!info.project.use.hasTouch, 5);
  const shade = [3, 4, 6, 7, 8, 12, 14, 15, 16, 17, 18, 19];
  const tools = page.locator('.rule-board-tools');
  const legend = (name: string) => page.locator('.ring-hints > [aria-label="' + name + '"]');
  await expect(legend('↓1 →2').locator('path')).toHaveCount(2);
  await expect(legend('↑1 ←3').locator('text')).toHaveText(['1', '3']);
  await key('Black');
  await mark(10);
  await expect(paint).toHaveCount(0);
  for (const slot of shade) await mark(slot);
  await expect(paint).toHaveCount(shade.length);
  await verify('correct');

  await key('Editor');
  await mark(10);
  const field = tools.getByRole('textbox', { name: /arrow/i });
  const apply = () => tools.getByRole('button', { name: /^Apply clue/ }).click();
  await expect(field).toHaveValue('↓1 →2');
  await field.fill('↑1 →1 ↓1 ←1');
  await apply();
  await expect(legend('↑1 →1 ↓1 ←1').locator('path')).toHaveCount(4);
  await key('Undo');
  await expect(field).toHaveValue('↓1 →2');
  await field.fill('↑1 ↑2');
  await apply();
  await expect(tools.getByRole('alert')).toBeVisible();
  await expect(legend('↓1 →2')).toHaveCount(1);

  // Use the palette without spaces. Keep the digits and swap their arrows.
  await field.fill('');
  await key('→');
  await expect(field).toHaveValue('→');
  await field.press('End');
  await field.press('1');
  await key('↓');
  await expect(field).toHaveValue('→1↓');
  await field.press('End');
  await field.press('2');
  await apply();
  await expect(field).toHaveValue('→1 ↓2');
  await expect(legend('→1 ↓2').locator('text')).toHaveText(['1', '2']);
  await key('Player');
  await verify('conflict');
  await verify('incorrect');
  await key('Undo');
  await verify('correct');
  await key('Redo');
  await verify('incorrect');

  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await download.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'arrows.json', mimeType: 'application/json' });
  await expect(legend('→1 ↓2')).toHaveCount(1);
  await expect(legend('↑1 ←3')).toHaveCount(1);
  await expect(paint).toHaveCount(shade.length);
  await verify('conflict');
  await key('Editor');
  await mark(10);
  await field.fill('↓１、→２');
  await apply();
  await expect(field).toHaveValue('↓1 →2');
  await key('Player');
  await verify('correct');
});

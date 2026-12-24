import { readFile } from 'node:fs/promises';
import { test, expect, requireRulePack } from './fixtures';
import { fixedRoomBranches, fixedShades } from './fixtures/fixed-shades';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

test('rooms with black circles keep their own plus and double rules after switching branches', async ({ page }, info) => {
  const pack = fixedRoomBranches();
  const { button, cell, verify } = await openBoardExample(page, info, pack, { branch: 'rv-south' });
  const rules = page.locator('.manual-review');
  const title = page.locator('.rule-workspace-bar strong');
  const checkText = async (number: number, text: string) => {
    await expect(title).toContainText('#' + number);
    await rules.locator('summary').click();
    await expect(rules).toContainText(text);
    await expect(rules).toContainText('same size');
    await expect(rules).not.toContainText('four consecutive');
    await rules.locator('summary').click();
  };
  await checkText(2, 'leave the room empty');
  await verify('possible');
  await cell(0, 0); // Fixed circle.
  await cell(0, 1);
  await cell(0, 2);
  await cell(2, 0);
  await cell(2, 1);
  await verify('correct');
  const [file] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
  await button('Back to rules').click();
  await page.locator('.variant-nodes').getByRole('button', { name: 'Second' }).click();
  await page.locator('.variant-preview').getByRole('button', { name: 'Open in Kit' }).click();
  await checkText(3, 'two groups');
  await verify('possible');
  await verify('incorrect');
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'rooms.json', mimeType: 'application/json', buffer: await readFile(await file.path()),
  });
  await checkText(2, 'leave the room empty');
  await verify('correct');
});

for (const rooms of [false, true]) {
  const name = rooms ? 'room boundaries' : 'white circles';
  test('fixed black circles stay locked next to ' + name + ' through editing and reload', async ({ page }, info) => {
    const { button, cell, mode, verify } = await openBoardExample(page, info, fixedShades(rooms), 'black');
    const marks = page.locator('#puzzle-canvas .surface-layer-answer');
    await cell(0, 0);
    if (!rooms) await cell(1, 1);
    await expect(marks.locator('rect,path,circle,polygon')).toHaveCount(0);
    await verify('possible');
    if (!rooms) {
      await verify('incorrect');
      await cell(0, 1);
      await cell(1, 0);
      await cell(1, 2);
      await cell(2, 1);
    }
    await verify('correct');
    await mode('Editor');
    await expect(page.getByRole('button', { name: 'White circle', exact: true })).toHaveCount(rooms ? 0 : 1);
    await button('Black circle').click();
    await cell(1, 1);
    await mode('Player');
    await verify('incorrect');
    await button('Undo').click();
    await verify('correct');
    await button('Redo').click();
    await verify('incorrect');
    await button('Undo').click();

    const [file] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
    await page.reload();
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    await page.locator('.rule-db-bar input[type=file]').setInputFiles({
      name: 'shading.json', mimeType: 'application/json', buffer: await readFile(await file.path()),
    });
    await verify('correct');
    await cell(0, 0);
    await verify('correct');
  });
}

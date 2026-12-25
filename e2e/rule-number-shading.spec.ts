import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { blackShading, circleShading, groupBranches, numberPack, numberShading, sightBranch } from './fixtures/number-shading';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

test('a corner sight number can share a cell with a circle and change independently', async ({ page }, info) => {
  const { button, cell, mode, verify } = await openBoardExample(page, info, sightBranch(), { branch: 'rv-sight' });
  const circle = page.locator('[data-clue-circle="0"]');
  const sights = page.locator('[data-sight-clue]');
  const panel = page.locator('.rule-board-tools');
  const clue = (name: string) => panel.getByRole('button', { name, exact: true });
  await expect(circle.locator('text')).toHaveText('0');
  await expect(sights).toHaveCount(3);
  const c = (await circle.locator('circle').boundingBox())!;
  const corner = (await page.locator('[data-sight-clue="5"] rect').evaluateAll(nodes =>
    nodes.map(node => node.getBoundingClientRect().toJSON() as { x: number; y: number; width: number; height: number })
  )).find(box => box.y < c.y)!;
  expect(Math.hypot(corner.x - c.x - c.width / 2, c.y + c.height / 2 - corner.y - corner.height)).toBeGreaterThan(c.width / 2);
  await cell(0, 1);
  await cell(1, 1);
  await verify('possible');
  await cell(0, 0);
  await cell(0, 2);
  await verify('correct');
  await mode('Editor');
  await clue('Corner sight number').click();
  await expect(clue('Corner sight number')).toHaveAttribute('aria-pressed', 'true');
  await expect(clue('Empty circle')).toHaveCount(0);
  await cell(1, 1);
  await clue('4').click();
  await expect(circle).toHaveCount(1);
  await expect(page.locator('[data-sight-clue="4"]')).toHaveCount(1);
  await expect(clue('0')).toBeDisabled();
  await mode('Player');
  await verify('conflict');
  await mode('Editor');
  await clue('Corner sight number').click();
  await cell(1, 1);
  await clue('Clear').click();
  await expect(sights).toHaveCount(2);
  await expect(circle).toHaveCount(1);
  await clue('5').click();
  await expect(sights).toHaveCount(3);
  await clue('Circled number (0 and up)').click();
  await clue('Empty circle').click();
  await expect(page.locator('[data-clue-circle="?"]')).toHaveCount(1);
  await expect(sights).toHaveCount(3);
  await mode('Player');
  await button('Undo').click();
  await expect(circle).toHaveCount(1);
  await verify('correct');
  const [download] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'sight.json', mimeType: 'application/json', buffer: await readFile(await download.path()),
  });
  await expect(circle).toHaveCount(1);
  await expect(sights).toHaveCount(3);
  await verify('correct');
});

for (const [branch, number, reading] of [
  ['rv-first', '2', 'Count a group only once'],
  ['rv-second', '3', 'either the total area'],
]) {
  test('touching the same black group twice uses the saved reading ' + branch, async ({ page }, info) => {
    const { button, cell, verify } = await openBoardExample(page, info, groupBranches(), { branch });
    const guide = page.locator('.manual-review');
    await guide.locator('summary').click();
    await expect(guide).toContainText(reading);
    await guide.locator('summary').click();
    await verify('possible');
    await cell(0, 0);
    await cell(1, 0);
    await cell(0, 1);
    await verify('correct');
    const [download] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
    await page.reload();
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    await page.locator('.rule-db-bar input[type=file]').setInputFiles({
      name: 'group.json', mimeType: 'application/json', buffer: await readFile(await download.path()),
    });
    await expect(page.locator('.rule-workspace-bar strong')).toContainText('#' + number);
    await verify('correct');
  });
}

test('numbered shading preserves white clues and keeps undo and redo after a clue edit', async ({ page }, info) => {
  const { button, cell, mode, verify } = await openBoardExample(page, info, numberPack(), 'number');
  await verify('possible');
  await cell(0, 0);
  await cell(1, 1);
  await cell(0, 2);
  await verify('incorrect');
  await cell(2, 1);
  await verify('correct');
  await button('Undo').click();
  await verify('incorrect');
  await button('Redo').click();
  await verify('correct');

  await mode('Editor');
  const label = page.locator('#puzzle-canvas text').filter({ hasText: /^\?$/ });
  const input = page.locator('.rule-board-tools');
  await expect(label).toHaveCount(1);
  await cell(1, 1);
  await input.getByRole('button', { name: '1', exact: true }).click();
  await expect(label).toHaveCount(0);
  await input.getByRole('button', { name: '?', exact: true }).click();
  await expect(label).toHaveCount(1);
  await mode('Player');
  await verify('correct');
});

test('a different installed predicate on the same numbered clues rejects the empty board', async ({ page }, info) => {
  const pack = numberPack(numberShading('sight_shading::Kind::City'));
  const { verify } = await openBoardExample(page, info, pack, 'question');
  await verify('conflict');
  await verify('incorrect');
});

test('black clues belong to the question and require no paint in the answer layer', async ({ page }, info) => {
  const { cell, button, mode, verify } = await openBoardExample(page, info, numberPack(blackShading()), 'number');
  const givens = page.locator('.number-layer-problem [data-black-clue]');
  await expect(givens.locator('rect')).toHaveCount(2);
  await expect(givens.locator('text')).toHaveText(['1', '?']);
  await expect(givens.locator('text').first()).toHaveAttribute('fill', 'white');
  await verify('possible');
  await verify('incorrect');
  await button('White').click();
  await cell(0, 0);
  await cell(0, 2);
  await verify('possible');
  await button('Black').click();
  await cell(1, 1);
  await cell(1, 2);
  await verify('correct');
  await button('Undo').click();
  await verify('incorrect');
  await expect(givens).toHaveCount(2);
  await button('Redo').click();
  await verify('correct');
  await mode('Editor');
  await expect(page.locator('.rule-board-tools').getByRole('button', { name: 'Number on black' })).toBeVisible();
  await expect(givens).toHaveCount(2);
});

test('an unnumbered circle is distinct from zero and survives a change of layer and undo', async ({ page }, info) => {
  const { cell, button, mode, verify } = await openBoardExample(page, info, numberPack(circleShading()), 'question');
  const circles = page.locator('#puzzle-canvas [data-clue-circle]');
  const empty = page.locator('#puzzle-canvas [data-clue-circle="?"]');
  await expect(circles.locator('circle')).toHaveCount(3);
  await expect(empty.locator('text')).toHaveCount(0);
  await expect(circles.locator('text')).toHaveText(['1', '3']);
  await cell(1, 1);
  for (const [row, col] of [[0, 2], [1, 0], [1, 2], [2, 2]]) await cell(row, col);
  await verify('correct');
  await mode('Editor');
  const panel = page.locator('.rule-board-tools');
  await expect(panel.getByRole('button', { name: 'Circled number (0 and up)' })).toBeVisible();
  await cell(1, 1);
  await panel.getByRole('button', { name: '0', exact: true }).click();
  await expect(empty).toHaveCount(0);
  await expect(page.locator('#puzzle-canvas [data-clue-circle="0"] text')).toHaveText('0');
  await mode('Player');
  await verify('conflict');
  await mode('Editor');
  await cell(1, 1);
  await panel.getByRole('button', { name: 'Empty circle' }).click();
  await expect(empty).toHaveCount(1);
  await mode('Player');
  await verify('correct');
  await button('Undo').click();
  await expect(empty).toHaveCount(0);
  await button('Redo').click();
  await expect(empty).toHaveCount(1);
  await verify('correct');
});

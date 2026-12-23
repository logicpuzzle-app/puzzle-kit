import { expect, requireRulePack, test } from './fixtures';
import { numberPack, numberShading } from './fixtures/number-shading';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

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

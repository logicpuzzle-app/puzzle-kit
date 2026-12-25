import { expect, requireRulePack, test } from './fixtures';
import { roomBranches } from './fixtures/room-branches';

requireRulePack('engine');

test('the draft comparison uses the installed tree and does not change the branch or activate a sample', async ({ page }) => {
  const pack = roomBranches();
  const [{ root, nodes }] = pack.variantTrees;
  let installed = false;
  await page.route('**/rule-engine/manifest.json', async route => {
    installed = true;
    await route.fulfill({ json: pack });
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=' + root + '&branch=rv-east');
  const panel = page.locator('.rule-variants');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
  const entry = panel.locator('.variant-preview');
  const open = entry.getByRole('button', { name: 'Open in Kit' });
  await expect(open).toBeVisible();
  const changes = panel.locator('.variant-diff');
  await expect(changes).toHaveCount(0);
  page.on('dialog', dialog => dialog.accept());
  const folder = { id: 'rv-folder', name: 'Room clues', group: true };
  const revised = { ...nodes[0], name: 'Moved clue', parentId: folder.id, examples: [2], ja: '新しい条件', en: 'A new condition' };
  const file = { format: 'puzzle-kit/rule-variants', version: 1, root, nodes: [folder, revised], base: [] };
  await panel.locator('input[type=file]').setInputFiles({
    name: 'changed.variants.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)),
  });
  await expect(changes.locator('summary')).toContainText('3', { timeout: 7500 });
  await expect(changes.locator('table')).toHaveCount(0);
  await changes.locator('summary').focus();
  await page.keyboard.press('Enter');
  const items = changes.locator('tbody');
  await expect(items).toHaveCount(3);
  await expect(items.nth(0)).toContainText('Added');
  await expect(items.nth(0)).toContainText('Room clues');
  await expect(items.nth(1)).toContainText('First');
  await expect(items.nth(1)).toContainText('Changed');
  await expect(items.nth(1)).toContainText('Moved clue');
  await expect(items.nth(1)).toContainText('Room clues');
  await expect(items.nth(1)).toContainText('3, 2');
  await expect(items.nth(1)).toContainText('新しい条件');
  await expect(items.nth(1)).toContainText('A new condition');
  await expect(items.nth(2)).toContainText('Removed');
  await expect(items.nth(2)).toContainText('Second');
  expect(await changes.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await page.reload();
  await changes.locator('summary').click();
  await expect(items).toHaveCount(3);
  await panel.getByRole('button', { name: 'Room clues', expanded: false }).click();
  await panel.getByRole('button', { name: 'Moved clue', exact: true }).click();
  await expect(entry.locator('h3')).toHaveText('Moved clue');
  await expect(open).toHaveCount(0);
  await panel.getByRole('button', { name: 'Discard draft' }).click();
  await expect(changes).toHaveCount(0);
  await panel.getByRole('button', { name: 'First', exact: true }).click();
  await expect(open).toBeVisible();
});

test('a branch keeps its rule when edited and keeps each example separate from the base board', async ({ page }, info) => {
  const catalog = roomBranches();
  const [record] = catalog.records;
  let installed = false;
  await page.route('**/rule-engine/manifest.json', async route => {
    installed = true;
    await route.fulfill({ json: catalog });
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=' + record.recordId + '&branch=rv-east');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
  const panel = page.locator('.variant-preview');
  const direct = panel.getByRole('button', { name: 'Open in Kit' });
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
  const back = button('Back to rules');
  const marks = page.locator('#puzzle-canvas text');
  const status = page.locator('.rule-board-tools [role=status]');
  const cell = async (row: number, col: number) => {
    const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
    const box = (await grid.boundingBox())!;
    const x = box.x + (col + 0.5) * box.width / 2, y = box.y + (row + 0.5) * box.height / 2;
    if (info.project.use.hasTouch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  };
  const verify = async (expected: string) => {
    await button(expected === 'correct' ? 'Submit answer' : 'Check progress').click();
    await expect(status).toHaveAttribute('data-result', expected);
  };
  await expect(panel.locator('.btn-office-primary')).toBeVisible();
  await expect(panel.locator('select')).toHaveValue('3');
  await direct.click();
  await expect(page.locator('iframe.program-board')).toHaveCount(0);
  await expect(page.locator('.rule-workspace-bar')).toContainText('Knight adjacency #3');
  await page.locator('.manual-review summary').click();
  await expect(page.locator('.manual-review li')).toHaveCount(3);
  await expect(page.locator('.manual-review')).toContainText('knight');
  await expect(page.locator('.manual-review')).not.toContainText('diagonally');
  await page.locator('.manual-review summary').click();
  await verify('possible');
  for (const [row, col] of [[0, 1], [1, 0]]) {
    await cell(row, col);
    await button('2').click();
  }
  await verify('correct');
  await button('Editor').click();
  await cell(0, 0);
  await button('2').click();
  await button('Player').click();
  await verify('conflict');
  await button('Undo').click();
  await verify('correct');
  await back.click();
  await panel.locator('select').selectOption('2');
  await direct.click();
  await expect(marks).toHaveText(['1', '1']);
  await back.click();
  await page.locator('.variant-nodes').getByRole('button', { name: 'Second' }).click();
  await direct.click();
  await expect(page.locator('.rule-workspace-bar')).toContainText('Orthogonal adjacency #4');
  await expect(marks).toHaveText(['1', '1']);
  await verify('possible');
  await back.click();
  await page.locator('.variant-nodes').getByRole('button', { name: 'First' }).click();
  await direct.click();
  await verify('correct');
  await back.click();
  await page.locator('.rule-builtin').getByRole('button', { name: 'Play example', exact: true }).click();
  await expect(marks).toHaveText(['1', '1']);
  await verify('conflict');
});

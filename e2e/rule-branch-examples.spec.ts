import { expect, requireRulePack, test } from './fixtures';
import { roomBranches } from './fixtures/room-branches';

requireRulePack('engine');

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

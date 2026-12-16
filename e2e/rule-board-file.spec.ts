import { test, expect } from './fixtures';
import { roomBranches } from './fixtures/room-branches';
import { ruleBoardFile } from './fixtures/rule-board';

test('a rule file restores the edited board, additional condition and player marks without replacing the catalog', async ({ page }) => {
  const pack = roomBranches();
  let installed = false;
  await page.route('**/rule-engine/manifest.json', async route => {
    installed = true;
    await route.fulfill({ json: pack });
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=' + pack.records[0].recordId);
  const catalog = page.locator('.rule-catalog');
  await expect(catalog).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
  const load = (data: unknown) => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'test.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)),
  });
  const file = ruleBoardFile();
  await load(file);
  const workspace = page.locator('.rule-workspace-bar');
  await expect(workspace).toContainText('Knight adjacency #2');
  await expect(workspace.getByRole('button', { name: 'Player' })).toHaveAttribute('aria-pressed', 'true');
  const marks = page.locator('#puzzle-canvas text');
  await expect(marks).toHaveText(['1', '2']);
  await page.locator('.manual-review summary').click();
  await expect(page.locator('.manual-review')).toContainText('knight');
  await page.locator('.manual-review summary').click();
  await button('Check progress').click();
  await expect(page.locator('.rule-board-tools [role=status]')).toHaveAttribute('data-result', 'possible');
  await button('Back to rules').click();
  await load({ ...file, branch: { ...file.branch, number: 4 } });
  await expect(page.getByRole('alert').filter({ hasText: 'Cannot open this board' })).toBeVisible();
  await expect(workspace).toHaveCount(0);
  await button('Resume imported board').click();
  await expect(marks).toHaveText(['1', '2']);
  await button('Back to rules').click();
  await load({ ...file, branch: null, mode: 'edit' });
  await expect(workspace.getByRole('button', { name: 'Editor' })).toHaveAttribute('aria-pressed', 'true');
  await expect(workspace).not.toContainText('Knight adjacency');
  await button('Back to rules').click();
  await load(pack.records);
  await expect(page.locator('.rule-db-status')).toContainText('test.json');
});

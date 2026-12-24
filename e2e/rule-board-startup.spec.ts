import { expect, requireRulePack, test } from './fixtures';
import { roomBranches } from './fixtures/room-branches';
import { ruleBoardFile } from './fixtures/rule-board';

requireRulePack('engine');

for (const kind of ['invalid', 'board', 'catalog']) {
  test('restores the right catalog after opening a file at startup · ' + kind, async ({ page }) => {
    const pack = roomBranches();
    let release!: () => void;
    const hold = new Promise<void>(resolve => { release = resolve; });
    let requested = false;
    await page.route('**/rule-engine/manifest.json', async route => {
      const first = !requested;
      requested = true;
      if (first) await hold;
      await route.fulfill({ json: pack });
    });
    await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
    const catalog = page.locator('.rule-catalog');
    const workspace = page.locator('.rule-workspace-bar');
    const error = page.locator('.rule-db-error');
    try {
      await page.goto('/rules?rule=' + pack.records[0].recordId);
      await expect.poll(async () => requested || await catalog.getAttribute('aria-busy') === 'false').toBeTruthy();
      test.skip(!requested && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
      const content = kind === 'invalid' ? '{' : JSON.stringify(kind === 'board' ? ruleBoardFile() : pack.records);
      await page.locator('.rule-db-bar input[type=file]').setInputFiles({
        name: 'startup.json', mimeType: 'application/json', buffer: Buffer.from(content),
      });
      if (kind === 'board') {
        await expect(workspace).toContainText('Knight adjacency #2');
        await workspace.getByRole('button', { name: 'Back to rules' }).click();
      } else if (kind === 'invalid') {
        await expect(error).toContainText('Invalid mapping');
      } else {
        await expect(page.locator('.rule-db-status')).toContainText('startup.json');
      }
    } finally {
      release();
    }
    await expect(catalog).toHaveAttribute('aria-busy', 'false');
    await expect(catalog.locator('.rule-builtin')).toBeVisible();
    const entries = catalog.locator('.rule-results li');
    if (kind === 'catalog') await expect(entries).toHaveCount(1);
    else await expect(entries).not.toHaveCount(1);
    if (kind === 'invalid') await expect(error).toContainText('Invalid mapping');
    else await expect(error).toHaveCount(0);
  });
}

import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { nestedRooms } from './fixtures/nested-rooms';

requireRulePack('engine');

test('a second route keeps the target room conditions and the example number', async ({ page }) => {
  const pack = nestedRooms();
  let installed = false;
  await page.route('**/rule-engine/manifest.json', route => {
    installed = true;
    return route.fulfill({ json: pack });
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=other-rooms&branch=rv-left');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
  const open = page.locator('.variant-preview').getByRole('button', { name: 'Open in Kit' });
  const bar = page.locator('.rule-workspace-bar');
  const status = page.locator('.rule-board-tools [role=status]');
  const check = page.getByRole('button', { name: 'Check progress', exact: true });
  await open.click();
  await expect(page.locator('iframe.program-board')).toHaveCount(0);
  await expect(bar.locator('strong')).toContainText('#2');
  await check.click();
  await expect(status).toHaveAttribute('data-result', 'possible');
  const [file] = await Promise.all([page.waitForEvent('download'), bar.getByRole('button', { name: 'Save with rules' }).click()]);
  const bytes = await readFile(await file.path());
  const data = JSON.parse(bytes.toString());
  expect(data.branch).toEqual({ condition: 'plus', number: 2 });
  expect(data.constraints).toEqual(pack.records[0].solver.constraints);
  await bar.getByRole('button', { name: 'Back to rules' }).click();
  await page.locator('.variant-nodes').getByRole('button', { name: 'Second' }).click();
  await open.click();
  await expect(bar.locator('strong')).toContainText('#3');
  await check.click();
  await expect(status).toHaveAttribute('data-result', 'conflict');
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'linked-room.json', mimeType: 'application/json', buffer: bytes,
  });
  await expect(bar.locator('strong')).toContainText('#2');
  await check.click();
  await expect(status).toHaveAttribute('data-result', 'possible');
});

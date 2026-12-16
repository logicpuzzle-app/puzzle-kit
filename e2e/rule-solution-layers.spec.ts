import { expect, requireRulePack, test } from './fixtures';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

test('a contradictory response leaves the player answer intact and a fresh solve can succeed', async ({ page }, info) => {
  const { button, mode, verify, cell } = await openBoardExample(page, info, 'fixed-circles.json', 'white');
  await cell(0, 1);
  await verify('correct');
  await mode('Editor');

  // Corrupt only the first analysis. The player and the retry use the installed worker.
  await page.route('**/rule-engine/js/solver.worker.js', route => route.fulfill({
    contentType: 'text/javascript',
    body: `self.onmessage = () => self.postMessage({
      status: 'unique', facts: { shade: [1, 1, 1, 1, 0, 0, 0, 0, 0] }
    })`,
  }), { times: 1 });
  await button('Solve').click();
  const warning = page.getByText(/Your puzzle and answer are unchanged/).last();
  await expect(warning).toBeVisible();
  await expect(page.getByText('Solved', { exact: true })).toHaveCount(0);
  await expect(page.locator('#puzzle-canvas [class*="solver"] *')).toHaveCount(0);
  await page.keyboard.press('Escape');

  await button('Solve').click();
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(page.locator('#puzzle-canvas [class*="solver"] *').first()).toBeVisible();
  await button('Exit').click();
  await mode('Player');
  await verify('correct');
});

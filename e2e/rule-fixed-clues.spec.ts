import { readFileSync } from 'node:fs';
import { expect, requireRulePack, test } from './fixtures';

requireRulePack('engine');

const sample = JSON.parse(readFileSync(new URL('./fixtures/fixed-circles.json', import.meta.url), 'utf8'));

test('given cells stay locked in play and replace each other as one edit', async ({ page }, info) => {
  let installed = false;
  await page.route('**/rule-engine/manifest.json', async route => {
    installed = true;
    await route.fulfill({ json: sample });
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=' + sample.records[0].recordId);
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
  const mode = (name: string) => page.locator('.rule-workspace-bar').getByRole('button', { name, exact: true });
  await page.locator('[data-source=kit] [data-tool=white]').click();
  await expect(page.locator('[data-source=engine] .is-linked')).toHaveCount(1);
  await button('Play example').click();
  await expect(page.locator('iframe.program-board')).toHaveCount(0);
  const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
  const marks = page.locator('.surface-layer-answer polygon,.surface-layer-answer rect');
  const status = page.locator('.rule-board-tools [role=status]');
  const submit = async (value: string) => {
    await button('Submit answer').click();
    await expect(status).toHaveAttribute('data-result', value);
  };
  const mark = async (r: number, c: number) => {
    const box = (await grid.boundingBox())!;
    const x = box.x + (c + 0.5) * box.width / 3;
    const y = box.y + (r + 0.5) * box.height / 3;
    if (info.project.use.hasTouch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  };
  await button('Check progress').click();
  await expect(status).toHaveAttribute('data-result', 'possible');
  await mark(0, 0);
  await mark(1, 0);
  await expect(marks).toHaveCount(0);
  await submit('incorrect');
  await mark(0, 1);
  await submit('correct');
  await expect(marks).toHaveCount(1);
  await mode('Editor').click();
  await button('Black circle').click();
  await mark(2, 0);
  await mode('Player').click();
  await submit('incorrect');
  await button('Undo').click();
  await submit('correct');
  await button('Redo').click();
  await submit('incorrect');
  await mode('Editor').click();
  await button('White circle').click();
  await mark(2, 0);
  await mode('Player').click();
  await submit('correct');
});

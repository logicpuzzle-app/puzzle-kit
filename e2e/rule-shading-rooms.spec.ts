import { readFileSync } from 'node:fs';
import { expect, requireRulePack, test } from './fixtures';

requireRulePack('engine');

const sample = JSON.parse(readFileSync(new URL('./fixtures/room-shading-set.json', import.meta.url), 'utf8'));

test('a room boundary stays editable and the rule worker follows undo and redo', async ({ page }, info) => {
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
  await page.locator('[data-source=kit] [data-tool=region]').click();
  await expect(page.locator('[data-source=engine] .is-linked')).toHaveCount(1);
  await button('Play example').click();
  await expect(page.locator('iframe.program-board')).toHaveCount(0);
  const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
  // A newly drawn edge also gets a translucent selection stroke along the same segment.
  const lines = page.locator('#puzzle-canvas .line-layer-problem path:not([stroke-opacity])');
  const status = page.locator('.rule-board-tools [role=status]');
  const submit = async (value: string) => {
    await button('Submit answer').click();
    await expect(status).toHaveAttribute('data-result', value);
  };
  const point = async (r: number, c: number): Promise<[number, number]> => {
    const box = (await grid.boundingBox())!;
    return [box.x + c * box.width / 3, box.y + r * box.height / 3];
  };
  const stroke = async () => {
    await page.mouse.move(...await point(1, 1));
    await page.mouse.down();
    await page.mouse.move(...await point(2, 1), { steps: 12 });
    await page.mouse.up();
  };
  await expect(lines).toHaveCount(3);
  for (const r of [.5, 1.5, 2.5]) {
    const pos = await point(r, .5);
    if (info.project.use.hasTouch) await page.touchscreen.tap(...pos);
    else await page.mouse.click(...pos);
  }
  await submit('correct');
  await mode('Editor').click();
  await button('Region borders').click();
  await stroke();
  await expect(lines).toHaveCount(2);
  await mode('Player').click();
  await submit('incorrect');
  await button('Undo').click();
  await expect(lines).toHaveCount(3);
  await submit('correct');
  await button('Redo').click();
  await expect(lines).toHaveCount(2);
  await submit('incorrect');
  await mode('Editor').click();
  await button('Region borders').click();
  await stroke();
  await expect(lines).toHaveCount(3);
  await mode('Player').click();
  await submit('correct');
});

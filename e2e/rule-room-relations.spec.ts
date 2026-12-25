import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { roomPack, roomProgram, roomVariants } from './fixtures/room-relations';

requireRulePack('engine');

test('an empty room is allowed only on the selected branch, including after a reload', async ({ page }, info) => {
  let installed = false;
  await page.route('**/rule-engine/manifest.json', route => {
    installed = true;
    return route.fulfill({ json: roomVariants() });
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=demo&branch=rv-left');
  const ready = () => expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await ready();
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
  const panel = page.locator('.variant-preview');
  const open = panel.getByRole('button', { name: 'Open in Kit' });
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
  const verify = async (value: string) => {
    await button(value === 'correct' ? 'Submit answer' : 'Check progress').click();
    await expect(page.locator('.rule-board-tools [role=status]')).toHaveAttribute('data-result', value);
  };
  await open.click();
  await page.locator('.manual-review summary').click();
  await expect(page.locator('.manual-review')).toContainText('leave the room empty');
  await page.locator('.manual-review summary').click();
  await verify('possible');
  const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
  for (const row of [0, 1]) for (const col of [0, 1]) {
    const box = (await grid.boundingBox())!;
    const x = box.x + box.width * (col + .5) / 3;
    const y = box.y + box.height * (row + .5) / 2;
    if (info.project.use.hasTouch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  }
  await verify('correct');
  const [download] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
  await button('Back to rules').click();
  await page.locator('.variant-nodes').getByRole('button', { name: 'Second' }).click();
  await open.click();
  await verify('conflict');
  await button('Back to rules').click();
  await page.locator('.rule-builtin').getByRole('button', { name: 'Play example' }).click();
  await verify('conflict');
  await page.reload();
  await ready();
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'branch.json', mimeType: 'application/json', buffer: await readFile(await download.path()),
  });
  await expect(page.locator('.rule-workspace-bar strong')).toContainText('#2');
  await verify('correct');
});

for (const [operator, progress, result] of [
  ['lots::Lots', 'possible', 'correct'],
  ['lits::Lits::Norino', 'conflict', 'incorrect'],
]) {
  test('the room workspace submits the entire installed relation ' + operator, async ({ page }, info) => {
    let installed = false;
    await page.route('**/rule-engine/manifest.json', route => {
      installed = true;
      return route.fulfill({ json: roomPack(roomProgram(operator)) });
    });
    await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
    await page.goto('/rules?rule=demo');
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
    const controls = page.locator('[data-source=kit] .rule-element');
    await expect(controls).toHaveCount(2);
    await controls.filter({ hasText: 'Black / White' }).click();
    await expect(page.locator('[data-source=program] .is-linked')).toHaveAttribute('data-ref', '/constraints/1');
    const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
    await page.locator('.rule-builtin').getByRole('button', { name: 'Play example' }).click();
    await expect(page.locator('iframe.program-board')).toHaveCount(0);
    const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
    const status = page.locator('.rule-board-tools [role=status]');
    await button('Check progress').click();
    await expect(status).toHaveAttribute('data-result', progress);
    for (const y of [.25, .75]) for (const x of [.25, .75]) {
      const box = (await grid.boundingBox())!;
      const pos: [number, number] = [box.x + x * box.width, box.y + y * box.height];
      if (info.project.use.hasTouch) await page.touchscreen.tap(...pos);
      else await page.mouse.click(...pos);
    }
    await button('Submit answer').click();
    await expect(status).toHaveAttribute('data-result', result);
    await button('Undo').click();
    await button('Submit answer').click();
    await expect(status).toHaveAttribute('data-result', 'incorrect');
    await button('Redo').click();
    await button('Submit answer').click();
    await expect(status).toHaveAttribute('data-result', result);
    await page.locator('.rule-workspace-bar').getByRole('button', { name: 'Editor' }).click();
    await expect(button('Region borders')).toBeVisible();
  });
}

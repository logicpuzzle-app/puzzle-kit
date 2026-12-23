import { expect, requireRulePack, test } from './fixtures';
import { roomPack, roomProgram } from './fixtures/room-relations';

requireRulePack('engine');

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

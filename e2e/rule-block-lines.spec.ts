import { expect, requireRulePack, test } from './fixtures';

requireRulePack('engine', 'Requires the optional catalogue');

test('the same 3×3 dividers appear on a new board and on the built-in example', async ({ page }) => {
  let installed = false;
  await page.route('**/rule-engine/manifest.json', async route => { installed = true; await route.continue(); });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  for (const action of ['Edit', 'Play', 'Play example']) {
    await page.goto('/rules/?rule=rule-0021');
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional catalogue');
    await page.locator('.rule-builtin').getByRole('button', { name: action, exact: true }).click();
    const layer = page.locator('#puzzle-canvas .topology-grid-lines, #puzzle-canvas .square-grid-lines').first();
    await expect(layer).toBeVisible();
    const lines = await layer.evaluate(group => {
      if (!(group instanceof SVGGraphicsElement)) throw Error('Missing grid');
      const bounds = group.getBBox();
      const h = new Set<number>(), v = new Set<number>();
      for (const line of group.querySelectorAll<SVGLineElement>('line[stroke-width="3"]')) {
        const x = line.x1.baseVal.value, y = line.y1.baseVal.value;
        if (y === line.y2.baseVal.value && y > bounds.y && y < bounds.y + bounds.height)
          h.add(Math.round((y - bounds.y) * 9 / bounds.height));
        if (x === line.x2.baseVal.value && x > bounds.x && x < bounds.x + bounds.width)
          v.add(Math.round((x - bounds.x) * 9 / bounds.width));
      }
      return { rows: [...h].sort(), cols: [...v].sort() };
    });
    expect(lines, action).toEqual({ rows: [3, 6], cols: [3, 6] });
  }
});

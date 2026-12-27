import { expect, test } from './fixtures';

test('New keeps its actions visible while browsing every preset on short screens', { tag: '@production' }, async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/master');
  await page.getByTitle(/New \(Ctrl\+N\)/).first().click();
  const dialog = page.getByRole('dialog', { name: 'New', exact: true });
  const presets = dialog.getByRole('group', { name: 'Puzzle Preset' }).getByRole('button');
  await expect(presets.last()).toBeAttached();
  const create = dialog.getByRole('button', { name: 'Create', exact: true });
  const generator = dialog.getByRole('button', { name: 'NPGenerator…' });
  for (const [width, height] of [[320, 640], [640, 320]]) {
    await page.setViewportSize({ width, height });
    await expect(create).toBeInViewport({ ratio: 1 });
    await expect(generator).toBeInViewport({ ratio: 1 });
    await presets.last().click();
    await expect(presets.last()).toHaveAttribute('aria-pressed', 'true');
    await expect(dialog.getByRole('heading')).toBeInViewport({ ratio: 1 });
    await expect(create).toBeInViewport({ ratio: 1 });
    await expect(generator).toBeInViewport({ ratio: 1 });
    expect(await dialog.evaluate(d => d.scrollWidth <= d.clientWidth)).toBe(true);
  }
  const creek = dialog.getByRole('button', { name: 'Creek', exact: true });
  await creek.press('Enter');
  await expect(creek).toHaveAttribute('aria-pressed', 'true');
  await create.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('#puzzle-canvas')).toBeVisible();
});

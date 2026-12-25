import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';
import type { Page } from '@playwright/test';

requireRulePack('tapa');

async function checkGrid(page: Page) {
  const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
  await expect.poll(() => grid.evaluate(el => {
    const b = el.getBoundingClientRect();
    const frame = document.getElementById('puzzle-canvas')!.getBoundingClientRect();
    const zoom = document.querySelector('[data-canvas-zoom]')!.getBoundingClientRect();
    const panel = document.querySelector('.rule-board-tools, .rule-solver-tools')!;
    return b.width > 60 && b.height > 60 && b.top >= frame.top - 0.1 && b.left >= frame.left - 0.1 &&
      b.bottom <= frame.bottom + 0.1 && b.right <= frame.right + 0.1 &&
      (b.right < zoom.left || b.bottom < zoom.top) && panel.scrollWidth <= panel.clientWidth + 1 &&
      document.documentElement.scrollWidth <= window.innerWidth;
  })).toBe(true);
}

test('a short landscape screen keeps both the clue and its editing controls reachable', async ({ page }, info) => {
  const { key, mark, verify } = await playCellBoard(page, 'blackhole', 4, !!info.project.use.hasTouch);
  await page.setViewportSize({ width: 568, height: 320 });
  await page.locator('.manual-review summary').click();
  await checkGrid(page);
  await key('Black hole');
  await mark(2);
  await expect(page.locator('[data-wall-marker="hole"]')).toHaveCount(1);
  await verify('possible');
  await expect(page.locator('.rule-board-tools [data-result]')).toBeInViewport();
  await key('White cell');
  await mark(2);
  await verify('conflict');
  await expect(page.locator('.rule-board-tools [data-result]')).toBeInViewport();
  await key('Undo');
  await verify('possible');
  await key('Editor');
  await checkGrid(page);
  await mark(6);
  const panel = page.locator('.rule-board-tools');
  const field = panel.getByRole('textbox', { name: 'Run lengths including black holes' });
  await expect(field).toHaveValue('12');
  await field.fill('1,2');
  await panel.getByRole('button', { name: /^Apply/ }).click();
  await expect(page.locator('.ring-hints [aria-label="1,2"]')).toHaveCount(1);
  await key('Undo');
  await expect(page.locator('.ring-hints [aria-label="12"]')).toHaveCount(1);
  await page.setViewportSize({ width: 320, height: 568 });
  await checkGrid(page);
  await panel.getByRole('combobox', { name: 'Cells counted per black hole' }).selectOption('4');
  await key('Player');
  await checkGrid(page);
  await expect(panel).toContainText('Cells per H · 4');
  await expect(page.locator('[data-wall-marker="hole"]')).toHaveCount(1);
  await key('Editor');
  await panel.getByRole('combobox', { name: 'Cells counted per black hole' }).selectOption('3');
  await expect(field).toBeEditable();
  await page.setViewportSize({ width: 568, height: 320 });
  await key('Solve');
  await expect(page.locator('.solver-layer [data-wall-marker="hole"]')).toHaveCount(4);
  await checkGrid(page);
  await key('Exit');
  await expect(field).toBeVisible();
  await expect(field).toBeEditable();
  await checkGrid(page);
});

test('the number pad wraps without covering the grid on rotation and when toggling a guide', async ({ page }, info) => {
  const { key, mark, verify } = await playCellBoard(page, 'hungarian', 4, !!info.project.use.hasTouch);
  const guide = page.locator('.manual-review summary');
  for (const [width, height] of [[320, 480], [480, 320], [390, 701], [640, 360], [844, 390], [320, 568]]) {
    await page.setViewportSize({ width, height });
    for (const open of [false, true, false]) {
      if (await page.locator('.manual-review').evaluate(el => el.hasAttribute('open')) !== open) await guide.click();
      await checkGrid(page);
    }
  }
  await mark(1);
  await key('1');
  await expect(page.locator('[data-wall-digit="1"]')).toHaveCount(1);
  await verify('possible');
  await expect(page.locator('.rule-board-tools [data-result]')).toBeInViewport();
});

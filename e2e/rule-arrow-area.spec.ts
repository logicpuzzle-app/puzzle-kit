import { expect, requireRulePack, test } from './fixtures';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

test('edit an arrow and its group size, keep the clue cell white and restore the original answer', async ({ page }, info) => {
  const { mode, button, cell, point, verify } = await openBoardExample(page, info, 'arrow-area.json', 'clone-arrow');
  const area = page.getByRole('textbox', { name: 'Area', exact: true });
  await cell(1, 1);
  await cell(0, 1);
  await cell(2, 1);
  await verify('correct');
  await mode('Editor');
  await button('Arrow and area').click();
  await cell(1, 1);
  await expect(area).toHaveValue('1');
  await expect(button('Up')).toHaveAttribute('aria-pressed', 'true');
  await button('Right').click();
  await mode('Player');
  await verify('incorrect');
  await button('Undo').click();
  await verify('correct');
  await button('Redo').click();
  await verify('incorrect');
  await mode('Editor');
  await button('Arrow and area').click();
  await cell(1, 1);
  await expect(button('Right')).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(...await point(1.5, 1.5));
  await page.mouse.down();
  await page.mouse.move(...await point(0.6, 1.5), { steps: 10 });
  await page.mouse.up();
  await expect(button('Up')).toHaveAttribute('aria-pressed', 'true');
  await area.fill('2');
  await mode('Player');
  await verify('incorrect');
  await mode('Editor');
  await button('Arrow and area').click();
  await cell(1, 1);
  await expect(area).toHaveValue('2');
  await button('?').click();
  await expect(area).toHaveValue('?');
  await mode('Player');
  await verify('correct');
  await mode('Editor');
  await button('Arrow and area').click();
  await cell(1, 1);
  await button('No arrow').click();
  await mode('Player');
  await verify('correct');
  await mode('Editor');
  await button('Arrow and area').click();
  await cell(1, 1);
  await button('Erase clue').click();
  await expect(area).toHaveValue('');
  await expect(page.locator('.directional-clue-layer.problem')).toHaveCount(0);
});

test('all arrow directions fit beside the board with a short screen and the guide open', async ({ page }, info) => {
  const { button, mode, cell } = await openBoardExample(page, info, 'arrow-area.json', 'clone-arrow');
  await mode('Editor');
  await button('Arrow and area').click();
  await cell(1, 1);
  await page.locator('.manual-review summary').click();
  const group = page.getByRole('group', { name: 'Arrow direction' });
  await expect(group.getByRole('button')).toHaveCount(5);
  for (const [width, height] of [[480, 320], [568, 320], [320, 444], [390, 855]]) {
    await page.setViewportSize({ width, height });
    const tools = page.locator('.rule-board-tools');
    await expect.poll(() => tools.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await expect.poll(() => group.evaluate(el => {
      const panel = el.closest('.rule-board-tools')!.getBoundingClientRect();
      return [...el.querySelectorAll('button')].every(button => {
        const r = button.getBoundingClientRect();
        return r.width >= 24 && r.height >= 24 && r.left >= panel.left - 1 && r.right <= panel.right + 1;
      });
    })).toBe(true);
    await expect.poll(() => page.evaluate(() => {
      const board = document.querySelector('.topology-grid-lines,.square-grid-lines')!.getBoundingClientRect();
      const bar = document.querySelector('[data-canvas-zoom]')!.getBoundingClientRect();
      const frame = document.getElementById('puzzle-canvas')!.getBoundingClientRect();
      return board.width >= 75 && board.height >= 75 && board.top >= frame.top && board.bottom <= frame.bottom &&
        (board.right < bar.left || board.bottom < bar.top) && document.documentElement.scrollWidth <= innerWidth;
    })).toBe(true);
    await button('Left').click();
    await expect(button('Left')).toHaveAttribute('aria-pressed', 'true');
    await button('Right').click();
    await expect(button('Right')).toHaveAttribute('aria-pressed', 'true');
    await expect(button('Grid Settings')).toBeInViewport();
    if (height <= 540) {
      await expect.poll(() => button('Grid Settings').evaluate(button => {
        const settings = button.getBoundingClientRect();
        const menu = document.querySelector('.rule-app-menu')!.getBoundingClientRect();
        return settings.left >= menu.right && Math.abs(settings.top + settings.height / 2 - menu.top - menu.height / 2) < 1;
      })).toBe(true);
    }
  }
});

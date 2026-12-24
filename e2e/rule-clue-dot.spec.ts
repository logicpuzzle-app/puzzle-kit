import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

test('the white answer dot sits in the same cell without overlapping its clue', async ({ page }, info) => {
  const { mark, key, verify } = await playCellBoard(page, 'twilight', 4, !!info.project.use.hasTouch);
  await key('White');
  await mark(0);
  const dot = page.locator('.surface-layer-answer circle');
  await expect(dot).toHaveCount(1);
  const locate = () => dot.evaluate(el => {
    const box = el.getBoundingClientRect();
    const grid = document.querySelector('.topology-grid-lines,.square-grid-lines')!.getBoundingClientRect();
    const clue = [...document.querySelectorAll('.ring-hints text')].map(t => t.getBoundingClientRect());
    const inside = box.left > grid.left && box.right < grid.left + grid.width / 4 &&
      box.top > grid.top && box.bottom < grid.top + grid.height / 4;
    const visible = clue.every(text => text.right <= box.left || text.left >= box.right ||
      text.bottom <= box.top || text.top >= box.bottom);
    return { inside, visible };
  });
  expect(await locate()).toEqual({ inside: true, visible: true });
  // The solution shades the top-left cell. A white dot must contradict it.
  await verify('conflict');
  await key('Undo');
  await expect(dot).toHaveCount(0);
  await verify('possible');
  await mark(0);
  await expect(dot).toHaveCount(1);
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await download.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'dot.json', mimeType: 'application/json' });
  await expect(dot).toHaveCount(1);
  expect(await locate()).toEqual({ inside: true, visible: true });
  await verify('conflict');
});

test('digits in groups of one to eight leave the answer dot visible, and empty cells still use the center', async ({ page }, info) => {
  // A fixture for layout only. None of these labels is a board identifier.
  const clues = Array.from({ length: 8 }, (_, i) => [i, Array.from({ length: i + 1 }, () => 1)]);
  const grid = { topo: 'square', size: 3, h: 3, w: 3, clues, items: [], params: [], m: 'shade', pc: 1 };
  await page.route('**/rule-tapa/data/twilight.json', route => route.fulfill({ json: Array(100).fill(grid) }));
  const { mark, key } = await playCellBoard(page, 'twilight', 3, !!info.project.use.hasTouch);
  await key('White');
  for (let i = 0; i < 9; i++) await mark(i);
  const dots = page.locator('.surface-layer-answer circle');
  await expect(dots).toHaveCount(9);
  await expect(page.locator('.ring-hints text')).toHaveCount(36);
  const records = await dots.evaluateAll(elements => {
    const box = document.querySelector('.topology-grid-lines,.square-grid-lines')!.getBoundingClientRect();
    const w = box.width / 3, h = box.height / 3;
    const clues = [...document.querySelectorAll('.ring-hints text')].map(t => t.getBoundingClientRect());
    return elements.map(el => {
      const d = el.getBoundingClientRect();
      const x = (d.left + d.width / 2 - box.left) / w, y = (d.top + d.height / 2 - box.top) / h;
      const col = Math.floor(x), row = Math.floor(y);
      const inside = d.left > box.left + col * w && d.right < box.left + (col + 1) * w &&
        d.top > box.top + row * h && d.bottom < box.top + (row + 1) * h;
      const clear = clues.every(t => d.left >= t.right || d.right <= t.left || d.top >= t.bottom || d.bottom <= t.top);
      return { slot: 3 * row + col, inside, clear, centered: Math.hypot(x - col - 0.5, y - row - 0.5) < 0.01 };
    }).sort((a, b) => a.slot - b.slot);
  });
  expect(records).toEqual(Array.from({ length: 9 }, (_, slot) => ({ slot, inside: true, clear: true, centered: slot === 8 })));
});

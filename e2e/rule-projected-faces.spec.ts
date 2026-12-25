import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

const board = (page: Page) => page.locator('[data-face-board]');
const ink = (page: Page) => board(page).locator('[data-mark=ink]');
const faces = (page: Page) => board(page).locator('polygon[role]');

async function point(page: Page, mobile: boolean, extent: number, x: number, y: number) {
  const box = (await board(page).boundingBox())!;
  const pos: [number, number] = [box.x + x * box.width / extent, box.y + y * box.height / extent];
  if (mobile) await page.touchscreen.tap(...pos);
  else await page.mouse.click(...pos);
}

async function reopen(page: Page, key: (name: string) => Promise<void>) {
  const [file] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await file.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'projection.json', mimeType: 'application/json' });
}

test('cube faces meeting at the middle corner can be painted independently and reopened', async ({ page, isMobile }) => {
  const { key, verify } = await playCellBoard(page, 'cubic', 6, isMobile);
  await expect(faces(page)).toHaveCount(27);
  await key('Black');
  for (const [x, y] of [[3, 2.5], [2.5, 3.25], [3.5, 3.25]]) await point(page, isMobile, 6, x, y);
  await expect(ink(page)).toHaveCount(3);
  await verify('incorrect');
  await key('Undo');
  await expect(ink(page)).toHaveCount(2);
  await reopen(page, key);
  await expect(ink(page)).toHaveCount(2);
  await key('Editor');
  await key('Solve');
  await expect(ink(page)).toHaveCount(11);
  await expect(board(page).locator('text')).toHaveCount(7);
});

test('a two-digit clue remains a single run when clicked on either side of a merged square', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'quad', 5, isMobile, 9);
  await expect(faces(page)).toHaveCount(22);
  await key('Editor');
  const label = 'Shaded runs around the outline';
  const field = page.locator('.rule-board-tools').getByLabel(label, { exact: true });
  await point(page, isMobile, 5, 2.5, 1.5);
  await expect(field).toHaveValue('10');
  await field.fill('１、１');
  await key('Apply clue ' + label);
  await point(page, isMobile, 5, 3.5, 2.5);
  await expect(field).toHaveValue('1,1');
  await field.fill('10,1');
  await key('Apply clue ' + label);
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await key('Undo');
  await expect(field).toHaveValue('10');
  await key('Solve');
  await expect(ink(page)).toHaveCount(12);
  await expect(board(page).locator('text').filter({ hasText: /^10$/ })).toHaveCount(1);
});

test('the near and far parts of a perspective board stay independently reachable', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'perspective', 15, isMobile);
  await expect(faces(page)).toHaveCount(45);
  await key('Black');
  await point(page, isMobile, 15, 5.5, 5.5);
  await point(page, isMobile, 15, 3, 1);
  await expect(ink(page)).toHaveCount(2);
  await key('Zoom In');
  await expect(page.locator('[data-canvas-zoom]')).toContainText('125%');
  await key('Actual Size (100%)');
  await reopen(page, key);
  await expect(ink(page)).toHaveCount(2);
  await key('Editor');
  await key('Solve');
  await expect(ink(page)).toHaveCount(19);
});

test('connections between four boards do not intercept neighboring cells and survive a reload', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'taparch', 6, isMobile);
  await expect(faces(page)).toHaveCount(36);
  const links = board(page).locator('[data-face-link]');
  await expect(links).toHaveCount(8);
  await expect(links.first()).toHaveAccessibleName(/^Connection from Row/);
  await key('Black');
  await point(page, isMobile, 22, 13, 1);
  await point(page, isMobile, 22, 21, 9);
  await point(page, isMobile, 22, 21, 1);
  await expect(ink(page)).toHaveCount(2);
  await reopen(page, key);
  await expect(links).toHaveCount(8);
  await expect(ink(page)).toHaveCount(2);
  await key('Editor');
  await key('Solve');
  await expect(ink(page)).toHaveCount(16);
  await expect(links).toHaveCount(8);
});

test('fractional clues are edited as areas and their letter key follows undo and reload', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'fractional', 8, isMobile);
  await expect(faces(page)).toHaveCount(30);
  const lines = page.getByRole('list', { name: 'Clue letters and areas' }).getByRole('listitem');
  const original = ['A = 1.25', 'B = 1.22 3', 'C = 0.11 0.22'];
  await expect(lines).toHaveText(original);
  await expect(faces(page).nth(2)).toHaveAccessibleName(/1\.25/);
  await key('Editor');
  const label = 'Area of each shaded run';
  const field = page.locator('.rule-board-tools').getByLabel(label, { exact: true });
  await point(page, isMobile, 8, .5, 1.5);
  await expect(field).toHaveValue('1.25');
  await field.fill('0.99');
  await key('Apply clue ' + label);
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(lines).toHaveText(original);
  await field.fill('０．５０');
  await key('Apply clue ' + label);
  await expect(field).toHaveValue('0.5');
  await expect(lines).toHaveText(['A = 1.22 3', 'B = 0.11 0.22']);
  await expect(board(page).locator('text').filter({ hasText: /^0\.5$/ })).toHaveCount(1);
  await key('Undo');
  await expect(lines).toHaveText(original);
  await reopen(page, key);
  await expect(lines).toHaveText(original);
  await key('Editor');
  await key('Solve');
  await expect(ink(page)).toHaveCount(10);
  await expect(lines).toHaveText(original);
});

test('stacked cubes retain row and column when the next level is drawn below the first two', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, '3dtapa', 3, isMobile);
  await expect(faces(page)).toHaveCount(27);
  const cube = (level: number) => page.getByRole('button', { name: new RegExp('^Level ' + level + ', row 1, column 2 ') });
  await key('Black');
  await cube(1).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('PageUp');
  await expect(cube(2)).toBeFocused();
  await page.keyboard.press('Space');
  await page.keyboard.press('PageUp');
  await expect(cube(3)).toBeFocused();
  await page.keyboard.press('PageUp');
  await expect(cube(3)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(ink(page)).toHaveCount(3);
  await page.keyboard.press('PageDown');
  await expect(cube(2)).toBeFocused();
  await reopen(page, key);
  await expect(ink(page)).toHaveCount(3);
  await key('Editor');
  await key('Solve');
  await expect(ink(page)).toHaveCount(14);
  const labels = await board(page).locator('[data-face]:has(text)').evaluateAll(groups =>
    groups.map(group => [group.querySelector('polygon')?.getAttribute('aria-label'),
      [...group.querySelectorAll('text')].map(text => text.textContent).join('·')]));
  expect(labels).toEqual([
    ['Level 1, row 3, column 2 Clue 1,2', '1·2'],
    ['Level 2, row 1, column 1 Clue 7', '7'],
    ['Level 2, row 1, column 3 Clue 8', '8'],
    ['Level 2, row 3, column 1 Clue 1,3', '1·3'],
    ['Level 2, row 3, column 3 Clue 1,1,1,2', '1·1·1·2'],
    ['Level 3, row 3, column 3 Clue 1,1,1', '1·1·1'],
  ]);
});

test('the tabs of irregular cells are clickable on their own side of the drawn border', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'ugly', 10, isMobile);
  await expect(faces(page)).toHaveCount(18);
  const dots = board(page).locator('[data-face-grid] circle');
  await expect(dots).toHaveCount(16);
  await key('Black');
  // Just inside the leftward tab of the second cell, still inside the
  // bounding rectangle of the first (unpaintable) clue.
  await point(page, isMobile, 10, 3.8, 1.05);
  await expect(ink(page)).toHaveCount(1);
  await expect(board(page).locator('[data-face]').nth(1)).toHaveAttribute('data-mark', 'ink');
  await point(page, isMobile, 10, 3.25, 1);
  await expect(ink(page)).toHaveCount(1);
  await reopen(page, key);
  await expect(dots).toHaveCount(16);
  await expect(ink(page)).toHaveCount(1);
  await key('Editor');
  await key('Solve');
  await expect(ink(page)).toHaveCount(6);
  await expect(dots).toHaveCount(16);
});

test('a numbered diamond accepts both marks and leaves its clue visible at each zoom', async ({ page, isMobile }) => {
  const { key, verify } = await playCellBoard(page, 'rhombileloop', 6, isMobile, 2);
  const face = page.locator('[data-face]').filter({ hasText: /^6$/ });
  const target = face.locator('polygon[role]');
  const mark = () => isMobile ? target.tap() : target.click();
  await expect(faces(page)).toHaveCount(24);
  await expect(target).toBeEnabled();
  const separate = async () => {
    await expect(face.locator('circle')).toHaveCount(1);
    const gap = await face.evaluate(parent => {
      const polygon = parent.querySelector('polygon')!;
      const dot = parent.querySelector('circle')!;
      const r = dot.r.baseVal.value, x = dot.cx.baseVal.value, y = dot.cy.baseVal.value;
      const inside = [-1, 1].every(dx => [-1, 1].every(dy =>
        polygon.isPointInFill(new DOMPoint(x + r * dx, y + r * dy))));
      const bottom = dot.getBoundingClientRect().bottom;
      return inside && [...parent.querySelectorAll('text')].every(t => t.getBoundingClientRect().top > bottom);
    });
    expect(gap).toBe(true);
  };
  await key('White');
  await mark();
  await expect(target).toHaveAccessibleName(/Clue 6 White dot/);
  await separate();
  await verify('conflict');
  await key('Zoom In');
  await separate();
  await key('Actual Size (100%)');
  await key('Undo');
  await verify('possible');
  await key('Black');
  await mark();
  await expect(target).toHaveAccessibleName(/Clue 6 Black cell/);
  await expect(face.locator('text')).toHaveAttribute('fill', '#fff');
  await verify('possible');
  await reopen(page, key);
  await expect(target).toHaveAccessibleName(/Clue 6 Black cell/);
  await key('Editor');
  await key('Solve');
  await expect(ink(page)).toHaveCount(6);
  await expect(face).toHaveAttribute('data-mark', 'ink');
  await expect(face.locator('text')).toHaveAttribute('fill', '#141820');
});

test('a short canvas keeps the area key and zoom controls outside the playable squares', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: 390, height: 855 });
  const { key } = await playCellBoard(page, 'fractional', 14, isMobile, 100);
  await key('Editor');
  await faces(page).first().focus();
  await page.keyboard.press('Enter');
  await page.locator('.manual-review summary').click();
  const layout = () => page.locator('.rule-faces').evaluate(frame => {
    const box = (selector: string) => frame.querySelector(selector)!.getBoundingClientRect();
    const grid = box('[data-face-board]'), legend = box('.rule-area-key'), zoom = box('[data-canvas-zoom]');
    const buttons = [...frame.querySelectorAll('[data-canvas-zoom] button')].every(button => {
      const rect = button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    });
    const list = frame.querySelector('.rule-area-key')!;
    const tools = document.querySelector('.rule-board-tools')!.getBoundingClientRect();
    const controls = [...document.querySelectorAll('[data-area-entry] :is(button, input)')];
    const visible = controls.length === 5 && controls.every(control => {
      const rect = control.getBoundingClientRect();
      return rect.top >= tools.top - 1 && rect.bottom <= tools.bottom + 1 &&
        rect.left >= tools.left - 1 && rect.right <= tools.right + 1;
    });
    return buttons && visible && list.scrollWidth <= list.clientWidth && list.scrollHeight <= list.clientHeight &&
      grid.bottom <= legend.top + 1 && grid.width >= 70 && grid.height >= 70 &&
      (grid.bottom < zoom.top || grid.right < zoom.left) && document.documentElement.scrollWidth <= window.innerWidth;
  });
  for (const [width, height] of [[480, 320], [500, 350], [568, 320], [320, 444], [390, 855]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(layout).toBe(true);
  }
  await page.setViewportSize({ width: 480, height: 320 });
  const size = async () => (await board(page).boundingBox())!.width;
  await expect.poll(size).toBeGreaterThan(90);
  const first = await size();
  await key('Zoom In');
  await expect.poll(size).toBeGreaterThan(first);
  await key('Actual Size (100%)');
  await expect.poll(size).toBeCloseTo(first, 1);
});

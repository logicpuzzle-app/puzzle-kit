import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, requireRulePack, test } from './fixtures';
import { hexRooms, hexSolution } from './fixtures/room-relations';

requireRulePack('engine');

async function start(page: Page) {
  let installed = false;
  await page.route('**/rule-engine/manifest.json', route => {
    installed = true;
    return route.fulfill({ json: hexRooms() });
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=demo&branch=rv-shape');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
  await page.locator('.variant-preview').getByRole('button', { name: 'Open in Kit' }).click();
  const board = page.locator('[data-face-mesh=hex-rooms]');
  const sides = board.locator('[data-hex-side]');
  const borders = board.locator('[data-hex-divider]');
  const cells = board.locator('[data-face] polygon');
  const ink = board.locator('[data-face][data-mark=ink]');
  const key = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
  const verify = async (expected: string) => {
    await key(expected === 'possible' || expected === 'conflict' ? 'Check progress' : 'Submit answer');
    await expect(page.locator('.rule-board-tools [role=status]')).toHaveAttribute('data-result', expected);
  };
  await expect(page.locator('.rule-workspace-bar')).toContainText('Hexagonal rooms #2');
  await expect(cells).toHaveCount(19);
  await expect(borders).toHaveCount(hexRooms().records[0].variantSamples[0].sample.borders.filter(Boolean).length);
  await expect(sides).toHaveCount(0);
  return { board, sides, borders, cells, ink, key, verify };
}

test('hexagonal room dividers follow the three visible edge directions and the current edit layer', async ({ page, isMobile }) => {
  const { sides, borders, cells, ink, key, verify } = await start(page);
  await verify('possible');
  await key('Editor');
  await expect(sides).toHaveCount(42);
  await expect(sides.first()).toHaveAccessibleName(/Border between Row 1, cell 1 .* Row 1, cell 2/);
  await expect(cells.first()).toHaveRole('img');
  const initial = await borders.count();
  for (const i of [0, 1, 2]) {
    const side = sides.nth(i);
    const { x, y, width, height } = (await side.boundingBox())!;
    if (isMobile) await page.touchscreen.tap(x + width / 2, y + height / 2);
    else await page.mouse.click(x + width / 2, y + height / 2);
    await expect(side).toHaveAttribute('aria-pressed', 'true');
    await expect(side).toHaveCSS('outline-style', 'none');
    await expect(borders).toHaveCount(initial + 1);
    await key('Undo');
    await expect(side).toHaveAttribute('aria-pressed', 'false');
  }
  const divider = sides.nth(3);
  await divider.press('Space');
  await expect(borders).toHaveCount(initial - 1);
  await expect(divider).toBeFocused();
  await expect(divider).toHaveCSS('stroke', 'rgb(2, 132, 199)');
  await divider.press('Enter');
  await expect(borders).toHaveCount(initial);
  await key('Show Problem Layer');
  await expect(sides).toHaveCount(0);
  await expect(borders).toHaveCount(0);
  await key('Show Problem Layer');
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(sides).toHaveCount(0);
  await expect(borders).toHaveCount(initial);
  await expect(ink).toHaveCount(16);
  await key('Exit');
  await key('Player');
  await expect(sides).toHaveCount(0);
  await verify('possible');
});

test('hexagonal rooms accept ink and dots through save, reload and undo', async ({ page, isMobile }) => {
  const { cells, board, ink, key, verify } = await start(page);
  const tap = (i: number) => isMobile ? cells.nth(i).tap() : cells.nth(i).click();
  await key('White');
  await tap(0);
  await verify('conflict');
  await key('Undo');
  await verify('possible');
  await tap(5);
  await expect(board.locator('[data-mark=dot]')).toHaveCount(1);
  await key('Black');
  const active = hexSolution.filter((_, i) => ![0, 1, 5, 19, 23, 24].includes(i));
  for (const [index, shade] of active.entries()) if (shade) await tap(index);
  await expect(ink).toHaveCount(16);
  await verify('correct');
  await key('Undo');
  await verify('incorrect');
  await key('Redo');
  const [file] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await file.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  const input = page.locator('.rule-db-bar input[type=file]');
  const broken = JSON.parse(buffer.toString());
  const lines = broken.board.state.problem.lines;
  const [first] = Object.keys(lines);
  delete lines[first].fromType;
  delete lines[first].toType;
  await input.setInputFiles({ buffer: Buffer.from(JSON.stringify(broken)), name: 'broken.json', mimeType: 'application/json' });
  await expect(page.getByRole('alert').filter({ hasText: 'Cannot open this board' })).toBeVisible();
  await expect(board).toHaveCount(0);
  await input.setInputFiles({ buffer, name: 'rooms.json', mimeType: 'application/json' });
  await expect(board.locator('[data-mark=dot]')).toHaveCount(1);
  await expect(ink).toHaveCount(16);
  await verify('correct');
});

import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();

async function play(page: Page, example: string, side: number, touch: boolean) {
  let installed = false;
  page.on('response', response => {
    if (new URL(response.url()).pathname === '/rule-tapa/manifest.json') installed = true;
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules/?rule=tapa-' + example);
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  await page.locator('.rule-builtin').getByRole('combobox', { name: 'Example number' }).selectOption('1');
  await button(page, 'Play example').click();
  await expect(page.locator('.rule-workspace-bar')).toContainText('#1');
  const key = (name: string) => button(page, name).click();
  async function mark(slot: number, end?: number) {
    const box = (await page.locator('.topology-grid-lines,.square-grid-lines').first().boundingBox())!;
    const center = (n: number): [number, number] => [box.x + (n % side + 0.5) * box.width / side,
      box.y + (Math.floor(n / side) + 0.5) * box.height / side];
    if (end === undefined) return touch ? page.touchscreen.tap(...center(slot)) : page.mouse.click(...center(slot));
    await page.mouse.move(...center(slot));
    await page.mouse.down();
    await page.mouse.move(...center(end), { steps: 10 });
    await page.mouse.up();
  }
  async function verify(result: 'correct' | 'incorrect' | 'possible' | 'conflict') {
    await key(result === 'possible' || result === 'conflict' ? 'Check progress' : 'Submit answer');
    await expect(page.locator('.rule-board-tools [data-result]')).toHaveAttribute('data-result', result);
  }
  const lines = page.locator('.line-layer-answer path:not([stroke-opacity])');
  const paint = page.locator('.surface-layer-answer polygon,.surface-layer-answer rect');
  return { mark, key, verify, lines, paint };
}

test('a white clue can start a segment and both answer layers survive a file round trip', async ({ page }, info) => {
  const { mark, key, verify, lines, paint } = await play(page, 'lines', 4, !!info.project.use.hasTouch);
  await key('Black');
  await mark(2);
  await expect(paint).toHaveCount(0);
  await mark(0);
  await mark(1);
  await expect(paint).toHaveCount(2);
  await key('Cell lines');
  for (const [a, b] of [[2, 3], [4, 8], [5, 9], [10, 6], [8, 12], [9, 13]]) await mark(a, b);
  await expect(lines).toHaveCount(6);
  await verify('correct');
  await mark(3, 2);
  await verify('incorrect');
  await verify('possible');
  await key('Undo');
  await verify('correct');
  await key('Editor');
  await mark(2);
  const clue = page.getByRole('textbox', { name: 'Shaded runs around this cell' });
  await expect(clue).toHaveValue('1');
  await clue.fill('2');
  await page.getByRole('button', { name: /^Apply clue Shaded runs/ }).click();
  await expect(lines).toHaveCount(6);
  await key('Player');
  await verify('conflict');
  await key('Undo');
  await verify('correct');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await download.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'segments.json', mimeType: 'application/json' });
  await expect(lines).toHaveCount(6);
  await expect(paint).toHaveCount(2);
  await verify('correct');
});

test('a wall tour uses black cells and excludes numbers on either end of a stroke', async ({ page }, info) => {
  const { mark, key, verify, lines, paint } = await play(page, 'loop', 5, !!info.project.use.hasTouch);
  await key('Cell lines');
  await mark(4, 3);
  await mark(11, 10);
  await expect(lines).toHaveCount(0);
  const cycle = [1, 2, 3, 8, 13, 12, 11, 6];
  for (const [i, slot] of cycle.entries()) await mark(slot, cycle[(i + 1) % cycle.length]);
  await expect(lines).toHaveCount(8);
  await verify('possible');
  await verify('incorrect');
  await key('Black');
  for (const slot of cycle) await mark(slot);
  await expect(paint).toHaveCount(8);
  await verify('correct');
  await key('Undo');
  await verify('incorrect');
  await key('Redo');
  await verify('correct');
});

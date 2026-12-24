import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

test('only a shaded run clue may be changed without affecting the answer', async ({ page }, info) => {
  const { mark, key, verify, paint } = await playCellBoard(page, 'tapaornottapa', 6, !!info.project.use.hasTouch);
  const runs = (text: string) => page.locator('.ring-hints [aria-label="' + text + '"] text').first();
  const label = 'Runs ignored when shaded';
  const editor = page.getByRole('textbox', { name: label, exact: true });
  await key('Black');
  await expect(runs('1,2,2')).toHaveCSS('fill', 'rgb(0, 0, 0)');
  for (const slot of [1, 2, 3, 7, 9, 10, 11, 15, 17, 20, 21, 23, 24, 25, 26, 29, 32, 33]) await mark(slot);
  await expect(paint).toHaveCount(18);
  await expect(runs('1,2,2')).toHaveCSS('fill', 'rgb(255, 255, 255)');
  await verify('correct');
  await key('Editor');
  await mark(9);
  await expect(editor).toHaveValue('1,2,2');
  await editor.fill('?');
  await key('Apply clue ' + label);
  await expect(editor).toHaveAttribute('aria-invalid', 'true');
  await editor.fill('0');
  await key('Apply clue ' + label);
  await expect(runs('1,2,2')).toHaveCount(0);
  await key('Player');
  await expect(runs('0')).toHaveCSS('fill', 'rgb(255, 255, 255)');
  await verify('correct');
  await key('Black');
  await mark(9);
  await verify('incorrect');
  await key('Undo');
  await key('Editor');
  await mark(4);
  await expect(editor).toHaveValue('4');
  await editor.fill('0');
  await key('Apply clue ' + label);
  await key('Player');
  await verify('incorrect');
  await key('Undo');
  await verify('correct');

  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await download.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'covered.json', mimeType: 'application/json' });
  await expect(paint).toHaveCount(18);
  await expect(runs('0')).toHaveCSS('fill', 'rgb(255, 255, 255)');
  await verify('correct');
});

test('at least one clue must be shaded even if every visible count matches', async ({ page }, info) => {
  const input = { topo: 'square', h: 3, w: 3, size: 3, m: 'shade', pc: 1, params: [], clues: [],
    items: [{ k: 'sym', c: [0], t: '1', v: 0 }] };
  await page.route('**/rule-tapa/data/tapaornottapa.json', route => route.fulfill({ json: Array(100).fill(input) }));
  const { key, mark, verify } = await playCellBoard(page, 'tapaornottapa', 3, !!info.project.use.hasTouch);
  await key('Black');
  await mark(1);
  await verify('incorrect');
  await mark(0);
  await verify('correct');
});

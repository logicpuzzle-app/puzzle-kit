import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

const plates = '#puzzle-canvas .special-layer-problem > g:has(line)';
const marks = '.number-layer-answer [data-wall-letter]';

test('poles and black pairs can be entered, judged, saved and restored together', async ({ page }, info) => {
  const { key, mark, verify } = await playCellBoard(page, 'magnetic', 6, !!info.project.use.hasTouch);
  const tools = page.locator('.rule-board-tools');
  const button = (name: string) => tools.getByRole('button', { name, exact: true });
  await expect(page.locator(plates)).toHaveCount(14);
  await mark(2);
  for (const value of ['+', '−', 'Black', 'White cell with pole undecided']) await expect(button(value)).toBeDisabled();
  await mark(0);
  await button('White cell with pole undecided').click();
  await verify('possible');
  await verify('incorrect');
  const answer = '−+.+−..−+−+####+###.#−#.##.##+.###.−';
  for (const [slot, value] of [...answer].entries()) {
    if (value === '.') continue;
    if (slot) await mark(slot);
    if (slot < 2 && !info.project.use.hasTouch) await page.keyboard.press(slot ? '+' : '-');
    else await button(value === '#' ? 'Black' : value).click();
  }
  await expect(page.locator(marks)).toHaveCount(28);
  await verify('correct');
  const [file] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await file.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ name: 'pairs.json', mimeType: 'application/json', buffer });
  await expect(page.locator(marks)).toHaveCount(28);
  await verify('correct');
  await mark(0);
  await button('+').click();
  await verify('conflict');
  await verify('incorrect');
  await key('Undo');
  await verify('correct');
  await key('Editor');
  await key('Two-cell plate');
  await mark(0);
  await expect(page.locator(marks)).toHaveCount(26);
  await expect(page.locator(plates)).toHaveCount(13);
  await key('Undo');
  await expect(page.locator(marks)).toHaveCount(28);
  await expect(page.locator(plates)).toHaveCount(14);
  await key('Player');
  await verify('correct');
});

test('only two adjacent unnumbered cells can form a plate, and each singleton keeps its own runs', async ({ page }, info) => {
  const { key, mark } = await playCellBoard(page, 'magnetic', 6, !!info.project.use.hasTouch);
  const tools = page.locator('.rule-board-tools');
  const label = tools.getByRole('textbox', { name: 'Single-cell clue' });
  const groups = page.locator(plates);
  await key('Editor');
  await mark(26);
  await expect(label).toHaveValue('1,5');
  await label.fill('２·２');
  await label.press('Enter');
  await expect(label).toHaveValue('2,2');
  await key('Undo');
  await expect(label).toHaveValue('1,5');
  await key('Two-cell plate');
  await mark(1);
  await expect(groups).toHaveCount(13);
  await mark(1, 2);
  await expect(groups).toHaveCount(13);
  await mark(0, 1);
  await expect(groups).toHaveCount(14);
  await expect(groups.last().locator('line')).toHaveCount(6);
  await key('Single-cell clue');
  await mark(1);
  await expect(tools).toContainText('Select a cell outside the plates');
  await key('Solve');
  await expect(page.locator('.solver-layer [data-wall-letter]')).toHaveCount(28);
});

test('an outside signed zero is different from a missing count, even when switching sides', async ({ page }, info) => {
  const { key } = await playCellBoard(page, 'magnetic', 6, !!info.project.use.hasTouch, 4);
  await key('Editor');
  const tools = page.locator('.rule-board-tools');
  const field = (name: string) => tools.getByRole('combobox', { name, exact: true });
  const side = field('Side of grid');
  const index = field('Row or column number');
  await side.selectOption('right');
  await index.selectOption({ label: '4' });
  const minus = field('Number of minuses');
  await expect(minus).toHaveValue('−0');
  const signed = page.locator('[data-clue-side="right"][data-clue-index="3"]');
  await expect(signed).toHaveText('−0');
  await minus.selectOption('');
  await expect(signed).toHaveCount(0);
  await key('Undo');
  await expect(signed).toHaveText('−0');
  await side.selectOption('top');
  await index.selectOption({ label: '4' });
  await expect(field('Number of pluses')).toHaveValue('+2');
  await side.selectOption('bottom');
  await index.selectOption({ label: '1' });
  await expect(minus).toHaveValue('−2');
  await side.selectOption('left');
  await field('Number of pluses').selectOption('+0');
  await expect(page.locator('[data-clue-side="left"][data-clue-index="0"]')).toHaveText('+0');
  await key('Undo');
  await key('Solve');
  await expect(page.locator('.solver-layer [data-wall-letter]').first()).toBeVisible();
});

test('a repeated length can be edited without losing either run on the narrow board', async ({ page }, info) => {
  const { key, mark } = await playCellBoard(page, 'magnetic', 8, !!info.project.use.hasTouch, 54);
  await page.setViewportSize({ width: 320, height: 568 });
  await key('Editor');
  await mark(51);
  const label = page.getByRole('textbox', { name: 'Single-cell clue' });
  await expect(label).toHaveValue('1,1');
  await label.fill('0');
  await label.press('Enter');
  await expect(label).toHaveValue('0');
  await key('Undo');
  await expect(label).toHaveValue('1,1');
  await key('Solve');
  await expect(page.locator('.solver-layer [data-wall-letter]')).toHaveCount(54);
});

test('the plate input and each signed count have separate links to a shared rule', async ({ page }) => {
  let installed = false;
  page.on('response', r => {
    if (new URL(r.url()).pathname === '/rule-tapa/manifest.json') installed = true;
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules/?rule=tapa-magnetic');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  const kit = page.locator('[data-source="kit"]');
  const group = kit.locator('[data-tool="tapa:region"]');
  const outside = kit.locator('[data-tool="tapa:out"]');
  const linked = page.locator('.rule-lines button.is-linked');
  await expect(group.locator('code')).toHaveText('Plates and single-cell clues');
  await expect(outside.locator('code')).toHaveText('Number of poles in the line');
  await group.click();
  await expect(linked).toHaveCount(5);
  await expect(linked.last()).toContainText('no black cells');
  await expect(outside).not.toHaveClass(/is-linked/);
  await outside.click();
  await expect(linked).toHaveCount(2);
  await expect(linked.first()).toContainText('count its pluses');
  await linked.last().click();
  await expect(outside).toHaveClass(/is-linked/);
  await expect(group).not.toHaveClass(/is-linked/);
  await page.locator('[data-source="program"] button').filter({ hasText: 'dominoes-poles' }).click();
  await expect(linked).toHaveCount(7);
  await expect(group).toHaveClass(/is-linked/);
  await expect(outside).toHaveClass(/is-linked/);
});

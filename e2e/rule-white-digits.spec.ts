import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

const digits = 'Highest white digit';
const sums = 'Sums of white runs';
const circle = 'Circle clues (○ for an empty circle)';

test('circled digits, black cells and white sums survive saving and a changed clue changes the judgment', async ({ page }, info) => {
  const { mark, key, verify } = await playCellBoard(page, 'japanesesums', 4, !!info.project.use.hasTouch);
  const tools = page.locator('.rule-board-tools');
  const button = (name: string) => tools.getByRole('button', { name, exact: true });
  const cells = page.locator('.number-layer-answer [data-white-digit]');
  const clues = page.locator('.number-layer-problem [data-circle-lengths]');
  await expect(clues).toHaveCount(6);
  await mark(0);
  await expect(button('Black')).toBeDisabled();
  await button('White cell with digit undecided').click();
  await verify('possible');
  await verify('incorrect');
  for (const [slot, value] of [...'3024003210432001'].entries()) {
    if (slot) await mark(slot);
    if (!info.project.use.hasTouch && slot < 2) await page.keyboard.press(value);
    else await button(value === '0' ? 'Black' : value).click();
  }
  await expect(cells).toHaveCount(16);
  await expect(page.locator('.number-layer-answer [data-in-circle="true"]')).toHaveCount(6);
  await verify('correct');
  const [file] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await file.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'digits.json', mimeType: 'application/json' });
  await expect(clues).toHaveCount(6);
  await expect(cells).toHaveCount(16);
  await verify('correct');
  await key('Editor');
  await mark(0);
  const hint = tools.getByRole('textbox', { name: circle });
  await expect(hint).toHaveValue('3');
  await hint.fill('2');
  await hint.press('Enter');
  await key('Player');
  await verify('incorrect');
  await key('Editor');
  await key('Undo');
  await key('Player');
  await verify('correct');
});

test('the highest digit protects printed clues and changing it affects only larger player digits', async ({ page }, info) => {
  const { mark, key } = await playCellBoard(page, 'sudoku', 7, !!info.project.use.hasTouch);
  const tools = page.locator('.rule-board-tools');
  const limit = tools.getByRole('combobox', { name: digits });
  await key('Editor');
  await expect(limit).toHaveValue('3');
  await expect(limit.locator('option[value="2"]')).toHaveJSProperty('disabled', true);
  await limit.selectOption('4');
  await key('Player');
  await mark(6);
  await expect(tools.getByRole('button', { name: 'Black', exact: true })).toBeDisabled();
  await tools.getByRole('button', { name: '4', exact: true }).click();
  const entry = page.locator('.number-layer-answer [data-in-circle="true"]');
  await expect(entry).toHaveAttribute('data-white-digit', '4');
  await key('Editor');
  await limit.selectOption('3');
  await expect(entry).toHaveAttribute('data-white-digit', '?');
  await key('Undo');
  await expect(limit).toHaveValue('4');
  await expect(entry).toHaveAttribute('data-white-digit', '4');
  await mark(8);
  const hint = tools.getByRole('textbox', { name: circle });
  await expect(hint).toHaveValue('3,3');
  await hint.fill('');
  await tools.getByRole('button', { name: '○', exact: true }).click();
  await hint.press('Enter');
  await expect(page.locator('[data-circle-lengths="○"]')).toHaveCount(2);
  await key('Undo');
  await expect(page.locator('[data-circle-lengths="○"]')).toHaveCount(1);
});

test('zero is a whole black line, while two sums of one cannot share a digit', async ({ page }, info) => {
  const { key } = await playCellBoard(page, 'japanesesums', 4, !!info.project.use.hasTouch, 10);
  await key('Editor');
  const tools = page.locator('.rule-board-tools');
  await tools.getByRole('combobox', { name: 'Side of grid' }).selectOption('top');
  await tools.getByRole('combobox', { name: 'Row or column number' }).selectOption({ label: '4' });
  const clue = tools.getByRole('textbox', { name: sums });
  await expect(clue).toHaveValue('0');
  await clue.fill('1,1');
  await expect(clue).toHaveAttribute('aria-invalid', 'true');
  await expect(tools.getByRole('button', { name: 'Apply to board' })).toBeDisabled();
  await clue.fill('３、３');
  await clue.press('Enter');
  const text = page.locator('[data-clue-side="top"][data-clue-index="3"]');
  await expect(text).toHaveAttribute('aria-label', '3,3');
  await expect(text.locator('text')).toHaveText(['3', '3']);
  await key('Undo');
  await expect(text).toHaveAttribute('aria-label', '0');
  await key('Solve');
  await expect(page.locator('.solver-layer [data-white-digit="0"]')).toHaveCount(9);
});

test('three outside sums keep their reading order on a narrow screen', async ({ page }, info) => {
  const { key } = await playCellBoard(page, 'japanesesums', 5, !!info.project.use.hasTouch, 41);
  await page.setViewportSize({ width: 320, height: 568 });
  await key('Editor');
  const tools = page.locator('.rule-board-tools');
  await tools.getByRole('combobox', { name: 'Side of grid' }).selectOption('left');
  await tools.getByRole('combobox', { name: 'Row or column number' }).selectOption({ label: '3' });
  const clue = tools.getByRole('textbox', { name: sums });
  await expect(clue).toHaveValue('3,2,1');
  const line = page.locator('[data-clue-side="left"][data-clue-index="2"]');
  await expect(line.locator('text')).toHaveText('3 2 1');
  await clue.fill('1、２、３');
  await clue.press('Enter');
  await expect(line.locator('text')).toHaveText('1 2 3');
  await key('Undo');
  await expect(line.locator('text')).toHaveText('3 2 1');
  await key('Solve');
  await expect(page.locator('.solver-layer [data-white-digit]')).toHaveCount(25);
});

test('each tool links only its own sentences even when several share an annotation', async ({ page }) => {
  let installed = false;
  page.on('response', response => {
    if (new URL(response.url()).pathname === '/rule-tapa/manifest.json') installed = true;
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules/?rule=tapa-japanesesums');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  const kit = page.locator('[data-source="kit"]');
  const tool = (id: string) => kit.locator('[data-tool="' + id + '"]');
  const outside = tool('tapa:out');
  await expect(outside.locator('code')).toHaveText(sums);
  await expect(tool('tapa:panel').locator('code')).toHaveText(circle);
  await expect(tool('tapa:circle').locator('code')).toHaveText('Circled cells');
  await expect(tool('param:digits').locator('code')).toHaveText(digits);
  const linked = page.locator('.rule-lines button.is-linked');
  const operator = page.locator('[data-source="program"] button').filter({ hasText: 'white-run-sums' });
  await outside.click();
  await expect(linked).toHaveCount(2);
  await expect(linked.last()).toContainText('A 0 outside');
  await expect(operator).toHaveClass(/is-linked/);
  await expect(kit.locator('[data-tool].is-linked')).toHaveCount(1);
  await linked.first().click();
  await expect(outside).toHaveClass(/is-linked/);
  await expect(kit.locator('[data-tool].is-linked')).toHaveCount(1);
  await tool('tapa:panel').click();
  await expect(linked).toHaveCount(4);
  await expect(outside).not.toHaveClass(/is-linked/);
  await operator.click();
  await expect(linked).toHaveCount(8);
  await expect(kit.locator('[data-tool].is-linked')).toHaveCount(4);
});

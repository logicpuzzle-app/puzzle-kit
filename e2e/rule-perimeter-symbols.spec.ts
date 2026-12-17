import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, requireRulePack, test } from './fixtures';

requireRulePack('tapa');

const mark = (page: Page, side: string, i: number) =>
  page.locator('.outside-clue-layer [data-clue-side="' + side + '"][data-clue-index="' + i + '"] text');
const group = (page: Page) => page.locator('.rule-board-tools');
const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first().click();

async function open(page: Page, example: string, index = 1) {
  let installed = false;
  page.on('response', response => { if (new URL(response.url()).pathname === '/rule-tapa/manifest.json') installed = true; });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules/?rule=tapa-' + example);
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  await page.locator('.rule-builtin').getByRole('combobox', { name: 'Example number' }).selectOption(String(index));
  await click(page, 'Play example');
  await expect(page.locator('.rule-workspace-bar')).toContainText('#' + index);
  await click(page, 'Editor');
}

async function resize(page: Page, cols: number) {
  await click(page, 'Grid Settings');
  const dialog = page.getByRole('heading', { name: 'Grid Settings', exact: true }).locator('..');
  await dialog.getByRole('spinbutton', { name: 'Columns' }).fill(String(cols));
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

async function position(page: Page, side: string, index: number) {
  return mark(page, side, index).evaluate(element => {
    const grid = document.querySelector('.topology-grid-lines,.square-grid-lines')!.getBoundingClientRect();
    const text = element.getBoundingClientRect();
    return {
      x: (text.x + text.width / 2 - grid.x) / grid.width,
      y: (text.y + text.height / 2 - grid.y) / grid.height,
      bottom: text.top > grid.bottom, right: text.left > grid.right,
      left: text.right < grid.left, fits: text.left >= 0 && text.right <= window.innerWidth,
    };
  });
}

test('outside formulas keep fractions and negative targets through editing, file IO and solving', async ({ page }) => {
  await open(page, 'operation', 17);
  const left = mark(page, 'left', 0), right = mark(page, 'right', 1);
  await expect(left).toHaveText('÷3/2');
  await expect(right).toHaveText('−(-1)');
  const readable = (label: typeof left) => label.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  expect(await readable(left)).toBeGreaterThanOrEqual(12);
  expect(await readable(right)).toBeGreaterThanOrEqual(12);
  expect(await position(page, 'left', 0)).toMatchObject({ left: true, fits: true });
  expect(await position(page, 'right', 1)).toMatchObject({ right: true, fits: true });
  const menus = group(page);
  await menus.getByRole('combobox', { name: 'Side of grid' }).selectOption('left');
  const formula = menus.getByRole('combobox', { name: 'Run calculation' });
  await expect(formula).toHaveValue('÷3/2');
  await formula.selectOption('+3');
  await expect(left).toHaveText('+3');
  await expect(right).toHaveText('−(-1)');
  await click(page, 'Undo');
  await expect(left).toHaveText('÷3/2');

  const [download] = await Promise.all([page.waitForEvent('download'), click(page, 'Save with rules')]);
  const buffer = await readFile(await download.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'expressions.json', mimeType: 'application/json' });
  await expect(left).toHaveText('÷3/2');
  await expect(right).toHaveText('−(-1)');
  expect(await readable(right)).toBeGreaterThanOrEqual(12);
  await click(page, 'Player');
  await click(page, 'Check progress');
  await expect(group(page).getByRole('status')).toHaveAttribute('data-result', 'possible');
});

test('line comparisons sit between adjacent rows and columns and never offer a last singleton', async ({ page }) => {
  await open(page, 'outside');
  const right = await position(page, 'right', 0), bottom = await position(page, 'bottom', 2);
  expect(right.right).toBe(true);
  expect(right.y).toBeCloseTo(1 / 6, 2);
  expect(bottom.bottom).toBe(true);
  expect(bottom.x).toBeCloseTo(3 / 6, 2);
  const pair = group(page).getByRole('combobox', { name: 'Row or column number' });
  await expect(pair.locator('option')).toHaveCount(5);
  await expect(pair.locator('option').last()).toHaveText('5 · 6');
  const sign = group(page).getByRole('combobox', { name: 'Compare black counts' });
  await expect(sign).toHaveValue('<');
  await sign.selectOption('>');
  await expect(mark(page, 'right', 0)).toHaveText('>');
  await sign.selectOption('');
  await expect(mark(page, 'right', 0)).toHaveCount(0);
  await click(page, 'Undo');
  await click(page, 'Undo');
  await expect(mark(page, 'right', 0)).toHaveText('<');
});

test('a pivot moves in one step and the default is drawn halfway between the two central columns', async ({ page }) => {
  await open(page, 'balance');
  const pivot = group(page).getByRole('combobox', { name: 'Pivot column' });
  const triangle = page.locator('.outside-clue-layer text');
  await expect(pivot).toHaveValue('2');
  await expect(triangle).toHaveText('▲');
  expect((await position(page, 'bottom', 2)).x).toBeCloseTo(0.5, 2);
  await pivot.selectOption({ label: '2' });
  await expect(triangle).toHaveCount(1);
  expect((await position(page, 'bottom', 1)).x).toBeCloseTo(0.3, 2);
  await click(page, 'Undo');
  await expect(pivot).toHaveValue('2');
  await pivot.selectOption('');
  await resize(page, 6);
  await expect(pivot).toHaveValue('');
  await expect(triangle).toHaveCount(1);
  const center = await position(page, 'bottom', 2);
  expect(center.bottom).toBe(true);
  expect(center.x).toBeCloseTo(0.5, 2);
});

test('long lines take typed results, reset when changing lines and reject a target outside the line budget', async ({ page }) => {
  await open(page, 'operation', 17);
  await resize(page, 16);
  const tools = group(page);
  await tools.getByRole('combobox', { name: 'Side of grid' }).selectOption('left');
  const row = tools.getByRole('combobox', { name: 'Row or column number' });
  const input = tools.getByRole('textbox', { name: 'Run calculation' });
  const apply = tools.getByRole('button', { name: 'Apply to board' });
  await expect(input).toHaveValue('÷3/2');
  await input.fill('×99999');
  await expect(apply).toBeDisabled();
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await expect(mark(page, 'left', 0)).toHaveText('÷3/2');
  await row.selectOption({ label: '2' });
  await expect(input).toHaveValue('');
  await input.fill('x１２');
  await apply.click();
  await expect(mark(page, 'left', 1)).toHaveText('×12');
  await input.fill('/1.5');
  await apply.click();
  await expect(mark(page, 'left', 1)).toHaveText('÷3/2');
  await click(page, 'Undo');
  await expect(input).toHaveValue('×12');
  await input.fill('');
  await apply.click();
  await expect(mark(page, 'left', 1)).toHaveCount(0);
  await expect(mark(page, 'left', 0)).toHaveText('÷3/2');
});

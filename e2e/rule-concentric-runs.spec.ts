import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

const entry = (page: Page, ring: 'Inner' | 'Outer') =>
  page.getByRole('textbox', { name: ring === 'Inner' ? 'Inner 8 cells' : 'Outer 16 cells', exact: true });
const hint = (page: Page, inner: string, outer: string) =>
  page.locator('.ring-hints > g[aria-label="Inner 8 cells ' + inner + ' / Outer 16 cells ' + outer + '"]');

test('an answer uses both rings, and undo restores the original clue and verdict', async ({ page }, info) => {
  const { mark, key, paint, verify } = await playCellBoard(page, 'visionary', 6, !!info.project.use.hasTouch);
  await expect(page.getByText(/Read the inner 8 cells/)).toBeVisible();
  await verify('possible');
  await key('Black');
  await mark(9);
  await expect(paint).toHaveCount(0);
  for (const i of [0, 1, 2, 3, 8, 14, 19, 20, 21, 22, 23, 26, 29, 34, 35]) await mark(i);
  await verify('correct');
  await key('Editor');
  await mark(9);
  await expect(entry(page, 'Inner')).toHaveValue('4');
  await expect(entry(page, 'Outer')).toHaveValue('1,5');
  await entry(page, 'Outer').fill('0');
  await key('Apply clue');
  await expect(hint(page, '4', '0')).toBeVisible();
  await key('Player');
  await verify('incorrect');
  await verify('conflict');
  await key('Editor');
  await key('Undo');
  await expect(hint(page, '4', '1,5')).toBeVisible();
  await key('Player');
  await verify('correct');
});

test('a blank inner ring is different from zero and survives a saved game', async ({ page }, info) => {
  const { mark, key, paint, verify } = await playCellBoard(page, 'visionary', 6, !!info.project.use.hasTouch, 15);
  const blank = hint(page, 'Blank', '2');
  await expect(blank).toBeVisible();
  await key('Black');
  await mark(6);
  await expect(paint).toHaveCount(0);
  await key('Editor');
  await mark(6);
  await expect(entry(page, 'Inner')).toHaveValue('');
  await expect(entry(page, 'Outer')).toHaveValue('2');
  await entry(page, 'Inner').fill('0');
  await key('Apply clue');
  await expect(hint(page, '0', '2')).toBeVisible();
  await entry(page, 'Outer').fill('');
  await key('Apply clue');
  await expect(hint(page, '0', 'Blank')).toBeVisible();
  await key('Clear both');
  await expect(page.locator('.ring-hints > g[aria-label]')).toHaveCount(4);
  await key('Undo');
  await key('Undo');
  await key('Undo');
  await expect(blank).toBeVisible();
  await key('Player');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await download.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'rings.json', mimeType: 'application/json' });
  await expect(blank).toBeVisible();
  await verify('possible');
});

test('a two-digit length stays a single number and invalid edits never erase another ring', async ({ page }, info) => {
  const { mark, key } = await playCellBoard(page, 'visionary', 8, !!info.project.use.hasTouch, 17);
  await key('Editor');
  await mark(21);
  const near = entry(page, 'Inner'), far = entry(page, 'Outer');
  await expect(far).toHaveValue('13');
  const before = await near.inputValue();
  await far.fill('1,3');
  await key('Apply clue');
  const changed = hint(page, before || 'Blank', '1,3');
  await expect(changed.locator('[data-ring-band=outer]')).toHaveText('1·3');
  for (const bad of ['17', '0,1', '1/3', '14,1']) {
    await far.fill(bad);
    await key('Apply clue');
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(changed).toBeVisible();
    await expect(near).toHaveValue(before);
  }
  await key('Undo');
  await expect(far).toHaveValue('13');
});

test('six outer runs occupy two separate rows on a narrow display and in the solver', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const { key } = await playCellBoard(page, 'visionary', 8, !!info.project.use.hasTouch, 21);
  const complex = hint(page, '4', '1,1,1,1,1,2');
  const texts = complex.locator('text');
  const check = async () => {
    await expect(complex).toBeInViewport();
    await expect(texts).toHaveText(['4', '1·1·1', '1·1·2']);
    const boxes = await texts.evaluateAll(elements => elements.map(t => t.getBoundingClientRect().toJSON()));
    expect(boxes[0].bottom).toBeLessThanOrEqual(boxes[1].top + 0.25);
    expect(boxes[1].bottom).toBeLessThanOrEqual(boxes[2].top + 0.25);
  };
  await check();
  await key('Editor');
  await check();
  await key('Solve');
  await expect(page.locator('.solver-layer rect,.solver-layer polygon')).toHaveCount(30);
  await check();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('inner and outer tools have separate readings and share the zero and blank rules', async ({ page }) => {
  let installed = false;
  page.on('response', response => {
    if (new URL(response.url()).pathname === '/rule-tapa/manifest.json') installed = true;
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules/?rule=tapa-visionary');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  const inner = page.locator('[data-source="kit"] [data-tool="ring-runs"]');
  const outer = page.locator('[data-source="kit"] [data-tool="tapa:panel"]');
  const linked = page.locator('.rule-lines button.is-linked');
  await expect(inner.locator('code')).toHaveText('Inner 8 cells');
  await expect(outer.locator('code')).toHaveText('Outer 16 cells');
  await inner.click();
  await expect(linked).toHaveCount(4);
  await expect(linked.first()).toContainText('eight neighbors');
  await outer.click();
  await expect(linked).toHaveCount(4);
  await expect(linked.first()).toContainText('16 cells');
  await linked.filter({ hasText: 'A zero means' }).click();
  await expect(inner).toHaveClass(/is-linked/);
  await expect(outer).toHaveClass(/is-linked/);
});

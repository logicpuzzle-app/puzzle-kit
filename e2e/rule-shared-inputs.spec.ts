import { readFile } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import { expect, requireRulePack, test } from './fixtures';

requireRulePack('engine');

async function open(page: Page, key: string) {
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'ja'));
  let installed = false;
  page.on('response', response => {
    if (new URL(response.url()).pathname === '/rule-engine/kit/inputs.js' && response.ok()) installed = true;
  });
  await page.goto('/rules/?rule=' + encodeURIComponent(key));
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the installed input vocabulary');
  await page.locator('.rule-builtin button').first().click();
  const svg = page.locator('svg[data-input-board]');
  await expect(svg).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
  const bar = page.locator('.rule-workspace-bar');
  const tool = (name: string) => page.locator('[data-clue-tool="' + name + '"]').click();
  const site = (slot: number) => svg.locator('[data-input-slot="' + slot + '"]');
  const save = async () => {
    const [file] = await Promise.all([
      page.waitForEvent('download'), bar.getByRole('button', { name: 'ルール付き保存' }).click(),
    ]);
    const buffer = await readFile(await file.path());
    const { format, board } = JSON.parse(buffer.toString());
    expect(format).toBe('puzzle-kit/rule-board');
    const { problem, answer } = board.state;
    const marks = Object.values(problem.symbols).map(s => (s as { ruleClue: unknown }).ruleClue);
    return { marks, settings: problem.ruleParameters.inputs, answer, buffer };
  };
  const history = (name: string) => page.locator('button[title="' + name + '"]:visible').first().click();
  return { svg, site, tool, save, bar, undo: () => history('元に戻す'), redo: () => history('やり直す') };
}

async function center(target: Locator): Promise<[number, number]> {
  const box = (await target.boundingBox())!;
  return [box.x + box.width / 2, box.y + box.height / 2];
}

test('shared clue targets survive a native save and a new session', async ({ page }) => {
  const { tool, site, save, svg } = await open(page, 'rule-0019');
  await tool('white');
  await site(1).click();
  await tool('edge-black');
  await site(1).click();
  await tool('vertex-white');
  await site(10).click();
  const file = await save();
  expect(file.marks).toEqual([
    { field: 'cells', value: 'white' }, { field: 'edgeClues', value: 'black' },
    { field: 'vertexClues', value: 'white' },
  ]);
  const image = await svg.locator('image').getAttribute('href');
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'points.json', mimeType: 'application/json', buffer: file.buffer,
  });
  await expect(svg.locator('image')).toHaveAttribute('href', image!);
  expect((await save()).marks).toEqual(file.marks);
});

test('a drag is one edit, with keyboard navigation and erase', async ({ page }) => {
  const { tool, site, save, undo, redo } = await open(page, 'akari-rgb');
  await tool('red');
  await page.mouse.move(...await center(site(0)));
  await page.mouse.down();
  await page.mouse.move(...await center(site(4)));
  await page.mouse.up();
  const red = { field: 'cells', value: 'red' };
  expect((await save()).marks).toEqual(Array(5).fill(red));
  await undo();
  expect((await save()).marks).toEqual([]);
  await redo();
  await site(0).focus();
  await page.keyboard.press('ArrowRight');
  await expect(site(1)).toBeFocused();
  await page.keyboard.press('Delete');
  expect((await save()).marks).toEqual(Array(4).fill(red));
  await site(1).press('Enter');
  await site(4).click({ button: 'right' });
  await page.locator('[data-input-erase]').click();
  await site(0).click();
  expect((await save()).marks).toEqual(Array(3).fill(red));
});

test('combined symbols and their individual undo steps', async ({ page }) => {
  const { site, tool, save, undo } = await open(page, 'heterocut');
  for (const direction of ['u', 'r', 'd', 'l']) {
    await tool('arrow-' + direction);
    await site(10).click();
  }
  expect((await save()).marks).toEqual([{ field: 'cells', value: 'arrow-urdl' }]);
  await undo();
  expect((await save()).marks).toEqual([{ field: 'cells', value: 'arrow-urd' }]);
});

for (const [key, body, first, second] of [
  ['rule-0385', 'number', 1, 'start/1'],
  ['rule-0189', 'number', 1, 'start/1'],
  ['kaisu', 'circle', 'circle', 'start/circle'],
  ['rule-0006', 'horizontal', 'horizontal', 'start:horizontal'],
] as const) test('moving a start restores the underlying clue in one edit ' + key, async ({ page }) => {
  const { site, tool, save, undo, redo } = await open(page, key);
  const mark = (value: number | string) => ({ field: 'cells', value });
  await tool(body);
  await site(0).click();
  await tool('start');
  await site(0).click();
  expect((await save()).marks).toEqual([mark(second)]);
  await site(3).click();
  expect((await save()).marks).toEqual([mark(first), mark('start')]);
  await undo();
  expect((await save()).marks).toEqual([mark(second)]);
  await redo();
  expect((await save()).marks).toEqual([mark(first), mark('start')]);
});

test('four compass arms keep unknowns distinct from zeros', async ({ page }) => {
  const { site, tool, save } = await open(page, 'rule-0152');
  await tool('compass');
  const palette = page.locator('.kit-palette');
  await palette.getByLabel('↑', { exact: true }).fill('２');
  await palette.getByLabel('→', { exact: true }).fill('0');
  await palette.getByLabel('←', { exact: true }).fill('1');
  await site(9).click();
  expect((await save()).marks).toEqual([{ field: 'cells', value: 'seq:2,0,?,1' }]);
});

test('outside corners and editable frame lines keep separate slots', async ({ page }) => {
  const { site, tool, save, svg } = await open(page, 'x-sums');
  await tool('outside-ray-sum');
  await expect(svg.locator('[data-input-slot]')).toHaveCount(36);
  await site(32).click();
  const corner = await save();
  expect(corner.settings.corners).toBe(true);
  expect(corner.marks).toEqual([{ field: 'outside', value: 'up:1' }]);
  const next = await open(page, 'rule-0053');
  await next.tool('outside-in');
  await next.site(0).click();
  await next.tool('outside-out');
  await next.site(8).click();
  await next.bar.getByRole('button', { name: '解答', exact: true }).click();
  await expect(next.svg.locator('[data-input-slot]')).toHaveCount(112 + 32);
  await expect(next.svg).toHaveAttribute('data-input-board', 'line');
  expect((await next.save()).marks).toEqual([{ field: 'outside', value: 'in' }, { field: 'outside', value: 'out' }]);
});

test('optional settings can be rejected, cleared and restored', async ({ page }) => {
  const { save, undo } = await open(page, 'nombre');
  const field = page.locator('[data-input-field=numbers]');
  const update = async (text: string) => {
    await field.locator('input').fill(text);
    await field.getByRole('button', { name: '適用' }).click();
  };
  await update('2, 2');
  await expect(page.locator('.kit-palette [role=alert]')).toBeVisible();
  expect((await save()).settings.values).toEqual({});
  await update('2、3、4');
  await expect(page.locator('.kit-palette [role=alert]')).toHaveCount(0);
  expect((await save()).settings.values).toEqual({ numbers: [2, 3, 4] });
  await update('');
  expect((await save()).settings.values).toEqual({});
  await undo();
  await expect(field.locator('input')).toHaveValue('2, 3, 4');
});

test('trial marks keep their value and can be accepted or discarded', async ({ page }) => {
  const { svg, site, bar, save } = await open(page, 'rule-0090');
  await bar.getByRole('button', { name: '解答', exact: true }).click();
  await page.locator('[data-answer-tool="2"]').click();
  const trial = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
  const content = async () => decodeURIComponent((await svg.locator('image').getAttribute('href'))!);
  const initial = await content();
  await trial('仮置き開始');
  await site(0).click();
  expect(await content()).toContain('class="trial ');
  await trial('取消');
  expect(await content()).toBe(initial);
  await trial('仮置き開始');
  await site(0).click();
  await trial('確定');
  expect(await content()).not.toContain('class="trial ');
  expect(Object.values((await save()).answer.numbers)).toMatchObject([{ value: '2' }]);
});

test('zoomed pan moves the viewport without entering a clue', async ({ page }) => {
  const { svg, save } = await open(page, 'rule-0090');
  const zoom = page.locator('[data-canvas-zoom]');
  await zoom.locator('button').last().click();
  await zoom.locator('button').last().click();
  await zoom.locator('[data-input-pan]').click();
  const viewport = page.locator('.rule-face-scroll');
  const [x, y] = await center(viewport);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 80, y - 70, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => viewport.evaluate(n => n.scrollLeft)).toBeGreaterThan(0);
  await expect.poll(() => viewport.evaluate(n => n.scrollTop)).toBeGreaterThan(0);
  expect((await save()).marks).toEqual([]);
  await zoom.getByText('150%', { exact: true }).click();
  await expect(svg).toHaveAttribute('data-moving', 'false');
  await expect(zoom.locator('[data-input-pan]')).toHaveCount(0);
});

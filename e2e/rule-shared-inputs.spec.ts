import { readFile } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import { expect, requireRulePack, test } from './fixtures';

requireRulePack('engine');

async function open(page: Page, key: string, language: 'ja' | 'en' = 'ja') {
  await page.addInitScript(lang => localStorage.setItem('puzzlekit-language', lang), language);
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
      page.waitForEvent('download'), bar.getByRole('button', { name: language === 'ja' ? 'ルール付き保存' : 'Save with rules' }).click(),
    ]);
    const buffer = await readFile(await file.path());
    const { format, board } = JSON.parse(buffer.toString());
    expect(format).toBe('puzzle-kit/rule-board');
    const { problem, answer } = board.state;
    const marks = Object.values(problem.symbols).map(s => (s as { ruleClue: unknown }).ruleClue);
    const arrows = (Object.values(problem.specials) as { data: { growthOrder: number }; points: string[] }[])
      .sort((a, b) => a.data.growthOrder - b.data.growthOrder).map(s => s.points);
    return { marks, settings: problem.ruleParameters.inputs, arrows, answer, buffer };
  };
  const history = (name: string) => page.locator('button[title="' + name + '"]:visible').first().click();
  return { svg, site, tool, save, bar, undo: () => history(language === 'ja' ? '元に戻す' : 'Undo'), redo: () => history(language === 'ja' ? 'やり直す' : 'Redo') };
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

test('growth arrows follow dragged and keyboard paths and reject partial edits', async ({ page }) => {
  const { site, save, svg, undo, redo, tool } = await open(page, 'evolmino');
  const arrow = page.locator('[data-input-field=growthArrows]');
  await arrow.click();
  const paths = async () => (await save()).arrows;
  await page.mouse.move(...await center(site(0)));
  await page.mouse.down();
  await page.mouse.move(...await center(site(2)));
  await page.mouse.move(...await center(site(10)));
  await page.mouse.up();
  const first = await paths();
  expect(first).toHaveLength(1);
  expect(first[0]).toHaveLength(4);
  await undo();
  expect(await paths()).toEqual([]);
  await redo();
  expect(await paths()).toEqual(first);
  await tool('unused');
  await site(1).click();
  await expect(page.locator('.kit-palette [role=alert]')).toBeVisible();
  expect((await save()).marks).toEqual([]);
  await arrow.click();
  await site(8).press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  const file = await save();
  expect(file.arrows.map(p => p.length)).toEqual([4, 3]);
  const art = await svg.locator('image').getAttribute('href');
  await site(1).press('Delete');
  expect(await paths()).toEqual([file.arrows[1]]);
  await undo();
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'arrows.json', mimeType: 'application/json', buffer: file.buffer,
  });
  await expect(svg.locator('image')).toHaveAttribute('href', art!);
  expect(await paths()).toEqual(file.arrows);
});

test('draw connected figures and keep the remaining clues when deleting a figure', async ({ page }) => {
  const { site, save, undo, redo, svg } = await open(page, 'rule-0133');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const gallery = page.locator('[data-input-field=figures]');
  await button('見本を追加').click();
  const dialog = page.getByRole('dialog', { name: '見本 2' });
  await expect(dialog).toBeVisible();
  await expect(button('見本を保存')).toBeDisabled();
  await button('右 1 1').click();
  await button('下 2 2').click();
  await expect(button('見本を保存')).toBeDisabled();
  await button('下 1 2').click();
  const alignment = await dialog.locator('.kit-sketch').evaluate(sketch => {
    const dots = Array.from(sketch.querySelectorAll(':scope > span'), dot => dot.getBoundingClientRect());
    return Array.from(sketch.querySelectorAll('button > span'), line => {
      const { x, y, width, height } = line.getBoundingClientRect();
      return [0, 1].every(t => {
        const px = x + width * (width > height ? t : .5), py = y + height * (width > height ? .5 : t);
        return dots.some(d => Math.abs(d.x + d.width / 2 - px) < 1 && Math.abs(d.y + d.height / 2 - py) < 1);
      });
    });
  });
  expect(alignment).toEqual(Array(24).fill(true));
  await button('見本を保存').click();
  await expect(dialog).toHaveCount(0);
  await expect(button('見本 2')).toHaveAttribute('aria-pressed', 'true');
  await site(0).click();
  const before = await save();
  expect(before.marks).toEqual([{ field: 'cells', value: 2 }]);
  expect(before.settings.figures[1]).toEqual({ h: 4, w: 4, segments: [
    [[0, 0], [0, 1]], [[1, 1], [2, 1]], [[0, 1], [1, 1]],
  ] });
  await button('見本を編集').click();
  await expect(button('見本を削除')).toBeDisabled();
  await page.keyboard.press('Escape');
  await gallery.getByRole('button', { name: '見本 1', exact: true }).click();
  await button('見本を編集').click();
  await button('見本を削除').click();
  const reduced = await save();
  expect(reduced.settings.figures).toEqual([before.settings.figures[1]]);
  expect(reduced.marks).toEqual([{ field: 'cells', value: 1 }]);
  const art = await svg.locator('image').getAttribute('href');
  await undo();
  expect((await save()).marks).toEqual(before.marks);
  await redo();
  await expect(svg.locator('image')).toHaveAttribute('href', art!);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'figures.json', mimeType: 'application/json', buffer: reduced.buffer,
  });
  await expect(svg.locator('image')).toHaveAttribute('href', art!);
  expect((await save()).settings).toEqual(reduced.settings);
});

test('edit the word list and alphabet together and keep only valid answers', async ({ page }) => {
  const { site, bar, save, undo, redo, tool } = await open(page, 'rule-0233');
  const words = page.locator('[data-input-field=wordBank] textarea');
  const letters = page.locator('[data-input-field=alphabet] input');
  const update = async (alphabet: string, list: string) => {
    await letters.fill(alphabet);
    await words.fill(list);
    await page.locator('.kit-fields').getByRole('button', { name: '適用' }).click();
  };
  const play = () => bar.getByRole('button', { name: '解答', exact: true }).click();
  const edit = () => bar.getByRole('button', { name: '作問', exact: true }).click();
  await tool('letter');
  await update('BCZ', 'BAD');
  await expect(page.locator('.kit-palette [role=alert]')).toBeVisible();
  await update('ＢＣＺ', 'cz、zc');
  expect((await save()).settings.values).toEqual({ alphabet: 'BCZ', wordBank: ['CZ', 'ZC'] });
  await site(1).click();
  expect((await save()).marks).toEqual([{ field: 'cells', value: 'B' }]);
  await play();
  await expect(page.locator('[data-answer-tool="1"]')).toHaveCount(0);
  await expect(page.locator('[data-answer-tool="2"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-answer-tool="3"]').click();
  await site(0).click();
  const marked = (await save()).answer.numbers;
  expect(Object.values(marked)).toMatchObject([{ value: '3' }]);
  await edit();
  await update('BZ', '');
  expect((await save()).answer.numbers).toEqual({});
  await undo();
  expect((await save()).answer.numbers).toEqual(marked);
  await expect(words).toHaveValue('CZ, ZC');
  await redo();
  await update('AZ', '');
  await expect(page.locator('.kit-palette [role=alert]')).toBeVisible();
  expect((await save()).settings.values).toEqual({ alphabet: 'BZ', wordBank: [] });
});

for (const [key, initial, other] of [
  ['rule-0051', '5', '4'], ['pentominous', '5', '4'], ['tet-color', '4', '5'],
]) {
  test('show the effective piece size in both modes and restore it on undo for ' + key, async ({ page }) => {
    const { bar, save, undo } = await open(page, key);
    const field = page.locator('[data-input-field=pieceSize]');
    const select = field.locator('select');
    const before = (await save()).settings.values;
    await expect(select).toHaveValue(initial);
    await bar.getByRole('button', { name: '解答', exact: true }).click();
    await expect(field).toHaveText('ピースのマス数 ' + initial);
    await bar.getByRole('button', { name: '作問', exact: true }).click();
    await select.selectOption(other);
    expect((await save()).settings.values.pieceSize).toBe(Number(other));
    await undo();
    await expect(select).toHaveValue(initial);
    expect((await save()).settings.values).toEqual(before);
  });
}

test('apply and undo ship counts, sizes and normal or crossing links', async ({ page }) => {
  const { save, undo } = await open(page, 'the-convoy');
  const update = async (field: string, value: string) => {
    const form = page.locator('[data-input-field="' + field + '"]');
    await form.locator('input').fill(value);
    await form.getByRole('button', { name: '適用' }).click();
  };
  await update('pieceCount', '7');
  await update('pieceSize', '12');
  expect((await save()).settings.values).toEqual({ pieceCount: 7, pieceSize: 12 });
  await undo();
  expect((await save()).settings.values).toEqual({ pieceCount: 7, pieceSize: 5 });
  const ichimaga = await open(page, 'rule-0141');
  const mode = page.locator('[data-input-field=linkMode] select');
  for (const linkMode of ['magnetic', 'crossing', '']) {
    await mode.selectOption(linkMode);
    expect((await ichimaga.save()).settings.values).toEqual(linkMode ? { linkMode } : {});
  }
  await ichimaga.undo();
  await expect(mode).toHaveValue('crossing');
});

test('a split count can leave one direction unknown', async ({ page }) => {
  const { site, save, tool } = await open(page, 'rule-0027');
  await tool('split-counts');
  const palette = page.locator('.kit-palette');
  await palette.getByLabel('下', { exact: true }).fill('3');
  await palette.getByLabel('右', { exact: true }).fill('');
  await site(0).click();
  expect((await save()).marks).toEqual([{ field: 'cells', value: 'seq:3,?' }]);
});

async function paired(page: Page, key: string) {
  const workspace = await open(page, key);
  const { bar, svg } = workspace;
  const play = () => bar.getByRole('button', { name: '解答', exact: true }).click();
  const group = (layer: string) => page.locator('[data-answer-layer="' + layer + '"]');
  const select = async (layer: string, n: number) => {
    const button = group(layer).locator('[data-answer-tool="' + n + '"]');
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.kit-palette [aria-pressed=true]')).toHaveCount(1);
    await expect(svg).toHaveAttribute('data-input-board', layer);
  };
  const content = async () => decodeURIComponent((await svg.locator('image').getAttribute('href'))!);
  return { ...workspace, select, play, group, content };
}

test('the English editor names the black cell and keeps its installed clue value', async ({ page }) => {
  const { site, save } = await open(page, 'implicit-directors', 'en');
  await page.locator('.kit-palette').getByRole('button', { name: 'Black cell', exact: true }).click();
  await site(0).click();
  expect((await save()).marks).toEqual([{ field: 'cells', value: 'sea' }]);
});

test('shade and colored lines survive trial, erase, undo and reopening together', async ({ page }) => {
  const { play, select, site, save, content, group } = await paired(page, 'rb-loop');
  await play();
  await select('shade', 1);
  await site(0).focus();
  await page.keyboard.press('Enter');
  await select('line', 2);
  await site(1).click();
  const marked = await content();
  expect(marked).toContain('class="trail rb-blue"');
  const trial = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
  await trial('仮置き開始');
  await select('line', 1);
  await site(2).click();
  await select('shade', 0);
  await site(3).click();
  const temporary = await content();
  expect(temporary).toContain('class="trial ');
  expect(temporary).toContain('trial-dots');
  expect(temporary).toContain('trial-thin');
  await trial('取消');
  expect(await content()).toBe(marked);
  await group('line').locator('[data-input-erase]').click();
  await site(1).click();
  const erased = (await save()).answer;
  expect(Object.keys(erased.surfaces)).toHaveLength(1);
  expect(Object.keys(erased.lines)).toHaveLength(0);
  await page.getByRole('button', { name: '元に戻す', exact: true }).first().click();
  await select('line', 1);
  await site(2).click();
  await select('line', 0);
  await site(3).click();
  const { answer, buffer } = await save();
  const art = await content();
  expect(art).toContain('class="trail rb-red"');
  expect(art).toContain('class="trail rb-blue"');
  expect(Object.values(answer.surfaces)).toMatchObject([{ displayMode: 'fill' }]);
  expect(Object.keys(answer.lines)).toHaveLength(2);
  expect(Object.values(answer.lines)).toEqual(expect.arrayContaining([
    expect.objectContaining({ ruleColor: 'blue' }), expect.objectContaining({ ruleColor: 'red' }),
  ]));
  expect(Object.values(answer.symbols)).toMatchObject([{ pointType: 'edge', symbolType: 'cross' }]);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'colors.json', mimeType: 'application/json', buffer,
  });
  await expect(group('line')).toBeVisible();
  expect(await content()).toBe(art);
  expect((await save()).answer).toEqual(answer);
});

test('line first keeps light, dark, explicit zero and the combined clue separate', async ({ page }) => {
  const { play, select, site, save, tool, content, svg } = await paired(page, 'cross-border-parity-loop');
  for (const key of ['number-zero', 'paired-count', 'black']) {
    await tool(key);
    await site(0).click();
  }
  expect((await save()).marks).toEqual([{ field: 'cells', value: '1@1/black' }]);
  await play();
  await expect(svg).toHaveAttribute('data-input-board', 'line');
  await select('line', 1);
  await site(2).click();
  await select('shade', 2);
  await site(1).click();
  await select('shade', 1);
  await site(2).click();
  await select('shade', 0);
  await site(0).click();
  expect(await content()).toContain('class="kit-explicit-dot"');
  const { answer } = await save();
  expect(Object.keys(answer.numbers)).toHaveLength(3);
  expect(Object.values(answer.numbers)).toEqual(expect.arrayContaining(
    ['0', '1', '2'].map(value => expect.objectContaining({ value })),
  ));
  expect(Object.keys(answer.lines)).toHaveLength(1);
  await site(0).focus();
  await page.keyboard.press('Delete');
  expect(await content()).not.toContain('class="kit-explicit-dot"');
});

test('skating directions and the outside shading option use their own stored fields', async ({ page }) => {
  const { play, select, site, save } = await paired(page, 'skating');
  await play();
  await select('line', 2);
  await site(1).click();
  const { answer } = await save();
  expect(Object.values(answer.lines)).toMatchObject([{ directed: 'midpoint', arrowDirection: 'backward' }]);
  expect(Object.values(answer.lines)[0]).not.toHaveProperty('ruleColor');
  const next = await paired(page, 'retsurin');
  for (const option of ['outsideShading', 'grayClues']) {
    await page.locator('[data-input-field="' + option + '"] input').check();
  }
  expect((await next.save()).settings.values).toEqual({ outsideShading: true, grayClues: true });
  await next.undo();
  expect((await next.save()).settings.values).toEqual({ outsideShading: true });
  await next.play();
  await expect(page.locator('[data-input-field=outsideShading]')).toContainText('輪の外');
  await expect(page.locator('[data-input-field=grayClues]')).toHaveCount(0);
});

test('La Paz restores a shaded clue, explicit dot and vertex borders after editing conditions and reopening', async ({ page }) => {
  const { bar, play, select, group, site, tool, save, content, undo } = await paired(page, 'rule-0484');
  await tool('number-zero');
  await site(0).click();
  await site(1).click();
  const toggle = page.locator('[data-input-field=shape] input');
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await play();
  await select('shade', 1);
  await site(0).click();
  await select('shade', 0);
  await site(1).click();
  expect(await content()).toContain('class="kit-explicit-dot"');
  await select('border', 1);
  await site(0).click();
  await select('border', 0);
  await site(2).click();
  const { answer, buffer, settings } = await save();
  expect(settings.values).toEqual({ shape: 'liar' });
  expect(Object.keys(answer.surfaces)).toHaveLength(2);
  expect(Object.values(answer.lines)).toMatchObject([{ fromType: 'vertex', toType: 'vertex', lineTarget: 'edge' }]);
  expect(Object.values(answer.symbols)).toMatchObject([{ pointType: 'edge', symbolType: 'cross' }]);
  await group('border').locator('[data-input-erase]').click();
  await site(0).click();
  const erased = (await save()).answer;
  expect(Object.keys(erased.lines)).toHaveLength(0);
  expect(erased.surfaces).toEqual(answer.surfaces);
  expect(erased.symbols).toEqual(answer.symbols);
  await page.getByRole('button', { name: '元に戻す', exact: true }).first().click();
  await bar.getByRole('button', { name: '作問', exact: true }).click();
  await toggle.uncheck();
  const fixed = await save();
  expect(fixed.settings.values).toEqual({});
  expect(Object.keys(fixed.answer.surfaces)).toHaveLength(0);
  expect(fixed.answer.lines).toEqual(answer.lines);
  expect(fixed.answer.symbols).toEqual(answer.symbols);
  await undo();
  await expect(toggle).toBeChecked();
  expect((await save()).answer).toEqual(answer);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'la-paz.json', mimeType: 'application/json', buffer,
  });
  await expect(group('border')).toBeVisible();
  expect(await content()).toContain('class="kit-explicit-dot"');
  expect((await save()).answer).toEqual(answer);
});

test('Gravel follows tilted cells through the diamond tips, keyboard navigation and combined clues', async ({ page }) => {
  const { tool, site, play, select, save, content } = await paired(page, 'gravel');
  await tool('number');
  await page.locator('.kit-palette input[type=number]').fill('10');
  await site(0).scrollIntoViewIfNeeded();
  const box = (await site(0).boundingBox())!;
  // Inside the left corner of the diamond but outside an unrotated cell.
  const x = box.x + box.width * 0.06, y = box.y + box.height / 2;
  if (test.info().project.use.hasTouch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await tool('black');
  await site(0).click();
  expect((await save()).marks).toEqual([{ field: 'cells', value: 'black:10' }]);
  expect(await content()).toContain('class="wall-num">10</text>');
  await play();
  await select('shade', 1);
  await expect(site(0)).toHaveAttribute('aria-disabled', 'true');
  await site(0).focus();
  await page.keyboard.press('ArrowRight');
  await expect(site(1)).toBeFocused();
  await expect(site(1)).toHaveAccessibleName('マス 1行2列');
  await page.keyboard.press('Enter');
  await select('border', 1);
  await site(0).click();
  const { answer } = await save();
  expect(Object.values(answer.surfaces)).toMatchObject([{ displayMode: 'fill' }]);
  expect(Object.values(answer.lines)).toMatchObject([{ fromType: 'vertex', toType: 'vertex' }]);
});

test('Tetritory locks the two borders beside a blocked corner and keeps the base tools separate', async ({ page }) => {
  const { tool, site, play, select, group, save } = await paired(page, 'tetritory');
  await tool('unused');
  await site(0).click();
  await play();
  await expect(group('shade')).toContainText('基地なし');
  await select('shade', 1);
  await expect(site(0)).toHaveAttribute('aria-disabled', 'true');
  await site(1).click();
  await select('shade', 0);
  await site(2).click();
  await select('border', 1);
  await expect(site(0)).toHaveAttribute('aria-disabled', 'true');
  await expect(group('border')).not.toContainText('基地');
  await expect(page.locator('[data-input-slot][aria-disabled=true]')).toHaveCount(2);
  await site(1).click();
  const { answer } = await save();
  expect(Object.keys(answer.surfaces)).toHaveLength(2);
  expect(Object.keys(answer.lines)).toHaveLength(1);
});

test('Heyajirimisaki keeps room counts and central marks independently editable', async ({ page }) => {
  const { tool, site, save, undo, play, select } = await paired(page, 'rule-0177');
  const palette = page.locator('.kit-palette');
  const expectCell = async (value: string | number) => {
    expect((await save()).marks).toEqual([{ field: 'cells', value }]);
  };
  await tool('room-question');
  await site(0).click();
  await tool('circle-count');
  await palette.getByRole('spinbutton', { name: '見通し' }).fill('0');
  await site(0).click();
  await expectCell('?/circle:0');
  await site(0).click();
  await expectCell('room-question');
  await undo();
  await tool('number-zero');
  await palette.getByLabel('数字', { exact: true }).fill('2');
  await site(0).click();
  await expectCell('2/circle:0');
  await tool('arrow-unknown');
  await palette.getByRole('combobox', { name: '向き', exact: true }).selectOption('right');
  await site(0).click();
  await expectCell('2/right:?');
  await play();
  await select('shade', 1);
  await expect(site(0)).toHaveAttribute('aria-disabled', 'true');
  await expect(site(1)).toHaveAttribute('aria-disabled', 'false');
});

test('Bonsai reserves the root for the bottom row and draws only explicit no-root dots', async ({ page }) => {
  const { tool, site, svg, play, group, select, save, content } = await paired(page, 'bonsai');
  await tool('bird');
  await site(0).click();
  await play();
  await select('shade', 1);
  await expect(group('shade')).toContainText('根元なし');
  await expect(site(0)).toHaveAttribute('aria-disabled', 'true');
  const allowed = svg.locator('[data-input-slot][aria-disabled=false]');
  await expect(allowed).toHaveCount(8);
  await expect(allowed.first()).toHaveAccessibleName('マス 8行1列');
  const dots = () => content().then(s => s.match(/r="2\.8"/g) ?? []);
  expect(await dots()).toHaveLength(0);
  await allowed.first().click();
  await select('shade', 0);
  await allowed.nth(1).click();
  expect(await dots()).toHaveLength(1);
  await select('line', 1);
  await site(0).click();
  const { answer, marks } = await save();
  expect(marks).toEqual([{ field: 'cells', value: 'bird' }]);
  expect(Object.keys(answer.lines)).toHaveLength(1);
  expect(Object.keys(answer.surfaces)).toHaveLength(2);
});

test('LIX Loop reopens arrow letters, plain questions and both switches in English', async ({ page }) => {
  const { site, tool, save, svg } = await open(page, 'lix-loop', 'en');
  const palette = page.locator('.kit-palette');
  await tool('lix-clue');
  await palette.getByRole('combobox', { name: 'Direction', exact: true }).selectOption('left');
  const letters = palette.getByRole('combobox', { name: 'Most frequent', exact: true });
  await expect(letters.locator('option')).toHaveText(['L', 'I', 'X', 'LI', 'LX', 'IX', 'LIX', '?']);
  await letters.selectOption('LIX');
  await site(2).click();
  await letters.selectOption('?');
  await site(4).click();
  await tool('question');
  await site(6).click();
  await palette.getByLabel('All shaded cells outside the loop').check();
  const before = await svg.locator('image').getAttribute('href');
  await palette.getByLabel('Gray clue cells').check();
  const after = await svg.locator('image').getAttribute('href');
  expect(after).not.toBe(before);
  const file = await save();
  expect(file.marks).toEqual(['left-LIX', 'left-?', 'question'].map(value => ({ field: 'cells', value })));
  expect(file.settings.values).toEqual({ outsideShading: true, grayClues: true });
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'lix.json', mimeType: 'application/json', buffer: file.buffer,
  });
  await expect(svg.locator('image')).toHaveAttribute('href', after!);
  await expect(palette.getByLabel('Gray clue cells')).toBeChecked();
  expect((await save()).marks).toEqual(file.marks);
});

test('Magic Shape validates a piece before applying it and fixes both edge clues', async ({ page }) => {
  const { tool, site, save, play, select, undo, redo } = await paired(page, 'magic-shape');
  const field = page.locator('[data-input-field=shape]');
  const shape = field.locator('input');
  const apply = field.getByRole('button', { name: '適用' });
  const original = (await save()).settings;
  await shape.fill('#./.#');
  await expect(shape).toHaveAttribute('aria-invalid', 'true');
  await expect(field.getByRole('alert')).toBeVisible();
  await expect(apply).toBeDisabled();
  expect((await save()).settings).toEqual(original);
  await shape.fill('＃＃＃／．＃．');
  await expect(field.getByRole('img')).toHaveAccessibleName('###/.#.');
  await apply.click();
  await undo();
  await expect(shape).toHaveValue(original.values.shape);
  await redo();
  await expect(shape).toHaveValue('###/.#.');
  const count = page.locator('[data-input-field=pieceCount]');
  await count.locator('input').fill('5');
  await count.getByRole('button').click();
  await tool('edge-bar');
  await site(0).click();
  await tool('edge-join');
  await site(1).click();
  await play();
  await select('line', 1);
  await expect(site(0)).toHaveAttribute('aria-disabled', 'true');
  await expect(site(1)).toHaveAttribute('aria-disabled', 'true');
  await site(2).click();
  const { marks, settings, answer } = await save();
  expect(marks).toEqual([{ field: 'edgeClues', value: 'bar' }, { field: 'edgeClues', value: 'join' }]);
  expect(settings.values).toEqual({ pieceCount: 5, shape: '###/.#.' });
  expect(Object.keys(answer.lines)).toHaveLength(1);
});

test('Falling Letters separates shading, empty entries, fixed colors and two-digit numbers', async ({ page }) => {
  const { site, tool, save, play, select, content, group } = await paired(page, 'rule-0146');
  await tool('black');
  await site(0).click();
  await tool('white');
  await site(1).click();
  await play();
  await expect(group('shade')).toHaveAccessibleName('塗り');
  await expect(group('value')).toHaveAccessibleName('数字');
  await select('shade', 1);
  for (const s of [0, 1]) await expect(site(s)).toHaveAttribute('aria-disabled', 'true');
  await site(2).click();
  const digits = group('value').getByRole('spinbutton');
  await expect(digits).toHaveValue('');
  await digits.fill('12');
  await expect(site(0)).toHaveAttribute('aria-disabled', 'true');
  await expect(site(1)).toHaveAttribute('aria-disabled', 'false');
  await site(1).focus();
  await page.keyboard.press('Enter');
  await expect(site(1)).toHaveAccessibleName(/ 12$/);
  await select('value', 0);
  await site(2).click();
  const current = await content();
  expect(current.match(/class="kit-blank-value"/g)).toHaveLength(1);
  const { answer } = await save();
  expect(Object.keys(answer.numbers)).toHaveLength(2);
  expect(Object.keys(answer.surfaces)).toHaveLength(1);
  await group('shade').locator('[data-input-erase]').click();
  await site(2).click();
  const erased = (await save()).answer;
  expect(erased.surfaces).toEqual({});
  expect(erased.numbers).toEqual(answer.numbers);
  await page.getByRole('button', { name: '元に戻す', exact: true }).first().click();
  expect(await content()).toBe(current);
});

test('Doppelblock keeps the zero outside a square, even on a two-cell side', async ({ page }) => {
  const { site, tool, save, bar } = await open(page, 'rule-0167', 'en');
  await page.getByRole('button', { name: 'Grid Settings', exact: true }).first().click();
  const size = page.getByRole('combobox', { name: 'Size', exact: true });
  await expect(size.locator('option[value="1"]')).toHaveCount(0);
  await size.selectOption('2');
  await page.getByRole('button', { name: 'Apply', exact: true }).first().click();
  await expect(page.locator('[data-clue-tool=number]')).toHaveCount(0);
  await tool('outside-sum');
  await page.locator('.kit-palette input[type=number]').fill('0');
  await site(0).click();
  await expect(site(0)).toHaveAccessibleName(/ 0$/);
  await site(2).click();
  await expect(page.locator('.kit-palette [role=alert]')).toBeVisible();
  expect((await save()).marks).toEqual([{ field: 'outside', value: 0 }]);
  await bar.getByRole('button', { name: 'Player', exact: true }).click();
  const numbers = page.getByRole('group', { name: 'Numbers', exact: true });
  await expect(numbers.locator('[data-answer-tool]')).toHaveCount(1);
  await numbers.getByRole('button', { name: 'Blank', exact: true }).click();
  await site(0).click();
  await expect(site(0)).toHaveAccessibleName(/ Blank$/);
});

test('Japanese Sums restores outside lists, range, trials and both marks on one cell', async ({ page }) => {
  const { site, save, tool, play, group, select, content, undo, bar } = await paired(page, 'japanese-sums');
  const range = page.locator('[data-input-field=numbers] select');
  await range.selectOption('5');
  await tool('outside-run-sums');
  await page.locator('.kit-palette input[type=text]').fill('2,?,3');
  await site(0).click();
  await tool('digit');
  const given = page.locator('.kit-palette input[type=number]');
  await expect(given).toHaveAttribute('max', '5');
  await given.fill('5');
  await site(1).click();
  await range.selectOption('3');
  await expect(page.locator('.kit-palette [role=alert]')).toBeVisible();
  await expect(range).toHaveValue('5');
  await play();
  await select('shade', 0);
  await site(0).click();
  await select('value', 5);
  await site(0).click();
  const prior = await content();
  expect(prior.match(/class="kit-explicit-dot"/g)).toHaveLength(1);
  const trial = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
  await trial('仮置き開始');
  await select('value', 0);
  await site(0).click();
  expect(await content()).toContain('class="kit-blank-value trial"');
  await trial('取消');
  expect(await content()).toBe(prior);
  const { marks, buffer, settings, answer } = await save();
  expect(marks).toContainEqual({ field: 'outside', value: 'seq:2,?,3' });
  expect(settings.values.numbers).toEqual([1, 2, 3, 4, 5]);
  await group('value').locator('[data-input-erase]').click();
  await site(0).click();
  const erased = (await save()).answer;
  expect(erased.numbers).toEqual({});
  expect(erased.surfaces).toEqual(answer.surfaces);
  await trial('元に戻す');
  await bar.getByRole('button', { name: '作問', exact: true }).click();
  await tool('digit');
  await given.fill('2');
  await site(0).click();
  const locked = (await save()).answer;
  expect(locked.numbers).toEqual({});
  expect(locked.surfaces).toEqual({});
  await undo();
  expect((await save()).answer).toEqual(answer);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'sums.json', mimeType: 'application/json', buffer,
  });
  await expect(group('value')).toBeVisible();
  expect(await content()).toBe(prior);
  expect((await save()).answer).toEqual(answer);
});

test('Pencils round-trips independent path and border crosses with a tip and trial edits', async ({ page }) => {
  const { play, select, site, content, save, group } = await paired(page, 'pencils');
  await play();
  await select('value', 2);
  await site(0).click();
  await select('line', 0);
  await site(0).click();
  await page.getByRole('button', { name: '仮置き開始', exact: true }).click();
  await select('border', 0);
  await site(0).click();
  expect(await content()).toContain('class="kit-no-border trial"');
  await page.getByRole('button', { name: '取消', exact: true }).click();
  expect(await content()).not.toContain('class="kit-no-border');
  expect(await content()).toContain('class="kit-no-line"');
  await select('border', 0);
  await site(0).click();
  const { answer, buffer } = await save();
  expect(Object.values(answer.numbers)).toMatchObject([{ value: '2' }]);
  expect(Object.values(answer.symbols)).toMatchObject([
    { symbolType: 'cross', objectKey: 'line' }, { symbolType: 'cross', objectKey: 'border' },
  ]);
  const image = await content();
  await group('line').locator('[data-input-erase]').click();
  await site(0).click();
  expect(await content()).not.toContain('class="kit-no-line');
  expect(await content()).toContain('class="kit-no-border"');
  await page.getByRole('button', { name: '元に戻す', exact: true }).first().click();
  expect(await content()).toBe(image);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'pencil.json', mimeType: 'application/json', buffer,
  });
  await expect(group('line')).toBeVisible();
  expect(await content()).toBe(image);
  expect((await save()).answer).toEqual(answer);
});

test('Balloon Box keeps a string editable beside a fixed border and restores the separate-string option', async ({ page }) => {
  const { tool, site, select, play, save, content } = await paired(page, 'balloon-box');
  await tool('gray');
  await site(0).click();
  await page.locator('[data-input-field=shape] input').check();
  await play();
  await select('border', 1);
  await expect(site(1)).toHaveAttribute('aria-disabled', 'true');
  await site(0).click();
  await select('line', 1);
  await site(1).click();
  expect(await content()).not.toContain('class="kit-no-border');
  const { settings, answer } = await save();
  expect(settings.values.shape).toBe('separate-string');
  expect(Object.values(answer.lines)).toMatchObject([
    { lineTarget: 'edge', fromType: 'vertex' }, { lineTarget: 'cell', fromType: 'cell' },
  ]);
  expect(Object.keys(answer.symbols)).toHaveLength(0);
});

test('Fire Walk starts on lines and lets a combined fire clue use either turn or an explicit dot', async ({ page }) => {
  const { tool, site, play, select, svg, save, content } = await paired(page, 'fire-walk');
  for (const key of ['fire', 'question']) {
    await tool(key);
    await site(1).click();
  }
  await page.locator('[data-input-field=visitAllCells] input').check();
  await play();
  await expect(svg).toHaveAttribute('data-input-board', 'line');
  await site(0).click();
  for (const n of [1, 2, 0]) {
    await select('value', n);
    await expect(site(0)).toHaveAttribute('aria-disabled', 'true');
    await site(1).click();
    const { marks, settings, answer } = await save();
    expect(settings.values.visitAllCells).toBe(true);
    expect(marks).toEqual([{ field: 'cells', value: 'fire/question' }]);
    expect(Object.values(answer.numbers)).toMatchObject([{ value: String(n) }]);
    expect(Object.keys(answer.lines)).toHaveLength(1);
    expect((await content()).includes('class="kit-explicit-dot"')).toBe(n === 0);
  }
});

test('Topo preserves zero and two-digit heights separately from half-unit boundary averages', async ({ page }) => {
  const { tool, site, play, select, group, save, content } = await paired(page, 'topo');
  const input = page.locator('.kit-palette input[type=number]');
  await tool('edge-area-total');
  await expect(input).toHaveAttribute('min', '0');
  await expect(input).toHaveAttribute('max', '98');
  await input.fill('98');
  await site(0).click();
  await tool('area-total');
  await expect(input).toHaveAttribute('max', '99');
  await input.fill('99');
  await site(0).click();
  await play();
  await group('value').locator('input').fill('98');
  await site(1).click();
  await select('value', 0);
  await site(2).click();
  await select('border', 1);
  await expect(site(0)).toHaveAttribute('aria-disabled', 'true');
  await site(1).click();
  const { marks, answer } = await save();
  expect(marks).toEqual([{ field: 'edgeClues', value: 98 }, { field: 'cells', value: 99 }]);
  expect(Object.values(answer.numbers)).toMatchObject([{ value: '98' }, { value: '0' }]);
  expect(Object.values(answer.lines)).toMatchObject([{ lineTarget: 'edge' }]);
  expect(await content()).toContain('>98.5</text>');
});

for (const [title, genre, layer, kind] of [
  ['Key West', 'key-west', 'line', 'cell'], ['Kazuburo', 'kazuburo', 'border', 'edge'],
]) {
  test(title + ' distinguishes a given zero, a player zero and an erased entry', async ({ page }) => {
    const { tool, site, select, play, content, group, save } = await paired(page, genre);
    await tool('side-count');
    await page.locator('.kit-palette input[type=number]').fill('0');
    await site(0).click();
    await play();
    await select('value', 0);
    await expect(site(0)).toHaveAttribute('aria-disabled', 'true');
    await site(1).click();
    await select(layer, 1);
    await site(0).click();
    const { answer, marks } = await save();
    expect(marks).toEqual([{ field: 'cells', value: 0 }]);
    expect(Object.values(answer.numbers)).toMatchObject([{ value: '0' }]);
    expect(Object.values(answer.lines)).toMatchObject([{ lineTarget: kind }]);
    expect(await content()).toContain('class="user-num">0</text>');
    await group('value').locator('[data-input-erase]').click();
    await site(1).click();
    const after = await save();
    expect(after.marks).toEqual(marks);
    expect(after.answer.lines).toEqual(answer.lines);
    expect(Object.keys(after.answer.numbers)).toHaveLength(0);
  });
}

test('Kin Kon Kan keeps the second alphabet, case and unknown counts separate after reopening', async ({ page }) => {
  const { site, tool, save, content, play } = await paired(page, 'rule-0039');
  await tool('outside-mirror-pair');
  const palette = page.locator('.kit-palette');
  const letter = palette.getByLabel('外周の文字', { exact: true });
  const count = palette.getByLabel('反射回数', { exact: true });
  await expect(letter.locator('option')).toHaveCount(104);
  await expect(letter.locator('option[value="2W"]')).toHaveText('②W');
  await count.fill('289');
  await site(0).click();
  await expect(palette.getByRole('alert')).toBeVisible();
  expect((await save()).marks).toEqual([]);
  const values = [['a', '0'], ['A', ''], ['2W', '288'], ['2w', '12']];
  for (const [index, [code, n]] of values.entries()) {
    await letter.selectOption(code);
    await count.fill(n);
    await site(index).click();
  }
  expect(await content()).toContain('②W');
  expect(await content()).toContain('>288</text>');
  await play();
  await page.locator('[data-answer-tool="0"]').click();
  await site(0).click();
  const file = await save();
  expect(file.marks).toEqual(values.map(([code, n]) => ({ field: 'outside', value: code + ':' + (n || '?') })));
  expect(Object.values(file.answer.numbers)).toMatchObject([{ value: '0' }]);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'mirrors.json', mimeType: 'application/json', buffer: file.buffer,
  });
  await expect(site(0)).toHaveAttribute('aria-label', /鏡なし$/);
  expect((await save()).marks).toEqual(file.marks);
});

test('Wagiri distinguishes a zero at a frame vertex from a mandatory diagonal', async ({ page }) => {
  const { site, tool, save, play } = await paired(page, 'rule-0084');
  await tool('vertex-side-count');
  await page.locator('.kit-palette').getByRole('spinbutton').fill('0');
  await site(0).click();
  await tool('ring');
  await site(0).click();
  await tool('cut');
  await site(1).click();
  await play();
  await expect(page.locator('[data-answer-tool]')).toHaveCount(2);
  await expect(page.locator('[data-answer-tool="0"]')).toHaveCount(0);
  await page.locator('[data-answer-tool="2"]').click();
  await site(0).click();
  await expect(site(0)).toHaveAttribute('aria-label', /／$/);
  await page.locator('[data-input-erase]').click();
  await site(0).click();
  expect(Object.keys((await save()).answer.numbers)).toHaveLength(0);
  await page.getByRole('button', { name: '元に戻す', exact: true }).first().click();
  const { marks, answer } = await save();
  expect(marks).toEqual([{ field: 'vertexClues', value: 0 }, { field: 'cells', value: 'ring' }, { field: 'cells', value: 'cut' }]);
  expect(Object.values(answer.numbers)).toMatchObject([{ value: '2' }]);
});

test('Crossstitch locks clue cells and preserves both a crossing and a blank mark', async ({ page }) => {
  const { tool, site, play, save } = await paired(page, 'rule-0383');
  await tool('side-count');
  await page.locator('.kit-palette').getByRole('spinbutton').fill('0');
  await site(0).click();
  await tool('wall');
  await site(1).click();
  await tool('right:?');
  await site(2).click();
  await play();
  for (const i of [0, 1, 2]) await expect(site(i)).toHaveAttribute('aria-disabled', 'true');
  await page.locator('[data-answer-tool="3"]').click();
  await site(3).click();
  await page.locator('[data-answer-tool="0"]').click();
  await site(4).click();
  await expect(site(3)).toHaveAttribute('aria-label', /交差$/);
  const { answer, marks } = await save();
  expect(marks).toEqual([0, 'wall', 'right:?'].map(value => ({ field: 'cells', value })));
  expect(Object.values(answer.numbers)).toMatchObject([{ value: '3' }, { value: '0' }]);
});

test('Nanameguri keeps both slanted boundaries when the path crosses a room boundary', async ({ page }) => {
  const { tool, site, save, play } = await paired(page, 'rule-0507');
  await tool('region');
  await site(0).click();
  await tool('backslash');
  await site(0).click();
  await tool('slash');
  await site(1).click();
  await play();
  await page.locator('[data-answer-tool="1"]').click();
  await site(0).click();
  const { marks, answer, buffer } = await save();
  expect(marks).toEqual(['backslash', 'slash'].map(value => ({ field: 'cells', value })));
  expect(Object.keys(JSON.parse(buffer.toString()).board.state.problem.lines)).toHaveLength(1);
  expect(Object.values(answer.lines)).toMatchObject([{ lineTarget: 'cell' }]);
});

test('Slash Pack only allows single diagonals on cells without a number or question mark', async ({ page }) => {
  const { tool, site, save, play } = await paired(page, 'rule-0517');
  await tool('number');
  await page.locator('.kit-palette').getByRole('spinbutton').fill('2');
  await site(0).click();
  await tool('question');
  await site(1).click();
  await play();
  for (const i of [0, 1]) await expect(site(i)).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('[data-answer-tool="3"]')).toHaveCount(0);
  await page.locator('[data-answer-tool="1"]').click();
  await site(2).click();
  const { answer, marks } = await save();
  expect(marks).toEqual([{ field: 'cells', value: 2 }, { field: 'cells', value: 'question' }]);
  expect(Object.values(answer.numbers)).toMatchObject([{ value: '1' }]);
});

test('Nikuzuke disallows outside diagonals and locks printed links in the border layer', async ({ page }) => {
  const { tool, site, save, play, svg, content } = await paired(page, 'nikuzuke');
  await tool('vertex-cross');
  await expect(site(0)).toHaveAttribute('aria-disabled', 'true');
  await svg.locator('[data-input-slot][aria-disabled=false]').first().click();
  await tool('edge-link');
  await site(0).click();
  await play();
  expect(await content()).not.toContain('class="edge-cross"');
  await expect(site(0)).toHaveAttribute('aria-disabled', 'true');
  await page.locator('[data-answer-tool="1"]').click();
  await site(1).click();
  const { marks, answer } = await save();
  expect(marks).toEqual([{ field: 'vertexClues', value: 'cross' }, { field: 'edgeClues', value: 'link' }]);
  expect(Object.values(answer.lines)).toMatchObject([{ lineTarget: 'edge' }]);
});

test('Mejilink locks missing dividers and keeps the outside opening separate from an empty loop', async ({ page }) => {
  const { site, tool, save, svg, play } = await paired(page, 'rule-0145');
  await page.locator('[data-input-field=shape] input').check();
  await tool('outside-open');
  await site(0).click();
  await play();
  await expect(svg).toHaveAttribute('data-input-board', 'vertexLine');
  await expect(site(0)).toHaveAttribute('aria-disabled', 'true');
  await page.locator('[data-answer-tool="1"]').click();
  await site(1).click();
  const file = await save();
  expect(file.settings.values.shape).toBe('allow-empty-loop');
  expect(file.marks).toEqual([{ field: 'outside', value: 'open' }]);
  expect(Object.values(file.answer.lines)).toMatchObject([{ fromType: 'vertex', toType: 'vertex' }]);
  expect(Object.keys(file.answer.symbols)).toHaveLength(0);
});

test('Heyapin stores a corner pin and an explicit empty point in the vertex layer', async ({ page }) => {
  const { site, tool, save, play, svg } = await paired(page, 'rule-0280');
  await page.locator('[data-input-field=sharedPinsOnly] input').check();
  await tool('region');
  await site(0).click();
  await tool('area-total');
  await page.locator('.kit-palette').getByRole('spinbutton').fill('1');
  await site(0).click();
  await play();
  await expect(svg).toHaveAttribute('data-input-board', 'vertexMark');
  await expect(page.getByText('格子点を選んで印を置くか消します。', { exact: true })).toBeVisible();
  await page.locator('[data-answer-tool="1"]').click();
  await site(1).focus();
  await page.keyboard.press('Enter');
  await page.locator('[data-answer-tool="0"]').click();
  await site(0).click();
  const file = await save();
  expect(file.settings.values.sharedPinsOnly).toBe(true);
  expect(file.marks).toEqual([{ field: 'cells', value: 1 }]);
  expect(Object.values(file.answer.symbols)).toMatchObject([
    { pointType: 'vertex', symbolType: 'rule-vertex' }, { pointType: 'vertex', symbolType: 'cross' },
  ]);
});

test('Decoration Tree preserves all three branch colors and the black junction across reload', async ({ page }) => {
  const { site, tool, save, play, content } = await paired(page, 'rule-0495');
  await tool('vertex-black');
  await site(1).click();
  await play();
  for (const n of [1, 2, 3]) {
    await page.locator('[data-answer-tool="' + n + '"]').click();
    await site(n - 1).click();
  }
  const image = await content();
  const file = await save();
  expect(file.marks).toEqual([{ field: 'vertexClues', value: 'black' }]);
  expect(Object.values(file.answer.lines)).toMatchObject(['yellow', 'magenta', 'cyan'].map(ruleColor =>
    ({ ruleColor, fromType: 'vertex', toType: 'vertex' })));
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'tree.json', mimeType: 'application/json', buffer: file.buffer,
  });
  await expect(site(0)).toBeVisible();
  expect(await content()).toEqual(image);
  expect((await save()).answer).toEqual(file.answer);
});

test('Crosswall can combine area and depth without replacing either value', async ({ page }) => {
  const { site, tool, save, play } = await paired(page, 'rule-0520');
  const number = page.locator('.kit-palette').getByRole('spinbutton');
  await tool('number');
  await number.fill('3');
  await site(0).click();
  await tool('depth-count');
  await number.fill('1');
  await site(0).click();
  await play();
  await page.locator('[data-answer-tool="1"]').click();
  await site(0).click();
  await site(0).click();
  const file = await save();
  expect(file.marks).toEqual([{ field: 'cells', value: '3@1' }]);
  expect(Object.keys(file.answer.lines)).toHaveLength(0);
});

test('Line of Sight distinguishes directionless questions from directed counts', async ({ page }) => {
  const { site, tool, save } = await paired(page, 'rule-0676');
  const palette = page.locator('.kit-palette');
  const direction = palette.getByRole('combobox');
  await palette.locator('[data-input-field=shape] input').check();
  await tool('sight-question');
  await direction.selectOption('none');
  await site(0).click();
  await direction.selectOption('left');
  await site(1).click();
  await tool('diagonal-count');
  await direction.selectOption('down');
  await palette.getByRole('spinbutton').fill('0');
  await site(2).click();
  const file = await save();
  expect(file.settings.values.shape).toBe('all-vertices');
  expect(file.marks).toEqual(['none:?', 'left:?', 'down:0'].map(value => ({ field: 'cells', value })));
});

test('Diamond Chain skips fixed centers on the frame and around a wall', async ({ page }) => {
  const { site, tool, save, play, svg } = await paired(page, 'diamond-chain');
  await tool('wall');
  await site(0).click();
  await play();
  await expect(site(0)).toHaveAttribute('aria-disabled', 'true');
  await page.locator('[data-answer-tool="1"]').click();
  const firstFree = svg.locator('[data-input-slot][aria-disabled="false"]').first();
  await firstFree.click();
  const file = await save();
  expect(file.marks).toEqual([{ field: 'cells', value: 'wall' }]);
  expect(Object.values(file.answer.symbols)).toMatchObject([{ pointType: 'vertex', symbolType: 'rule-vertex' }]);
});

test('Myopia combines both kinds of arrows in all directions and undoes one step', async ({ page }) => {
  const { site, tool, save, undo, redo } = await paired(page, 'myopia');
  for (const kind of ['near', 'far']) for (const dir of ['u', 'r', 'd', 'l']) {
    await tool(kind + '-' + dir);
    await site(0).click();
  }
  await undo();
  expect((await save()).marks).toEqual([{ field: 'cells', value: 'near-urdl/far-urd' }]);
  await redo();
  expect((await save()).marks).toEqual([{ field: 'cells', value: 'near-urdl/far-urdl' }]);
});

test('Redemption keeps zero and unknown endpoints separate from a crossed out edge', async ({ page }) => {
  const { site, tool, save, play } = await paired(page, 'redemption');
  await tool('vertex-number-zero');
  await page.locator('.kit-palette').getByRole('spinbutton').fill('0');
  await site(0).click();
  await tool('vertex-question');
  await site(1).click();
  await play();
  await page.locator('[data-answer-tool="0"]').click();
  await site(0).click();
  const file = await save();
  expect(file.marks).toEqual([0, 'question'].map(value => ({ field: 'vertexClues', value })));
  expect(Object.values(file.answer.symbols)).toMatchObject([{ pointType: 'edge', symbolType: 'cross' }]);
});

test('Sheep Wolf Slitherlink preserves animals, side counts and the all-vertices switch', async ({ page }) => {
  const { site, tool, save, play } = await paired(page, 'sheep-wolf-slitherlink');
  await page.locator('[data-input-field=shape] input').check();
  await tool('sheep');
  await site(0).click();
  await tool('wolf');
  await site(1).click();
  await tool('side-count');
  await page.locator('.kit-palette').getByRole('spinbutton').fill('2');
  await site(2).click();
  await play();
  await page.locator('[data-answer-tool="1"]').click();
  await site(0).click();
  const file = await save();
  expect(file.marks).toEqual(['sheep', 'wolf', 2].map(value => ({ field: 'cells', value })));
  expect(file.settings.values.shape).toBe('all-vertices');
  expect(Object.values(file.answer.lines)).toMatchObject([{ fromType: 'vertex', toType: 'vertex' }]);
});

test('Venn uses the eight clue colors with an uncolored line layer', async ({ page }) => {
  const { site, tool, save, play } = await paired(page, 'venn');
  const colors = ['white', 'cyan', 'magenta', 'blue', 'yellow', 'green', 'red', 'black'];
  for (const [i, name] of colors.entries()) {
    await tool(name);
    await site(i).click();
  }
  await play();
  await expect(page.locator('[data-answer-tool]')).toHaveCount(2);
  await page.locator('[data-answer-tool="1"]').click();
  await site(0).click();
  const { marks, answer } = await save();
  expect(marks).toEqual(colors.map(value => ({ field: 'cells', value })));
  expect(Object.values(answer.lines)).toHaveLength(1);
  expect(Object.values(answer.lines)[0]).not.toHaveProperty('ruleColor');
});

const cellMoves = [
  ['Ice Dance Pair', 'rule-0396', 2, 2],
  ['Dance and Dance', 'rule-0500', 2, 2],
  ['2-3 Mazes', 'rule-0509', 3, 3],
  ['Knight Loop', 'knight-loop', 2, 3],
  ['Knight Tour', 'knight-tour', 2, 3],
  ['Knights Tour Closed', 'knights-tour-closed', 2, 3],
  ['Achtelwenden', 'achtelwenden', 2, 2],
  ['Jump Rope', 'jump-rope', 1, 3],
  ['Legalese', 'legalese', 2, 2],
  ['Line Segment', 'line-segment', 2, 2],
  ['Mountain Climber', 'mountain-climber', 2, 2],
  ['One Good Turn', 'one-good-turn-deserves-another', 2, 2],
  ['Palindrome Path', 'palindrome-path', 2, 2],
  ['Perplexing Path', 'perplexing-path', 2, 2],
  ['Slow Turn', 'slow-turn', 2, 2],
  ['Starry Knights', 'starry-knights', 2, 3],
  ['Thats Not Right', 'thats-not-right', 2, 2],
] as const;

for (const [name, key, row, col] of cellMoves) {
  test(name + ' keeps cell moves, exclusions and history on the right pair', async ({ page, isMobile }) => {
    const { play, svg, site, save, content } = await paired(page, key);
    const undo = () => page.getByRole('button', { name: '元に戻す', exact: true }).first().click();
    const redo = () => page.getByRole('button', { name: 'やり直す', exact: true }).first().click();
    await play();
    await expect(svg).toHaveAttribute('data-move-input', 'true');
    const cell = (r: number, c: number) => svg.getByRole('button', { name: 'マス ' + r + '行' + c + '列', exact: true });
    const pick = (target: Locator) => isMobile ? target.tap() : target.click();
    const tool = (n: number) => page.locator('[data-answer-tool="' + n + '"]').click();
    const start = site(0), end = cell(row, col);
    await tool(1);
    const empty = await content();
    await start.focus();
    await page.keyboard.press('Enter');
    await expect(end).toHaveAttribute('data-move-end', 'true');
    await expect(end).toHaveAttribute('aria-description', '終点候補');
    await page.keyboard.press('Escape');
    await expect(svg.locator('[data-move-end]')).toHaveCount(0);
    await pick(start);
    await tool(0);
    await tool(1);
    await expect(svg.locator('[data-move-end]')).toHaveCount(0);
    await pick(start);
    await pick(end);
    const drawn = await content();
    expect(drawn).not.toEqual(empty);
    await undo();
    expect(await content()).toEqual(empty);
    await redo();
    expect(await content()).toEqual(drawn);
    const lines = async () => Object.values((await save()).answer.lines) as Array<{
      from: string; to: string; lineTarget: string; ruleExcluded?: boolean; ruleColor?: string; arrowDirection?: string;
    }>;
    const [first] = await lines();
    expect(first).toMatchObject({ lineTarget: 'cell', fromType: 'cell', toType: 'cell' });
    expect(first.from).not.toEqual(first.to);
    expect(first).not.toHaveProperty('edgeId');
    // A drag in the opposite direction flips the arrow or removes the same stroke.
    await page.mouse.move(...await center(end));
    await page.mouse.down();
    await page.mouse.move(...await center(start), { steps: 5 });
    await page.mouse.up();
    if (key === 'perplexing-path') {
      expect(first.arrowDirection).toBe('forward');
      expect(await lines()).toMatchObject([{ from: first.from, to: first.to, arrowDirection: 'backward' }]);
    } else {
      expect(await content()).toEqual(empty);
    }
    await undo();
    await tool(0);
    await start.focus();
    await page.keyboard.press('Enter');
    await end.focus();
    await page.keyboard.press('Space');
    expect(await lines()).toMatchObject([{ from: first.from, to: first.to, ruleExcluded: true }]);
    if (row === 2 && col === 2) {
      await tool(key === 'mountain-climber' ? 2 : 1);
      await pick(cell(1, 2));
      await pick(cell(2, 1));
      const both = await lines();
      expect(both).toHaveLength(2);
      expect(new Set(both.flatMap(l => [l.from, l.to])).size).toBe(4);
      if (key === 'mountain-climber') {
        expect(first.ruleColor).toBe('red');
        expect(both.some(l => l.ruleColor === 'green')).toBe(true);
        expect(await content()).toContain('trail loop-green');
        expect(await content()).toContain('.loop-green { stroke:#187447; stroke-dasharray:9 7 }');
      }
    } else {
      await pick(start);
      await expect(site(1)).not.toHaveAttribute('data-move-end', 'true');
      await pick(site(1));
      await expect(page.locator('.kit-palette [role=alert]')).toBeVisible();
      expect(await lines()).toHaveLength(1);
    }
  });
}

test('Tachiawase Block crosses the gap by keyboard and preserves both sides of a shared edge', async ({ page, isMobile }) => {
  const { site, svg, tool, save, play, content } = await paired(page, 'tachiawase-block');
  const pick = (slot: number) => isMobile ? site(slot).tap() : site(slot).click();
  const undo = () => page.getByRole('button', { name: '元に戻す', exact: true }).first().click();
  const choose = (n: number) => page.locator('[data-answer-tool="' + n + '"]').click();
  await expect(svg.locator('[data-input-slot]')).toHaveCount(128);
  await tool('area-total');
  await page.locator('.kit-palette input').fill('2');
  await pick(0);
  const left = await save();
  expect(left.marks).toEqual([{ field: 'cells', value: 2 }]);
  expect(left.settings.arrays).toEqual([]);
  await tool('question');
  await site(7).focus();
  await page.keyboard.press('ArrowRight');
  await expect(site(64)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(site(64)).toHaveAccessibleName('右の盤 1行1列 ？');
  await expect(site(0)).toHaveAccessibleName('左の盤 1行1列 2');
  await expect(site(64)).toHaveAttribute('tabindex', '0');
  await page.keyboard.press('ArrowLeft');
  await expect(site(7)).toBeFocused();
  await page.mouse.move(...await center(site(15)));
  await page.mouse.down();
  await page.mouse.move(...await center(site(72)));
  await page.mouse.up();
  await expect(site(15)).toHaveAccessibleName('左の盤 2行8列 ？');
  await expect(site(72)).toHaveAccessibleName('右の盤 2行1列 ？');
  await undo();
  const both = await save();
  expect(both.marks).toEqual([...left.marks, { field: 'secondCells', value: 'question' }]);
  expect(both.settings.arrays).toEqual(['secondCells']);
  await play();
  await expect(svg).toHaveAttribute('data-input-board', 'border');
  await expect(svg.locator('[data-input-slot]')).toHaveCount(224);
  await choose(1);
  await pick(0);
  const one = await save();
  expect(Object.values(one.answer.lines)).toMatchObject([{ rulePanel: 'left' }]);
  expect(Object.keys(one.answer.symbols)).toHaveLength(0);
  await choose(0);
  await pick(112);
  await expect(site(0)).toHaveAccessibleName(/左の盤 .* 境界線$/);
  await expect(site(112)).toHaveAccessibleName(/右の盤 .* ×$/);
  const image = await content(), snapshot = await save();
  const [line] = Object.values(snapshot.answer.lines) as { edgeId: string }[];
  expect(snapshot.answer.lines).toEqual(one.answer.lines);
  expect(Object.values(snapshot.answer.symbols)).toMatchObject([{ cellId: line.edgeId, rulePanel: 'right', symbolType: 'cross' }]);
  await pick(112);
  expect((await save()).answer).toEqual(one.answer);
  await undo();
  expect(await content()).toEqual(image);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'paired.json', mimeType: 'application/json', buffer: snapshot.buffer,
  });
  await expect(svg).toBeVisible();
  const restored = await save();
  expect(restored.marks).toEqual(both.marks);
  expect(restored.answer).toEqual(snapshot.answer);
  expect(await content()).toEqual(image);
});

test('Bunnyhop places independent arcs on both sides of a shared edge and locks black cells', async ({ page, isMobile }) => {
  const { site, svg, tool, save, play, content } = await paired(page, 'bunnyhop');
  const pick = (element: Locator) => isMobile ? element.tap() : element.click();
  const choose = (arc: number) => page.locator('[data-answer-tool="' + arc + '"]').click();
  const history = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
  await tool('wall');
  await pick(site(8));
  await play();
  await expect(svg).toHaveAttribute('data-input-board', 'cellArc');
  await expect(site(8)).toHaveAccessibleName(/2行1列 黒マス 固定/);
  await expect(page.locator('[data-answer-tool]')).toHaveText(['上辺の弧', '右辺の弧', '下辺の弧', '左辺の弧']);
  const blank = await content();
  await choose(2);
  await pick(site(0));
  const right = await content();
  expect(right).not.toEqual(blank);
  await choose(4);
  await site(0).focus();
  await page.keyboard.press('ArrowRight');
  await expect(site(1)).toBeFocused();
  await page.keyboard.press('Space');
  const inward = await content();
  expect(inward).not.toEqual(right);
  const pair = await save();
  expect(Object.values(pair.answer.numbers)).toMatchObject([{ value: '2' }, { value: '4' }]);
  await choose(3);
  await pick(site(0));
  const replaced = await save();
  const arcs = Object.values(replaced.answer.numbers) as { value: string }[];
  expect(arcs.map(n => n.value).sort()).toEqual(['3', '4']);
  await expect(site(0)).toHaveAccessibleName(/1行1列 下辺の弧/);
  await pick(site(0));
  expect(Object.values((await save()).answer.numbers)).toMatchObject([{ value: '4' }]);
  await history('元に戻す');
  expect((await save()).answer).toEqual(replaced.answer);
  await history('元に戻す');
  expect(await content()).toEqual(inward);
  await choose(1);
  await pick(site(63));
  await expect(site(63)).toHaveAccessibleName(/8行8列 上辺の弧/);
  const snapshot = await save();
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'arcs.json', mimeType: 'application/json', buffer: snapshot.buffer,
  });
  await expect(svg).toBeVisible();
  const restored = await save();
  expect(restored.answer).toEqual(snapshot.answer);
  expect(restored.marks).toEqual([{ field: 'cells', value: 'wall' }]);
  await expect(site(8)).toHaveAttribute('aria-disabled', 'true');
});

test('Ququ keeps all four triangles addressable with a drag, keyboard or tap', async ({ page, isMobile }) => {
  const { tool, site, svg, play, save, content } = await paired(page, 'rule-0400');
  const pick = (target: Locator) => isMobile ? target.tap() : target.click();
  const history = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
  const problem = (file: { buffer: Buffer }) => JSON.parse(file.buffer.toString()).board.state.problem;
  await tool('number');
  await expect(svg).toHaveAttribute('data-input-board', 'triangleClues');
  await expect(svg.locator('[data-input-slot]')).toHaveCount(256);
  const area = page.locator('[data-tools=problem] input[type=number]').first();
  await expect(area).toHaveAttribute('max', '256');
  await area.fill('2');
  await pick(site(0));
  await tool('question');
  await pick(site(2));
  const puzzle = await save();
  const hints = Object.values(problem(puzzle).symbols) as { cellId: string }[];
  expect(hints).toMatchObject([
    { ruleTriangle: 'top', ruleClue: { field: 'triangleClues', value: 2 } },
    { ruleTriangle: 'bottom', ruleClue: { field: 'triangleClues', value: 'question' } },
  ]);
  expect(hints[0].cellId).toBe(hints[1].cellId);
  await play();
  await expect(svg).toHaveAttribute('data-input-board', 'triangleShade');
  await expect(site(0)).toHaveAccessibleName(/1行1列の上の三角形 2 固定/);
  await expect(site(2)).toHaveAttribute('aria-disabled', 'true');
  const original = await content();
  await site(0).focus();
  await page.keyboard.press('ArrowRight');
  await expect(site(1)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(site(7)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(site(1)).toBeFocused();
  await page.keyboard.press('Enter');
  const black = await content();
  expect(black).not.toEqual(original);
  await page.locator('[data-answer-tool="0"]').click();
  await pick(site(3));
  const both = await save();
  expect(Object.values(both.answer.symbols)).toMatchObject([
    { cellId: hints[0].cellId, ruleTriangle: 'right', symbolType: 'rule-shade' },
    { cellId: hints[0].cellId, ruleTriangle: 'left', symbolType: 'dot' },
  ]);
  await history('元に戻す');
  expect(await content()).toEqual(black);
  await history('やり直す');
  await page.locator('[data-answer-tool="1"]').click();
  await page.mouse.move(...await center(site(4)));
  await page.mouse.down();
  await page.mouse.move(...await center(site(5)), { steps: 4 });
  await page.mouse.up();
  const drawn = await save();
  expect(Object.keys(drawn.answer.symbols)).toHaveLength(4);
  await history('元に戻す');
  expect((await save()).answer).toEqual(both.answer);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'triangles.json', mimeType: 'application/json', buffer: drawn.buffer,
  });
  await expect(svg).toBeVisible();
  const restored = await save();
  expect(restored.answer).toEqual(drawn.answer);
  expect(problem(restored)).toEqual(problem(puzzle));
});

test('Turtle Shell Loop keeps crossed, fixed and drawn diagonals separate on a shared corner', async ({ page, isMobile }) => {
  const { site, svg, tool, save, play } = await paired(page, 'turtle-shell-loop');
  const pick = (target: Locator) => isMobile ? target.tap() : target.click();
  const history = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
  await tool('diag-03');
  await pick(site(3));
  await tool('diag-35');
  await pick(site(3));
  expect((await save()).marks).toEqual([{ field: 'cells', value: 'chords:258' }]);
  await play();
  await expect(svg).toHaveAttribute('data-input-board', 'vertexLine');
  await expect(svg.locator('[data-input-slot]')).toHaveCount(130);
  await pick(site(0));
  await expect(svg.locator('[data-move-end]')).toHaveCount(2);
  await expect(site(18)).not.toHaveAttribute('data-move-end', 'true');
  await pick(site(18));
  expect(Object.keys((await save()).answer.symbols)).toHaveLength(0);
  await pick(site(0));
  await pick(site(12));
  await site(0).focus();
  await page.keyboard.press('Enter');
  await site(11).focus();
  await page.keyboard.press('Space');
  const drawn = await save();
  expect(Object.values(drawn.answer.symbols)).toMatchObject([
    { symbolType: 'rule-chord', ruleChord: 'diag-02' },
    { symbolType: 'rule-chord', ruleChord: 'diag-04' },
  ]);
  await page.locator('[data-answer-tool="0"]').click();
  await pick(site(6));
  await pick(site(11));
  const snapshot = await save();
  const marks = Object.values(snapshot.answer.symbols) as { cellId: string }[];
  expect(marks).toHaveLength(3);
  expect(new Set(marks.map(m => m.cellId)).size).toBe(1);
  expect(marks[2]).toMatchObject({ pointType: 'cell', ruleChord: 'diag-14', symbolType: 'cross' });
  await history('元に戻す');
  expect((await save()).answer).toEqual(drawn.answer);
  await history('やり直す');
  expect((await save()).answer).toEqual(snapshot.answer);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'diagonals.json', mimeType: 'application/json', buffer: snapshot.buffer,
  });
  await expect(svg).toBeVisible();
  const restored = await save();
  expect(restored.answer).toEqual(snapshot.answer);
  expect(restored.marks).toEqual(snapshot.marks);
});

for (const [key, name] of [['rule-0399', 'Honey Dozen'], ['slicy', 'Slicy']]) {
  test(name + ' saves a sloping hexagon wall by both cells and restores independent clues', async ({ page, isMobile }) => {
    const { svg, site, tool, save, play, content } = await paired(page, key);
    const history = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
    const undo = () => history('元に戻す');
    const redo = () => history('やり直す');
    const pick = (target: Locator) => isMobile ? target.tap() : target.click();
    const problem = (file: { buffer: Buffer }) => JSON.parse(file.buffer.toString()).board.state.problem;
    const honey = key === 'rule-0399';
    await tool('region');
    await expect(svg).toHaveAttribute('data-input-board', 'borders');
    await expect(site(1)).toHaveAccessibleName(/辺 1行4列と2行3列/);
    const blank = await content();
    await pick(site(1));
    const initial = await save();
    expect(Object.values(problem(initial).lines)).toMatchObject([{
      lineTarget: 'cell', fromType: 'cell', toType: 'cell', ruleSide: 'region',
    }]);
    const wall = await content();
    expect(wall).not.toEqual(blank);
    await site(1).focus();
    await page.keyboard.press('Space');
    expect(await content()).toEqual(blank);
    await undo();
    expect(await content()).toEqual(wall);
    if (honey) {
      await tool('edge-dozen');
      await pick(site(1));
      const withSum = await save();
      const lines = Object.values(problem(withSum).lines) as { ruleSide: string; from: string; to: string }[];
      expect(lines.map(l => l.ruleSide).sort()).toEqual(['dozen', 'region']);
      expect([lines[0].from, lines[0].to]).toEqual([lines[1].from, lines[1].to]);
      expect(await content()).not.toEqual(wall);
      await tool('region');
      await pick(site(1));
      expect(Object.values(problem(await save()).lines)).toMatchObject([{ ruleSide: 'dozen' }]);
      await undo();
      expect(problem(await save()).lines).toEqual(problem(withSum).lines);
    }
    await tool('unused');
    await pick(site(5));
    await play();
    await expect(site(5)).toHaveAttribute('aria-disabled', 'true');
    if (honey) await expect(page.locator('[data-answer-tool="0"]')).toHaveCount(0);
    await page.locator('[data-answer-tool="' + (honey ? 9 : 1) + '"]').click();
    await pick(site(3));
    const snapshot = await save();
    const field = honey ? 'numbers' : 'surfaces';
    expect(Object.keys(snapshot.answer[field])).toHaveLength(1);
    await undo();
    expect(Object.keys((await save()).answer[field])).toHaveLength(0);
    await redo();
    expect((await save()).answer).toEqual(snapshot.answer);
    await page.reload();
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    await page.locator('.rule-db-bar input[type=file]').setInputFiles({
      name: 'rooms.json', mimeType: 'application/json', buffer: snapshot.buffer,
    });
    await expect(svg).toBeVisible();
    const restored = await save();
    expect(problem(restored)).toEqual(problem(snapshot));
    expect(restored.answer).toEqual(snapshot.answer);
  });
}

test('Tawamurenga reflows the outer bricks and undoes one change together with its clue', async ({ page }) => {
  const { svg, site, save, tool, bar, play } = await paired(page, 'rule-0085');
  const offsets = page.locator('[data-input-field="brickLayout"] select');
  const history = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
  await expect(offsets).toHaveValue('');
  await expect(svg.locator('[data-input-slot]')).toHaveCount(60);
  await expect(site(7)).toHaveCount(0);
  await expect(site(15)).toBeVisible();
  await offsets.selectOption('0');
  await expect(site(7)).toBeVisible();
  await expect(site(15)).toHaveCount(0);
  await offsets.selectOption('1');
  await expect(svg.locator('[data-input-slot]')).toHaveCount(64);
  const right = await center(site(8));
  await offsets.selectOption('2');
  expect((await center(site(8)))[0]).toBeLessThan(right[0]);
  await tool('question');
  await site(7).click();
  const initial = await save();
  expect(initial.settings.values.brickLayout).toBe(2);
  expect(initial.marks).toMatchObject([{ value: 'question' }]);
  await offsets.selectOption('3');
  await expect(site(7)).toHaveCount(0);
  expect((await save()).marks).toEqual([]);
  await history('元に戻す');
  await expect(offsets).toHaveValue('2');
  expect((await save()).marks).toEqual(initial.marks);
  await history('やり直す');
  await play();
  await expect(bar).toBeVisible();
  await expect(site(7)).toHaveCount(0);
  await site(8).focus();
  await page.keyboard.press('ArrowRight');
  await expect(site(9)).toBeFocused();
  await page.keyboard.press('Space');
  expect(Object.keys((await save()).answer.surfaces)).toHaveLength(1);
});

test('Pointing at the Crowd keeps the six rays independent on the same hexagon', async ({ page, isMobile }) => {
  const { svg, site, tool, play, save } = await paired(page, 'rule-0178');
  const pick = (target: Locator) => isMobile ? target.tap() : target.click();
  await expect(site(0)).toHaveCount(0);
  await expect(site(3)).toHaveAttribute('tabindex', '0');
  await expect(svg.locator('[data-input-slot]')).toHaveCount(52);
  await tool('ray-e');
  // The upper left corner of the bounding box lies outside the hexagon.
  const [x, y] = await center(site(3));
  const scale = (await site(3).boundingBox())!.width / 32;
  await page.mouse.click(x - 20 * scale, y - 20 * scale);
  expect((await save()).marks).toEqual([]);
  await page.mouse.click(x, y - 23 * scale);
  await expect(site(3)).toHaveAccessibleName(/右向き/);
  for (const ray of ['se', 'sw', 'w', 'nw', 'ne']) {
    await tool('ray-' + ray);
    await pick(site(3));
  }
  expect((await save()).marks).toMatchObject([{ value: 'ray-e-se-sw-w-nw-ne' }]);
  await tool('ray-w');
  await pick(site(3));
  expect((await save()).marks).toMatchObject([{ value: 'ray-e-se-sw-nw-ne' }]);
  await play();
  await expect(site(3)).toHaveAttribute('aria-disabled', 'true');
  await page.mouse.click(...await center(site(3)));
  await pick(site(4));
  expect(Object.keys((await save()).answer.surfaces)).toHaveLength(1);
});

const hexPaths = [
  ['Honey Circuit', 'rule-0480'], ['Arrow Loop', 'rule-0516'], ['Hex Loop', 'hex-loop'], ['Hex Turn', 'hex-turn'],
  ['Bouba and Kiki', 'bouba-kiki-loop'], ['Ornamented Tree', 'ornamented-tree'],
  ['RGB Loop', 'rgb-loop'], ['Tring-tring', 'tring-tring'],
] as const;

for (const [name, key] of hexPaths) {
  test(name + ' connects only adjacent hexagons and remembers the selected ink', async ({ page, isMobile }) => {
    const { svg, site, play, tool, bar, save, select, content } = await paired(page, key);
    const pick = (target: Locator) => isMobile ? target.tap() : target.click();
    const rgb = key === 'rgb-loop', bouba = key === 'bouba-kiki-loop';
    const choose = (n: number) => rgb ? select('line', n) : page.locator('[data-answer-tool="' + n + '"]').click();
    const lines = async () => Object.values((await save()).answer.lines);
    await play();
    if (rgb) {
      await select('shade', 1);
      await pick(site(5));
    }
    await choose(1);
    await expect(svg).toHaveAttribute('data-move-input', 'true');
    await expect(site(2)).toHaveCount(0);
    await expect(site(3)).toHaveAttribute('tabindex', '0');
    const clean = await content();
    await pick(site(3));
    const neighbors = svg.locator('[data-move-end]');
    expect(await neighbors.evaluateAll(nodes => nodes.map(t => t.getAttribute('data-input-slot')))).toEqual(['4', '10', '11']);
    await pick(site(12));
    await expect(neighbors).toHaveCount(0);
    expect(await content()).toEqual(clean);
    await site(3).focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowDown');
    await expect(site(11)).toBeFocused();
    await page.keyboard.press('Enter');
    expect(await lines()).toMatchObject([{ fromType: 'cell', toType: 'cell', lineTarget: 'cell' }]);
    const drawn = await content();
    expect(drawn).not.toEqual(clean);
    await page.mouse.move(...await center(site(11)));
    await page.mouse.down();
    await page.mouse.move(...await center(site(3)), { steps: 4 });
    await page.mouse.up();
    expect(await content()).toEqual(clean);
    await page.getByRole('button', { name: '元に戻す', exact: true }).first().click();
    expect(await content()).toEqual(drawn);
    if (rgb || bouba) {
      expect(await lines()).toMatchObject([{ ruleColor: rgb ? 'red' : 'green' }]);
      await choose(2);
      await pick(site(3));
      await pick(site(11));
      expect(await lines()).toMatchObject([{ ruleColor: rgb ? 'green' : 'red' }]);
      if (rgb) {
        await choose(3);
        await pick(site(3));
        await pick(site(11));
        expect(await lines()).toMatchObject([{ ruleColor: 'blue' }]);
        expect(Object.keys((await save()).answer.surfaces)).toHaveLength(1);
      }
    }
    await choose(0);
    await pick(site(3));
    await pick(site(11));
    expect(await lines()).toMatchObject([{ ruleExcluded: true }]);
    if (key === 'rule-0480' || key === 'rule-0516' || key === 'hex-loop') {
      await bar.getByRole('button', { name: '作問', exact: true }).click();
      await tool(key === 'rule-0480' ? 'white' : key === 'rule-0516' ? 'cross' : 'hex-count');
      await pick(site(3));
      await play();
      await expect(site(3)).toHaveAttribute('aria-disabled', 'true');
      expect(await lines()).toEqual([]);
    }
    const snapshot = await save();
    await page.reload();
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    await page.locator('.rule-db-bar input[type=file]').setInputFiles({
      name: 'hex.json', mimeType: 'application/json', buffer: snapshot.buffer,
    });
    await expect(svg).toBeVisible();
    const reopened = await save();
    expect(reopened.answer).toEqual(snapshot.answer);
    expect(reopened.marks).toEqual(snapshot.marks);
    if (rgb) expect(Object.keys(reopened.answer.surfaces)).toHaveLength(1);
  });
}

const pointConnections = [
  ['Dot Square', 'dot-square'], ['Dot Triangle', 'dot-triangle'], ['Non-Crossing', 'non-crossing'],
  ['Tricky Tour', 'tricky-tour'], ['Try Angles', 'try-angles'], ['Zig-Zag', 'zig-zag'],
  ['Zukei', 'zukei'], ['House', 'house'], ['Tectonic Squares', 'tectonic-squares'], ['Dream Sequence', 'dream-sequence'],
] as const;

for (const [name, key] of pointConnections) {
  test(name + ' handles point connections after editing their endpoints', async ({ page, isMobile }) => {
    const { play, svg, site, save, content, tool, select, bar } = await paired(page, key);
    const pick = (target: Locator) => isMobile ? target.tap() : target.click();
    const history = (label: string) => page.getByRole('button', { name: label, exact: true }).first().click();
    const draw = async (n: number) => {
      if (key === 'dream-sequence') await select('line', n);
      else await page.locator('[data-answer-tool="' + n + '"]').click();
    };
    const lines = async () => Object.values((await save()).answer.lines) as Array<{
      id: string; from: string; to: string; ruleExcluded?: boolean;
    }>;
    // Undo can reinsert an entry at the end. Match all fields by line ID.
    const byId = (entries: Awaited<ReturnType<typeof lines>>) =>
      Object.fromEntries(entries.map(line => [line.id, line]));
    if (key === 'zukei') {
      const shape = page.locator('[data-input-field=shape] select');
      await expect(shape.locator('option')).toHaveCount(22);
      await shape.selectOption('rhombus');
      expect((await save()).settings.values.shape).toBe('rhombus');
    }
    const all = key === 'tectonic-squares';
    const stamp = all ? 'unused' : key === 'house' ? 'house' : 'dot';
    await tool(stamp);
    for (const slot of all ? [0] : [1, 2, 4]) await pick(site(slot));
    await play();
    if (key === 'dream-sequence') {
      await select('shade', 1);
      await expect(site(0)).toHaveAttribute('aria-disabled', 'true');
      await pick(site(2));
    }
    await draw(1);
    await expect(svg).toHaveAttribute('data-move-input', 'true');
    await expect(site(0)).toHaveAttribute('aria-disabled', 'true');
    const empty = await content();
    await pick(site(1));
    await expect(site(4)).toHaveAttribute('data-move-end', 'true');
    await expect(site(0)).not.toHaveAttribute('data-move-end', 'true');
    if (!all) await expect(svg.locator('[data-move-end]')).toHaveCount(2);
    await pick(site(4));
    const drawn = await content();
    expect(drawn).not.toEqual(empty);
    await history('元に戻す');
    expect(await content()).toEqual(empty);
    await history('やり直す');
    expect(await content()).toEqual(drawn);
    await draw(0);
    await site(2).focus();
    await page.keyboard.press('Enter');
    await site(1).focus();
    await page.keyboard.press('Space');
    expect(await content()).toContain('class="kit-point-cross"');
    await expect(page.locator('[data-excluded-count]')).toHaveAttribute('data-excluded-count', '1');
    await pick(site(1));
    await expect(svg.locator('[data-move-value="1"]')).toHaveCount(1);
    await expect(svg.locator('[data-move-value="0"] path')).toHaveCount(1);
    await expect(site(2)).toHaveAttribute('aria-description', /×/);
    await pick(site(1));
    const pair = await lines();
    expect(pair).toHaveLength(2);
    expect(pair.filter(l => l.ruleExcluded)).toHaveLength(1);
    for (const line of pair) {
      expect(line).toMatchObject({ fromType: 'cell', toType: 'cell', lineTarget: 'cell' });
      expect(line).not.toHaveProperty('edgeId');
    }
    await draw(1);
    await page.mouse.move(...await center(site(4)));
    await page.mouse.down();
    await page.mouse.move(...await center(site(1)), { steps: 5 });
    await page.mouse.up();
    expect(await lines()).toMatchObject([{ ruleExcluded: true }]);
    await history('元に戻す');
    await bar.getByRole('button', { name: '作問', exact: true }).click();
    await tool(stamp);
    await pick(site(0));
    expect(byId(await lines())).toEqual(byId(pair));
    await pick(site(4));
    expect(await lines()).toMatchObject([{ ruleExcluded: true }]);
    await history('元に戻す');
    expect(byId(await lines())).toEqual(byId(pair));
    if (key === 'dream-sequence') expect(Object.keys((await save()).answer.surfaces)).toHaveLength(1);
  });
}

const vertexSegments = [
  ['Kouchoku', 'rule-0079'], ['Oddstitch', 'oddstitch'], ['Unparalleled', 'unparalleled'],
  ['Taj Mahal', 'rule-0249'], ['Unrectangles', 'unrectangles'], ['Untangram', 'untangram'],
] as const;

for (const [name, key] of vertexSegments) {
  test(name + ' chooses long vertex segments by both endpoints', async ({ page, isMobile }) => {
    const { play, svg, save, content, tool, bar } = await paired(page, key);
    // Editing adds the clue text to a vertex's accessible name.
    const vertex = (r: number, c: number) => svg.getByRole('button',
      { name: new RegExp('^頂点 ' + r + '行' + c + '列(?: |$)') });
    const pick = (point: Locator) => isMobile ? point.tap() : point.click();
    const history = (label: string) => page.getByRole('button', { name: label, exact: true }).first().click();
    const draw = (n: number) => page.locator('[data-answer-tool="' + n + '"]').click();
    const lines = async () => Object.values((await save()).answer.lines) as Array<{
      id: string; from: string; to: string; ruleExcluded?: boolean;
    }>;
    const byId = (list: Awaited<ReturnType<typeof lines>>) => Object.fromEntries(list.map(l => [l.id, l]));
    const marked = name === 'Unparalleled' || name === 'Kouchoku';
    const square = name === 'Taj Mahal';
    const start = vertex(2, 2);
    const end = square ? vertex(2, 4) : vertex(3, 4);
    const excluded = square ? vertex(4, 2) : vertex(4, 3);
    if (marked) {
      await tool('vertex-dot');
      for (const p of [start, end, excluded]) await pick(p);
    } else if (square) {
      const mode = page.locator('[data-input-field=shape] input');
      await mode.check();
      expect((await save()).settings.values.shape).toBe('allow-no-centers');
      await mode.uncheck();
      await tool('vertex-circle');
      await pick(vertex(3, 3));
    }
    await play();
    await expect(svg).toHaveAttribute('data-input-board', 'vertexLine');
    await expect(svg).toHaveAttribute('data-move-input', 'true');
    await draw(1);
    const initial = await content();
    await pick(start);
    await expect(end).toHaveAttribute('data-move-end', 'true');
    await expect(excluded).toHaveAttribute('data-move-end', 'true');
    if (marked) await expect(svg.locator('[data-move-end]')).toHaveCount(2);
    await pick(end);
    expect(await content()).not.toEqual(initial);
    await history('元に戻す');
    expect(await content()).toEqual(initial);
    await history('やり直す');
    await draw(0);
    await excluded.focus();
    await page.keyboard.press('Enter');
    await start.focus();
    await page.keyboard.press('Space');
    await expect(page.locator('[data-excluded-count]')).toHaveAttribute('data-excluded-count', '1');
    await pick(start);
    await expect(svg.locator('[data-move-value="1"]')).toHaveCount(1);
    await expect(svg.locator('[data-move-value="0"] path')).toHaveCount(1);
    await expect(excluded).toHaveAttribute('aria-description', /×/);
    await pick(start);
    const both = await lines();
    expect(both).toHaveLength(2);
    expect(both.filter(line => line.ruleExcluded)).toHaveLength(1);
    for (const line of both) {
      expect(line).toMatchObject({ fromType: 'vertex', toType: 'vertex', lineTarget: 'edge' });
      expect(line).not.toHaveProperty('edgeId');
    }
    await draw(1);
    await page.mouse.move(...await center(end));
    await page.mouse.down();
    await page.mouse.move(...await center(start), { steps: 5 });
    await page.mouse.up();
    expect(await lines()).toMatchObject([{ ruleExcluded: true }]);
    await history('元に戻す');
    if (marked) {
      await bar.getByRole('button', { name: '作問', exact: true }).click();
      await tool('vertex-dot');
      await pick(vertex(1, 1));
      expect(byId(await lines())).toEqual(byId(both));
      await pick(end);
      expect(await lines()).toMatchObject([{ ruleExcluded: true }]);
      await history('元に戻す');
    }
    expect(byId(await lines())).toEqual(byId(both));
  });
}

const vertexMoves = [
  ['Subwhirl', 'rule-0415'], ['Barbed Wire', 'barbed-wire'], ['Field Trespass', 'field-trespass'],
  ['Roost', 'roost'], ['Shape Grid', 'shape-grid'], ['Subway', 'subway'], ['Tumbleweed', 'tumbleweed'],
] as const;

for (const [name, key] of vertexMoves) {
  test(name + ' draws independent diagonal strokes and crosses on the current vertices', async ({ page, isMobile }) => {
    const { play, svg, site, save, content } = await paired(page, key);
    const vertex = (r: number, c: number) => svg.getByRole('button', { name: '頂点 ' + r + '行' + c + '列', exact: true });
    const pick = (point: Locator) => isMobile ? point.tap() : point.click();
    const history = (label: string) => page.getByRole('button', { name: label, exact: true }).first().click();
    await play();
    await expect(svg).toHaveAttribute('data-input-board', 'vertexLine');
    await expect(svg).toHaveAttribute('data-move-input', 'true');
    await page.locator('[data-answer-tool="1"]').click();
    const origin = site(0), opposite = vertex(2, 2);
    const empty = await content();
    await pick(origin);
    await expect(opposite).toHaveAttribute('data-move-end', 'true');
    await expect(vertex(1, 3)).not.toHaveAttribute('data-move-end', 'true');
    await expect(svg.locator('[data-move-end]')).toHaveCount(key === 'shape-grid' ? 1 : 3);
    await pick(opposite);
    const drawn = await content();
    expect(drawn).not.toEqual(empty);
    await history('元に戻す');
    expect(await content()).toEqual(empty);
    await history('やり直す');
    expect(await content()).toEqual(drawn);
    await page.locator('[data-answer-tool="0"]').click();
    await vertex(1, 2).focus();
    await page.keyboard.press('Enter');
    await expect(vertex(2, 1)).toHaveAttribute('data-move-end', 'true');
    await vertex(2, 1).focus();
    await page.keyboard.press('Space');
    const marked = await content();
    expect(marked).not.toEqual(drawn);
    expect(marked).toContain('class="kit-vertex-cross"');
    const file = await save();
    const lines = Object.values(file.answer.lines) as Array<{ from: string; to: string; ruleExcluded?: boolean }>;
    expect(lines).toHaveLength(2);
    expect(new Set(lines.flatMap(line => [line.from, line.to])).size).toBe(4);
    expect(lines.filter(line => line.ruleExcluded)).toHaveLength(1);
    for (const line of lines) {
      expect(line).toMatchObject({ lineTarget: 'edge', fromType: 'vertex', toType: 'vertex' });
      expect(line).not.toHaveProperty('edgeId');
    }
    await page.mouse.move(...await center(vertex(2, 1)));
    await page.mouse.down();
    await page.mouse.move(...await center(vertex(1, 2)), { steps: 5 });
    await page.mouse.up();
    expect(await content()).toEqual(drawn);
    if (key === 'shape-grid') {
      await page.reload();
      await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
      await page.locator('.rule-db-bar input[type=file]').setInputFiles({
        name: 'diagonals.json', mimeType: 'application/json', buffer: file.buffer,
      });
      await expect(svg).toHaveAttribute('data-input-board', 'vertexLine');
      expect(await content()).toEqual(marked);
    }
  });
}

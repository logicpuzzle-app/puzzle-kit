import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

const cases = [
  { example: 'thermometer', tool: 'Thermometer', kind: 'thermo', count: 5, start: 26, end: 27,
    shade: [6, 7, 8, 9, 10, 12, 14, 16, 19, 20, 22, 25] },
  { example: 'palindromes', tool: 'Palindrome line', kind: 'path', count: 2, start: 15, end: 8,
    shade: [4, 5, 7, 11, 13, 14, 16, 17, 20, 21, 22, 24, 25, 26, 28] },
];

for (const { example, tool, kind, count, start, end, shade } of cases) {
  test(example + ' keeps the ordered guides and answer when editing and reopening', async ({ page }, info) => {
    const { mark, key, verify, paint } = await playCellBoard(page, example, 6, !!info.project.use.hasTouch);
    const guides = page.locator('.special-layer-problem [data-cell-guide="' + kind + '"]');
    const paths = guides.locator('path');
    const read = () => paths.evaluateAll(nodes => nodes.map(node => node.getAttribute('d')).sort());
    await expect(paths).toHaveCount(count);
    const original = await read();
    await expect(guides.locator('circle')).toHaveCount(kind === 'thermo' ? count : 0);
    await key('Black');
    for (const slot of shade) await mark(slot);
    await expect(paint).toHaveCount(shade.length);
    await verify('correct');

    await key('Editor');
    await key(tool);
    await mark(start);
    await expect(paths).toHaveCount(count - 1);
    await expect(page.locator('.ring-hints > [aria-label]')).toHaveCount(7);
    if (info.project.name === 'mobile-chrome') {
      const box = (await page.locator('.topology-grid-lines,.square-grid-lines').first().boundingBox())!;
      const at = (slot: number) => ({ x: box.x + (slot % 6 + 0.5) * box.width / 6,
        y: box.y + (Math.floor(slot / 6) + 0.5) * box.height / 6 });
      const a = at(start), b = at(end);
      const touch = await page.context().newCDPSession(page);
      try {
        for (const type of ['touchCancel', 'touchEnd'] as const) {
          await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...a, id: 1 }] });
          for (let i = 1; i <= 10; i++) {
            const x = a.x + (b.x - a.x) * i / 10, y = a.y + (b.y - a.y) * i / 10;
            await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: 1 }] });
          }
          await touch.send('Input.dispatchTouchEvent', { type, touchPoints: [] });
          if (type === 'touchCancel') await expect(paths).toHaveCount(count - 1);
        }
      } finally { await touch.detach(); }
    } else await mark(start, end);
    await expect(paths).toHaveCount(count);
    if (kind === 'thermo') expect(await read()).toEqual(original);
    else expect(await read()).not.toEqual(original);
    await key('Undo');
    await expect(paths).toHaveCount(count - 1);
    await key('Undo');
    expect(await read()).toEqual(original);
    await key('Surrounding runs');
    await mark(kind === 'thermo' ? 0 : 15);
    const input = page.getByRole('textbox', { name: 'Shaded runs around this cell' });
    await expect(input).toHaveValue(/\d/);
    expect(await read()).toEqual(original);
    await key('Player');
    await verify('correct');

    const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
    const buffer = await readFile(await download.path());
    await page.reload();
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'paths.json', mimeType: 'application/json' });
    await expect(paths).toHaveCount(count);
    expect(await read()).toEqual(original);
    await expect(paint).toHaveCount(shade.length);
    await verify('correct');
  });
}

test('only the bulb end can be black on a partially filled thermometer', async ({ page }, info) => {
  const puzzle = { topo: 'square', h: 6, w: 6, size: 6, m: 'shade', params: [], clues: [],
    items: [{ k: 'thermo', c: [8, 7], v: 0 }] };
  await page.route('**/rule-tapa/data/thermometer.json', route => route.fulfill({ json: Array(100).fill(puzzle) }));
  const { key, mark, verify } = await playCellBoard(page, 'thermometer', 6, !!info.project.use.hasTouch);
  await key('Black');
  await mark(8);
  await verify('correct');
  await key('Undo');
  await mark(7);
  await verify('incorrect');
  await key('Editor');
  await key('Thermometer');
  await mark(7);
  await mark(7, 8);
  await key('Player');
  await verify('correct');
});

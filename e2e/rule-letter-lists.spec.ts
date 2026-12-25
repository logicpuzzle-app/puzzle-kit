import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

for (const [variant, example, list, solution] of [
  ['scrabble', 1, 'NEST, NEST, SUN', 'SUN...E.NEST..T.'],
  ['word', 1, 'NEST, WREN', '..WR.....SE.....'],
  ['full', 15, 'DRUM, TOAD', 'TOAD###R#..U##.M'],
] as const) {
  test(variant + ' keeps its letters, shading, locked cells and verdict on reopen', async ({ page }, info) => {
    const { key, mark, verify } = await playCellBoard(page, variant, 4, !!info.project.use.hasTouch, example);
    const tools = page.locator('.rule-board-tools');
    const button = (name: string) => tools.getByRole('button', { name, exact: true });
    const drawn = page.locator('.number-layer-answer [data-wall-letter]');
    await expect(tools).toContainText('Words to use · ' + list);
    await expect(button('1')).toHaveCount(0);
    await expect(button('Z')).toHaveCount(0);
    await mark(variant === 'word' ? 7 : variant === 'full' ? 10 : 3);
    await expect(button('T')).toBeDisabled();
    await expect(button('Letter undecided')).toBeDisabled();
    if (variant === 'word') await expect(page.locator('[data-cell-glyph]')).toHaveCount(3);
    const first = solution.search(/[A-Z]/);
    await mark(first);
    await button('Letter undecided').click();
    await expect(drawn).toHaveAttribute('data-wall-letter', '?');
    await verify('possible');
    await verify('incorrect');
    for (const [i, c] of [...solution].entries()) {
      if (c === '.') continue;
      if (i !== first) await mark(i);
      if (i === first && !info.project.use.hasTouch) await page.keyboard.press(c.toLowerCase());
      else await button(c === '#' ? 'Black' : c).click();
    }
    await expect(drawn).toHaveCount(solution.replaceAll('.', '').length);
    await expect(drawn.first()).toHaveAttribute('data-letter-background', variant === 'full' ? 'white' : 'black');
    await verify('correct');
    const [file] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
    const buffer = await readFile(await file.path());
    await page.reload();
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'words.json', mimeType: 'application/json' });
    await expect(tools).toContainText('Words to use · ' + list);
    await verify('correct');
    await key('Editor');
    await key('Solve');
    await expect(page.locator('.solver-layer [data-wall-letter]')).toHaveCount(solution.replaceAll('.', '').length);
  });
}

test('word list edits preserve order and duplicates and update the letter keys', async ({ page }, info) => {
  const { key, mark, verify } = await playCellBoard(page, 'scrabble', 4, !!info.project.use.hasTouch);
  const tools = page.locator('.rule-board-tools');
  const button = (name: string) => tools.getByRole('button', { name, exact: true });
  await page.setViewportSize({ width: 568, height: 320 });
  await key('Editor');
  const list = tools.getByRole('textbox', { name: 'Word list' });
  await expect(list).toHaveValue('NEST, NEST, SUN');
  await list.fill('a, 88');
  await list.press('Enter');
  await expect(list).toHaveAttribute('aria-invalid', 'true');
  await list.fill('ｚｏｏ、Ant, Zoo');
  await button('Apply list').click();
  await expect(list).toHaveValue('ZOO, ANT, ZOO');
  await key('Player');
  await expect(button('U')).toHaveCount(0);
  await mark(0);
  await button('Z').click();
  await verify('conflict');
  await key('Undo');
  await key('Editor');
  await key('Undo');
  await expect(list).toHaveValue('NEST, NEST, SUN');
  await key('Player');
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(button('Z')).toHaveCount(0);
  await verify('possible');
  await expect.poll(() => tools.evaluate(p => p.scrollWidth - p.clientWidth)).toBeLessThan(2);
});

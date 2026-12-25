import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

for (const [kind, black, cells] of [
  ['threequarters', [0, 1, 3, 5, 6, 7, 10], 16],
  ['manipulative', [1, 4, 5, 8], 4],
] as const) {
  test(kind + ' keeps the diagrams separate from the answer when saving and opening files', async ({ page, isMobile }) => {
    const { mark, key, verify, paint } = await playCellBoard(page, kind, 4, isMobile);
    const pictures = page.locator('.rule-sheets [role="img"]');
    await expect(pictures).toHaveCount(4);
    for (let i = 0; i < 4; i++) await expect(pictures.nth(i).locator('b')).toHaveCount(cells);
    await expect(pictures.last()).toContainText(kind === 'threequarters' ? '6' : '★');
    await expect(page.locator('.rule-board-tools')).toContainText(
      kind === 'threequarters' ? 'without rotating them' : 'star in the top left');
    await key('Black');
    await verify('possible');
    for (const slot of black) await mark(slot);
    await expect(paint).toHaveCount(black.length);
    await verify('correct');
    await key('Undo');
    await verify('incorrect');
    await key('Redo');
    await verify('correct');
    const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
    const buffer = await readFile(await download.path());
    const doc = JSON.parse(buffer.toString('utf8'));
    expect(doc.board.state.problem.ruleParameters.sheets).toHaveLength(4);
    doc.board.state.problem.ruleParameters.sheets.pop();
    await page.reload();
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    const load = (data: Buffer) => page.locator('.rule-db-bar input[type=file]').setInputFiles({
      buffer: data, name: 'diagrams.json', mimeType: 'application/json',
    });
    await load(Buffer.from(JSON.stringify(doc)));
    await expect(page.getByText(/Cannot open this board/)).toBeVisible();
    await expect(page.locator('#puzzle-canvas')).toHaveCount(0);
    await load(buffer);
    await expect(pictures).toHaveCount(4);
    await verify('correct');
  });
}

test('threequarters edits a repeated pair, rejects impossible pairs and restores the diagram', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'threequarters', 4, isMobile);
  await key('Editor');
  const editor = page.locator('.rule-sheet-editor');
  const target = editor.locator('.rule-diagram button').nth(8);
  await expect(target).toHaveText('1');
  await target.click();
  const input = editor.getByRole('textbox', { name: 'Clue in A, row 3, column 1' });
  await input.fill('00');
  await editor.getByRole('button', { name: 'Apply' }).click();
  await expect(editor.getByRole('alert')).toBeVisible();
  await expect(target).toHaveText('1');
  await input.fill('11');
  await input.press('Enter');
  await expect(target).toHaveText('11');
  await editor.getByRole('button', { name: 'Clear' }).click();
  await expect(target).toHaveText('');
  await key('Undo');
  await expect(target).toHaveText('11');
  await key('Undo');
  await expect(target).toHaveText('1');
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(editor).toHaveCount(0);
  await expect(page.locator('.rule-sheets [role="img"]')).toHaveCount(4);
  await expect(page.locator('.solver-layer rect,.solver-layer polygon')).toHaveCount(7);
});

test('manipulative moves a single star to an empty corner and restores its original piece', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'manipulative', 4, isMobile);
  await key('Editor');
  const editor = page.locator('.rule-sheet-editor');
  const cells = editor.locator('.rule-diagram button');
  const move = editor.getByRole('button', { name: 'Move the star here' });
  await expect(move).toBeDisabled();
  await expect(editor.getByRole('button', { name: 'D ★', exact: true })).toBeVisible();
  await cells.nth(1).click();
  await move.click();
  await expect(cells.nth(1)).toHaveText('★');
  await expect(editor.getByRole('textbox')).toBeDisabled();
  await editor.getByRole('button', { name: 'D', exact: true }).click();
  await expect(cells.nth(1)).toHaveText('');
  await key('Undo');
  await expect(cells.nth(1)).toHaveText('★');
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(page.locator('.rule-sheets [role="img"]').last()).toContainText('★');
  await expect(page.locator('.solver-layer rect,.solver-layer polygon')).toHaveCount(4);
});

test('threequarters enlarges a diagram and switches panels without marking the answer', async ({ page, isMobile }) => {
  const { verify, paint } = await playCellBoard(page, 'threequarters', 6, isMobile, 89);
  const strip = page.locator('.rule-sheet-row');
  await expect(strip.locator('.rule-sheet-thumb')).toHaveCount(4);
  await strip.getByRole('button', { name: 'Enlarge diagram A' }).click();
  const detail = page.getByRole('dialog', { name: 'Enlarged diagram' });
  await expect(detail).toBeVisible();
  for (const title of ['A', 'B', 'C', 'D']) {
    await detail.getByRole('button', { name: title, exact: true }).click();
    const diagram = detail.getByRole('img');
    await expect(diagram).toHaveAccessibleName(new RegExp('^' + title));
    await expect(diagram.locator('b')).toHaveCount(36);
    expect((await diagram.boundingBox())!.width).toBeGreaterThan(160);
  }
  await detail.getByRole('button', { name: 'Close' }).click();
  await expect(detail).toHaveCount(0);
  await expect(paint).toHaveCount(0);
  await verify('possible');
});

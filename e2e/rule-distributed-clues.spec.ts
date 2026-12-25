import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

const grey = '.surface-layer-problem [fill="#d4d4d4"]';

test('distiller checks all grids with one diagram and preserves the answer after a reload', async ({ page, isMobile }) => {
  const { mark, key, verify, paint } = await playCellBoard(page, 'distiller', 6, isMobile);
  const figure = page.locator('.rule-sheets [role="img"]');
  await expect(figure).toHaveCount(1);
  await expect(figure.locator('b')).toHaveText(['0', '0', '0', '0', '3', '12', '0', '0', '1']);
  await expect(page.locator(grey)).toHaveCount(3);
  await key('Black');
  for (const slot of [2, 15, 24]) await mark(slot);
  await expect(paint).toHaveCount(0);
  for (const slot of [12, 13, 14, 17, 20, 21, 22, 23, 27, 33, 34]) await mark(slot);
  await verify('correct');
  await key('Undo');
  await verify('incorrect');
  await key('Redo');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const file = JSON.parse((await readFile(await download.path())).toString('utf8'));
  const problem = file.board.state.problem;
  expect(Object.values(problem.surfaces)).toHaveLength(3);
  const diagram = problem.ruleParameters.sheets[0];
  const clues = diagram.clues;
  expect(clues).toHaveLength(9);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  const load = () => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer: Buffer.from(JSON.stringify(file)), name: 'diagram.json', mimeType: 'application/json',
  });
  diagram.clues = [];
  await load();
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  await expect(page.locator('#puzzle-canvas')).toHaveCount(0);
  diagram.clues = clues;
  await load();
  await verify('correct');
});

test('distiller edits a destination only when its source exists and reports duplicate choices', async ({ page, isMobile }) => {
  const { key, mark } = await playCellBoard(page, 'distiller', 6, isMobile, 2);
  await key('Editor');
  await key('Required destination');
  const destinations = page.locator(grey);
  const issue = page.locator('.rule-sheets [role="alert"]');
  await expect(destinations).toHaveCount(1);
  await mark(2);
  await expect(destinations).toHaveCount(2);
  await expect(issue).toHaveText(/matching clue/);
  const editor = page.locator('.rule-sheet-editor');
  await editor.locator('.rule-diagram button').nth(2).click();
  await editor.getByRole('textbox').fill('0');
  await editor.getByRole('button', { name: 'Apply' }).click();
  await expect(issue).toHaveCount(0);
  await key('Undo');
  await expect(issue).toHaveCount(1);
  await key('Undo');
  await expect(issue).toHaveCount(0);
  await mark(10);
  await expect(issue).toHaveCount(1);
  await key('Undo');
  await expect(issue).toHaveCount(0);
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(page.locator('.solver-layer rect,.solver-layer polygon')).toHaveCount(18);
});

test('distiller opens a diagram with no destinations and a four-by-four source', async ({ page, isMobile }) => {
  await playCellBoard(page, 'distiller', 6, isMobile, 4);
  await expect(page.locator(grey)).toHaveCount(0);
  await expect(page.locator('.rule-sheets [role="img"] b')).toHaveCount(9);
  const { key } = await playCellBoard(page, 'distiller', 8, isMobile, 100);
  await expect(page.locator(grey)).toHaveCount(8);
  await page.locator('.rule-sheet-thumb').click();
  await expect(page.locator('dialog[open] .rule-diagram b')).toHaveCount(16);
  await key('Close');
  await key('Editor');
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(page.locator('.solver-layer rect,.solver-layer polygon')).toHaveCount(21);
});

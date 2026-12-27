import { expect, test } from './fixtures';
import type { Locator, Page } from '@playwright/test';
import { savePuzzleFile } from './puzzle-file';
import { resolve } from 'node:path';

async function openNPGenerator(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('puzzlekit-language', 'en');
    localStorage.removeItem('puzzlekit-autosave');
  });
  await page.goto('/master');
  await page.getByTitle(/New \(Ctrl\+N\)/).first().click();
  await expect(page.getByRole('heading', { name: 'New' })).toBeVisible();
  await page.getByRole('button', { name: 'NPGenerator…' }).click();
  await expect(page.getByRole('heading', { name: 'NPGenerator 2007' })).toBeVisible();
}

async function gridGeometry(grid: Locator) {
  return grid.evaluate((element) => {
    const board = element.getBoundingClientRect();
    const cells = Array.from(element.querySelectorAll<HTMLElement>('[role="gridcell"]')).map(
      (cell) => cell.getBoundingClientRect(),
    );
    return {
      boardWidth: board.width,
      boardHeight: board.height,
      minCellWidth: Math.min(...cells.map((cell) => cell.width)),
      maxCellWidth: Math.max(...cells.map((cell) => cell.width)),
      minCellHeight: Math.min(...cells.map((cell) => cell.height)),
      maxCellHeight: Math.max(...cells.map((cell) => cell.height)),
    };
  });
}

test('generates and applies a seeded Number Place puzzle with rot2 selected', { tag: '@production' }, async ({ page }) => {
  await openNPGenerator(page);
  await expect(page.getByRole('button', { name: 'Random Generate' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Benchmark' })).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Change / specify seed' }).check();
  await page.getByRole('textbox', { name: 'Seed' }).fill('1');
  await page.getByRole('combobox', { name: 'Symmetry' }).selectOption('rot2');
  await page.getByRole('button', { name: 'Generate', exact: true }).click();

  await expect(page.getByText(/Result: Unique solution/)).toBeVisible({
    timeout: 30_000,
  });
  await expect(
    page.getByText(
      /Difficulty: (Intro|Easy|Medium|Hard|Expert|Fiendish)\(\d+\)/,
    ),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Apply problem to puzzle-kit' }).click();
  await expect(page.getByRole('heading', { name: 'NPGenerator 2007' })).toBeHidden();
  await expect(page.getByText(/Ready/)).toBeVisible();
});

test('edits problems, hint patterns, and fixed numbers on the GUI board', async ({ page }) => {
  await openNPGenerator(page);
  await page.getByRole('button', { name: 'Solve / Evaluate' }).click();
  const problemGrid = page.getByRole('grid', { name: 'Problem grid' });
  const geometryBeforeInput = await gridGeometry(problemGrid);
  const firstProblemCell = page.getByRole('gridcell', {
    name: 'Problem grid: 1, 1, Empty',
  });
  await firstProblemCell.click();
  await page.keyboard.press('5');
  await expect(page.getByRole('gridcell', { name: 'Problem grid: 1, 1, 5' })).toBeVisible();

  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('4');
  await expect(page.getByRole('gridcell', { name: 'Problem grid: 1, 2, 4' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const geometryAfterInput = await gridGeometry(problemGrid);
  expect(geometryAfterInput.boardWidth).toBeCloseTo(geometryAfterInput.boardHeight, 1);
  expect(geometryAfterInput.boardWidth).toBeCloseTo(geometryBeforeInput.boardWidth, 1);
  expect(geometryAfterInput.boardHeight).toBeCloseTo(geometryBeforeInput.boardHeight, 1);
  expect(geometryAfterInput.maxCellWidth - geometryAfterInput.minCellWidth).toBeLessThan(0.5);
  expect(geometryAfterInput.maxCellHeight - geometryAfterInput.minCellHeight).toBeLessThan(0.5);
  expect(geometryAfterInput.maxCellWidth).toBeCloseTo(geometryAfterInput.maxCellHeight, 1);

  await page.getByRole('button', { name: 'Pattern Generate' }).click();
  await page.getByRole('gridcell', { name: 'Hint pattern: 1, 1, Empty' }).click();
  await expect(
    page.getByRole('gridcell', { name: 'Hint pattern: 1, 1, selected' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Fixed / hidden numbers (optional)' }).click();
  await page.getByRole('gridcell', {
    name: 'Fixed / hidden numbers (optional): 1, 1, Empty',
  }).click();
  await page.getByRole('button', { name: '7', exact: true }).click();
  await expect(
    page.getByRole('gridcell', {
      name: 'Fixed / hidden numbers (optional): 1, 1, 7',
    }),
  ).toBeVisible();
});

async function reopenXml(page: Page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export result XML' }).click(),
  ]);
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  await page.locator('input[type="file"][accept*="xml"]').setInputFiles({
    name: 'saved.xml', mimeType: 'application/xml', buffer: Buffer.concat(chunks),
  });
  await expect(page.getByText(/Result: Not judged/)).toBeVisible();
}

async function importXmlPattern(page: Page) {
  await openNPGenerator(page);
  const fixture = resolve(
    process.cwd(),
    'e2e/fixtures/xml-seed.xml',
  );
  await page.locator('input[type="file"][accept*="xml"]').setInputFiles(fixture);

  await expect(
    page.getByRole('button', { name: 'Solve / Evaluate', exact: true }),
  ).toHaveClass(/border-office-accent/);
  await expect(page.getByRole('checkbox', { name: 'Column constraints' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Row constraints' })).toBeChecked();

  await page.getByRole('button', { name: 'Pattern Generate' }).click();
  await page.getByRole('button', { name: 'Initial solution seed (optional)' }).click();
  await expect(
    page.getByRole('gridcell', {
      name: 'Initial solution seed (optional): 1, 1, 2',
    }),
  ).toBeVisible();

  // The XML's <seed> is a solution grid, not the PRNG seed. Keep the
  // generation input reproducible instead of depending on OS randomness.
  await page.getByRole('checkbox', { name: 'Change / specify seed' }).check();
}

test('XML generation reports exhausted attempts and recovers with a new seed', { tag: '@desktop' }, async ({ page }) => {
  await importXmlPattern(page);
  // Captured from the failed Chromium QA run on 2026-09-07.
  const seed = page.getByRole('textbox', { name: 'Seed' });
  await seed.fill('-8157813607070382776');
  const generate = page.getByRole('button', { name: 'Generate', exact: true });
  await generate.click();
  await expect(page.getByText('generation failed after 100 attempts', { exact: true })).toBeVisible({
    timeout: 30_000,
  });
  await expect(generate).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Export result XML' })).toBeDisabled();

  await seed.fill('1');
  await generate.click();
  await expect(page.getByText(/Result: Unique solution/)).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText('generation failed after 100 attempts', { exact: true })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Export result XML' })).toBeEnabled();
});

test('solves an imported XML puzzle with multiple constraint groups', { tag: '@desktop' }, async ({ page }) => {
  await openNPGenerator(page);
  const fixture = resolve(
    process.cwd(),
    'e2e/fixtures/xml-multiple-groups.xml',
  );
  await page.locator('input[type="file"][accept*="xml"]').setInputFiles(fixture);

  await expect(page.getByText(/Result: Not judged/)).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Column constraints' })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Row constraints' })).not.toBeChecked();
  const groups = page.getByRole('textbox', { name: /Constraint group/ });
  await expect(groups).toHaveCount(2);
  const original = await groups.evaluateAll(items => items.map(item => (item as HTMLTextAreaElement).value));

  await page.getByRole('button', { name: 'Solve / evaluate', exact: true }).click();
  await expect(page.getByText(/Result: Unique solution/)).toBeVisible({
    timeout: 30_000,
  });
  await reopenXml(page);
  await expect(groups).toHaveCount(2);
  expect(await groups.evaluateAll(items => items.map(item => (item as HTMLTextAreaElement).value))).toEqual(original);
  await expect(page.getByRole('button', { name: 'Copy SudokuPad URL' })).toBeDisabled();
});

test('previews, evaluates and applies the implicit 6x6 XML as 3-wide blocks', { tag: '@production' }, async ({ page }) => {
  await openNPGenerator(page);
  await page.locator('input[type="file"][accept*="xml"]').setInputFiles(resolve('e2e/fixtures/xml-six.xml'));
  await expect(page.getByText(/Result: Not judged/)).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Blocks', exact: true })).toHaveValue('rectangle');
  await expect(page.getByRole('spinbutton', { name: 'Block width' })).toHaveValue('3');
  await expect(page.getByRole('spinbutton', { name: 'Block height' })).toHaveValue('2');
  const regions = page.getByRole('grid', { name: 'Generated problem' }).getByRole('gridcell');
  await expect(regions).toHaveCount(36);
  const borders = await regions.evaluateAll(cells => cells.map(node =>
    [(node as HTMLElement).style.borderRightWidth, (node as HTMLElement).style.borderBottomWidth]));
  for (let i = 0; i < 36; i++) {
    expect(borders[i]).toEqual([i % 3 === 2 ? '2px' : '1px', i % 12 >= 6 ? '2px' : '1px']);
  }
  await expect(page.getByRole('button', { name: 'Copy SudokuPad URL' })).toBeEnabled();
  await page.getByRole('button', { name: 'Solve / evaluate', exact: true }).click();
  await expect(page.getByText(/Result: Unique solution/)).toBeVisible();
  await reopenXml(page);
  await expect(page.getByRole('combobox', { name: 'Blocks', exact: true })).toHaveValue('custom');
  await expect(page.getByRole('textbox', { name: /Constraint group/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Copy SudokuPad URL' })).toBeEnabled();
  await page.getByRole('button', { name: 'Solve / evaluate', exact: true }).click();
  await expect(page.getByText(/Result: Unique solution/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy SudokuPad URL' })).toBeEnabled();
  await page.getByRole('button', { name: 'Apply problem + solution' }).click();
  await expect(page.getByRole('heading', { name: 'NPGenerator 2007' })).toBeHidden();
  const saved = await savePuzzleFile(page);
  expect(saved.grid).toMatchObject({ rows: 6, cols: 6, blockRows: 2, blockCols: 3, gridStyle: 'sudoku' });
  const labels = Object.values(saved.state.problem.roomMap ?? {});
  expect(labels).toHaveLength(36);
  for (let n = 1; n <= 6; n++) expect(labels.filter(label => label === n)).toHaveLength(6);
  expect(Object.keys(saved.state.problem.numbers)).toHaveLength(30);
  expect(Object.keys(saved.state.answer.numbers)).toHaveLength(6);
});

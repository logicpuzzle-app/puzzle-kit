import { expect, test } from './fixtures';
import { openPuzzleFile, savePuzzleFile } from './puzzle-file';
import { ringClueFile } from './fixtures/ringClueFile';

test('a stored ring has one visible and editable record through history and reopening @production', async ({ page, isMobile }) => {
  const original = ringClueFile({ values: [1, 1] });
  await page.goto('/master');
  await openPuzzleFile(page, Buffer.from(JSON.stringify(original)));
  const text = page.locator('.number-layer-problem .ring-hints text');
  await expect(text).toHaveText('1,1');
  const untouched = await savePuzzleFile(page);
  expect(untouched.state.problem.tapaClues).toEqual(original.state.problem.tapaClues);
  await page.getByRole('button', { name: 'Problem', exact: true }).click();
  await page.getByTitle('Enter numbers in cells', { exact: true }).click();
  const { x, y } = await text.evaluate(node => {
    const label = node as SVGTextElement;
    const p = new DOMPoint(label.x.baseVal[0].value, label.y.baseVal[0].value).matrixTransform(label.getScreenCTM()!);
    return { x: p.x, y: p.y };
  });
  if (isMobile) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);

  const properties = page.getByTitle('Properties', { exact: true });
  if (await properties.isVisible()) await properties.click();
  const label = 'Shaded runs around this cell';
  const input = page.getByRole('textbox', { name: label, exact: true });
  const apply = page.getByRole('button', { name: 'Apply clue ' + label, exact: true });
  await expect(input).toHaveValue('1,1');
  await input.fill('8,8');
  await apply.click();
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await expect(text).toHaveText('1,1');
  await input.fill('2,？');
  await apply.click();
  await expect(text).toHaveText('2,?');
  await page.getByRole('button', { name: 'Delete ' + label, exact: true }).click();
  await expect(text).toHaveCount(0);
  const close = page.getByTitle('Close', { exact: true });
  if (await close.isVisible()) await close.click();
  const undo = page.getByTitle(/Undo \(Ctrl\+Z\)/).first();
  await undo.click();
  await expect(text).toHaveText('2,?');
  await undo.click();
  await expect(text).toHaveText('1,1');
  await page.getByTitle(/Redo/).first().click();
  await expect(text).toHaveText('2,?');

  const saved = await savePuzzleFile(page);
  expect(saved.state.problem.numbers).toEqual(untouched.state.problem.numbers);
  expect(saved.state.problem.tapaClues).toEqual({
    hint: { cellId: original.state.problem.tapaClues.hint.cellId, values: [2, '?'] },
  });
  await openPuzzleFile(page, Buffer.from(JSON.stringify(saved)));
  await page.getByRole('button', { name: 'Answer', exact: true }).click();
  await expect(text).toHaveText('2,?');
  await page.getByRole('button', { name: 'Check Answer', exact: true }).click();
  await expect(page.getByText('Incorrect', { exact: true }).first()).toBeVisible();
});

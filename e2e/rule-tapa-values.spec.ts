import { expect, test } from './fixtures';
import { openPuzzleFile, savePuzzleFile } from './puzzle-file';
import { ringClueFile } from './fixtures/ringClueFile';

for (const [clue, expected] of [
  [{ values: [11] }, 'Undecided'],
  [{ values: [1, 1] }, 'Correct!'],
  [{ value: '11' }, 'Correct!'],
] as const) {
  test(`checks the saved run boundaries in ${JSON.stringify(clue)} @production`, async ({ page, isMobile }) => {
    const file = ringClueFile('values' in clue ? { values: [...clue.values] } : clue);
    await page.goto('/master');
    await openPuzzleFile(page, Buffer.from(JSON.stringify(file)));
    const copy = await savePuzzleFile(page);
    expect(copy.state.problem.tapaClues).toEqual(file.state.problem.tapaClues);
    const close = page.getByTitle('Close', { exact: true });
    if (await close.isVisible()) await close.click();
    await page.getByRole('button', { name: 'Answer', exact: true }).click();
    const button = page.getByRole('button', { name: 'Check Answer', exact: true });
    if (isMobile) await button.tap(); else await button.click();
    await expect(page.getByText(expected, { exact: true }).first()).toBeVisible();
    if (expected === 'Undecided') await expect(page.getByText('Correct!', { exact: true })).toHaveCount(0);
  });
}

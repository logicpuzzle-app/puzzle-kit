import { readFileSync } from 'node:fs';
import { getCellIndexById } from '../src/utils/gridUtils';
import type { GridConfig, PuzzleState } from '../src/types';
import { expect, test } from './fixtures';

const sample = 'https://puzz.link/p?sudoku/9/9/g234567894g678912378g123456234g678915678g123489123g567345678g126789123g591234567g';
const expected = [".23456789","4.6789123","78.123456","234.67891","5678.1234","89123.567","345678.12","6789123.5","91234567."];

for (const lang of ['ja', 'en']) {
  test('Sudoku URL keeps the nine empty cells and rejects overflow atomically (' + lang + ')', async ({ page, isMobile }, info) => {
    const ja = lang === 'ja';
    await page.addInitScript(lang => localStorage.setItem('puzzlekit-language', lang), lang);
    await page.goto('/master');
    const activate = async (control: ReturnType<typeof page.getByRole>) => {
      if (isMobile) await control.tap(); else await control.click();
    };
    const open = async (url: string, message: string) => {
      await activate(page.getByTitle(ja ? 'Penpa/puzz.linkからインポート' : 'Import from Penpa/puzz.link', { exact: true }));
      const field = page.getByPlaceholder(/puzz\.link/);
      await field.fill(url);
      await activate(page.locator('form').filter({ has: field })
        .getByRole('button', { name: ja ? 'インポート' : 'Import', exact: true }));
      await expect(page.getByText(message, { exact: true }).first()).toBeVisible();
      await activate(page.getByText(ja ? '閉じる' : 'Close', { exact: true }));
    };
    const save = async () => {
      const [download] = await Promise.all([page.waitForEvent('download'),
        activate(page.getByTitle(ja ? '保存 (Ctrl+S)' : 'Save (Ctrl+S)', { exact: true }))]);
      return JSON.parse(readFileSync(await download.path(), 'utf8')) as {
        state: PuzzleState; grid: GridConfig; constraintSettings: { currentSchemaId: string };
      };
    };
    await open(sample, ja ? 'パズルをインポートしました！' : 'Puzzle imported successfully!');
    const board = await save();
    expect(board.constraintSettings.currentSchemaId).toBe('sudoku');
    expect([board.grid.rows, board.grid.cols]).toEqual([9, 9]);
    const actual = Array.from({ length: 9 }, () => Array<string>(9).fill('.'));
    const givens = Object.values(board.state.problem.numbers);
    expect(givens).toHaveLength(72);
    for (const given of givens) {
      const pos = getCellIndexById(given.cellId, board.grid);
      if (!pos) throw new Error('Unknown given position');
      expect(actual[pos.row][pos.col]).toBe('.');
      actual[pos.row][pos.col] = given.value;
    }
    expect(actual.map(row => row.join(''))).toEqual(expected);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(Array.from(document.images).filter(i => i.getClientRects().length).map(i => i.decode()));
    });
    await page.screenshot({ path: info.outputPath('sudoku-import.png') });
    if (isMobile) {
      const out = page.getByTitle(ja ? '縮小 (Ctrl+-)' : 'Zoom Out (Ctrl+-)', { exact: true });
      await out.tap();
      await out.tap();
      await page.screenshot({ path: info.outputPath('sudoku-overview.png') });
    }
    await open(sample + '1', ja ? 'パズルのインポートに失敗しました' : 'Failed to import puzzle');
    const again = await save();
    expect(again.grid).toEqual(board.grid);
    expect(again.state).toEqual(board.state);
    expect(again.constraintSettings).toEqual(board.constraintSettings);
  });
}

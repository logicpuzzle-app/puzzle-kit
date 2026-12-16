import { expect, requireRulePack, test } from './fixtures';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

for (const [file, clue] of [['cell-visits.json', 'neighbor-count'], ['loop-areas.json', 'question']]) {
  test('a cell loop respects the givens and restores erased segments on undo for ' + file, async ({ page }, info) => {
    const { cell, button, mode, verify, stroke } = await openBoardExample(page, info, file, clue);
    const tools = page.locator('.rule-board-tools');
    const key = (name: string) => tools.getByRole('button', { name, exact: true });
    const lines = page.locator('#puzzle-canvas .line-layer-answer path:not([stroke-opacity])');
    await expect(key('Cell lines')).toHaveAttribute('aria-pressed', 'true');
    await verify('possible');
    await verify('incorrect');
    await stroke(0.5, 1.5, 0.5, 2.5);
    await stroke(1.5, 1.5, 1.5, 2.5);
    await expect(lines).toHaveCount(0);
    await stroke(0.5, 0.5, 0.5, 1.5);
    await stroke(0.5, 1.5, 1.5, 1.5);
    await stroke(1.5, 1.5, 1.5, 0.5);
    await expect(lines).toHaveCount(3);
    await verify('possible');
    await verify('incorrect');
    await stroke(1.5, 0.5, 0.5, 0.5);
    await expect(lines).toHaveCount(4);
    await verify('correct');
    await mode('Editor');
    await cell(0, 0);
    const marks = page.locator('#puzzle-canvas text');
    if (clue === 'neighbor-count') {
      await expect(marks).toHaveText(['2', '0']);
      await expect(lines).toHaveCount(2);
      await key('1').click();
      await expect(marks).toHaveText(['2', '1']);
      await button('Undo').click();
      await expect(marks).toHaveText(['2', '0']);
    } else {
      await expect(marks).toHaveText(['?', '1']);
    }
    await expect(lines).toHaveCount(2);
    await button('Undo').click();
    await expect(lines).toHaveCount(4);
    await key('Excluded cell').click();
    await cell(0, 1);
    await expect(lines).toHaveCount(2);
    await button('Undo').click();
    await expect(lines).toHaveCount(4);
    await button('Redo').click();
    await expect(lines).toHaveCount(2);
    await mode('Player');
    await verify('conflict');
    await button('Undo').click();
    await expect(lines).toHaveCount(4);
    await verify('correct');
  });
}

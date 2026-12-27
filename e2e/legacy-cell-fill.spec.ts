import { test, expect } from './fixtures';
import { legacyTriangleFixture } from './fixtures/legacy-triangle';
import { openPuzzleFile, savePuzzleFile } from './puzzle-file';

for (const gridType of ['hex','triangle'] as const) {
  test('legacy Grid ' + gridType + ' shades the actual polygon through undo and reload @production', async ({ page, isMobile }) => {
    const data = legacyTriangleFixture(false);
    data.grid.gridType = gridType;
    data.state.problem.numbers = {};
    await page.goto('/master');
    await openPuzzleFile(page, Buffer.from(JSON.stringify(data)));
    const cell = page.locator('#puzzle-canvas .grid-layer path').first();
    await expect(cell).toBeVisible();
    await page.getByRole('button', { name:'Answer', exact:true }).click();
    await page.getByRole('button', { name:'Surface', exact:true }).click();
    const pos = await cell.boundingBox();
    expect(pos).toBeTruthy();
    const x = pos!.x + pos!.width/2, y = pos!.y + pos!.height/2;
    if (isMobile) await page.touchscreen.tap(x,y);
    else await page.mouse.click(x,y);
    const fill = page.locator('#puzzle-canvas .surface-layer-answer polygon');
    const coordinates = (s: string | null) => s?.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi)?.map(Number);
    const expected = coordinates(await cell.getAttribute('d'));
    expect(expected).toHaveLength(gridType === 'hex' ? 12 : 6);
    await expect(fill).toHaveCount(1);
    expect(coordinates(await fill.getAttribute('points'))).toEqual(expected);
    await expect(page.locator('#puzzle-canvas rect[stroke="#00A000"]')).toHaveCount(0);
    await page.keyboard.press('Control+z');
    await expect(fill).toHaveCount(0);
    await page.keyboard.press('Control+Shift+z');
    await expect(fill).toHaveCount(1);
    const saved = await savePuzzleFile(page);
    expect(saved.topologySettings?.useTopology).toBe(false);
    expect(Object.keys(saved.state.answer.surfaces)).toHaveLength(1);
    await page.reload();
    await openPuzzleFile(page, Buffer.from(JSON.stringify(saved)));
    await expect(fill).toHaveCount(1);
    expect(coordinates(await fill.getAttribute('points'))).toEqual(expected);
    expect((await savePuzzleFile(page)).state).toEqual(saved.state);
  });
}

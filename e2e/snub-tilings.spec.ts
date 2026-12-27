import { readFileSync } from 'node:fs';
import { expect, isRecordingQA, test } from './fixtures';
import { openPuzzleFile, savePuzzleFile } from './puzzle-file';
import { point } from './canvas-point';

for (const shape of [
  { type: 'floret-pentagonal', count: 36, sides: 5, oldSides: 6, oldX: 47.874575, oldY: 75.642869 },
  { type: 'snub-trihexagonal', count: 28, sides: 6, oldSides: 3, oldX: 165.465367, oldY: 77.322132 },
]) {
  test(`${shape.type} supports input and history on a new rectangular board @production`, async ({ page, isMobile }, info) => {
    await page.goto('/master');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const close = page.getByTitle('Close', { exact: true });
    const properties = page.getByTitle('Properties', { exact: true });
    if (await properties.isVisible()) await properties.click();
    const picker = page.locator('select').first();
    await picker.selectOption(shape.type);
    for (const [label, value] of [['Rows','3'],['Columns','2']]) {
      await page.getByText(label, { exact: true }).locator('..').getByRole('spinbutton').fill(value);
    }
    await button('Apply').click();
    if (await close.isVisible()) await close.click();
    const original = await savePuzzleFile(page);
    expect(original.grid.gridType).toBe(shape.type);
    const cells = original.topologySettings!.topology!.cells;
    expect(cells).toHaveLength(shape.count);
    const targets = cells.filter(([,c]) => c.index?.[0] === 1 && c.index[1] === 0 && c.boundaryVertices.length === shape.sides);
    const right = Math.max(...targets.map(([,c]) => c.center.x));
    const choice = targets.filter(([,c]) => c.center.x === right);
    expect(choice).toHaveLength(1);
    const [id,cell] = choice[0];
    await button('Answer').click();
    await button('Surface').click();
    if (await close.isVisible()) await close.click();
    const p = await point(page, cell.center.x, cell.center.y);
    if (isMobile) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y);
    const paint = page.locator('.surface-layer-answer polygon');
    await expect(paint).toHaveCount(1);
    const footprint = await paint.getAttribute('points');
    await page.getByTitle(/Undo \(Ctrl\+Z\)/).first().click();
    await expect(paint).toHaveCount(0);
    await page.getByTitle(/Redo/).first().click();
    await expect(paint).toHaveAttribute('points', footprint!);
    const saved = await savePuzzleFile(page);
    expect(saved.topologySettings).toEqual(original.topologySettings);
    expect(Object.values(saved.state.answer.surfaces).map(mark => mark.cellId)).toEqual([id]);
    await page.getByTitle(/Undo \(Ctrl\+Z\)/).first().click();
    await expect(paint).toHaveCount(0);
    await openPuzzleFile(page, Buffer.from(JSON.stringify(saved)));
    await expect(paint).toHaveAttribute('points', footprint!);
    if (isRecordingQA(info)) await page.screenshot({ path: info.outputPath('reopened.png') });
  });

  test(`${shape.type} keeps both old toolbar marks from a file and a shared URL @production`, async ({ page }) => {
    const fixture = 'legacy-icon-' + shape.type;
    const bytes = readFileSync(new URL('./fixtures/' + fixture + '.json', import.meta.url));
    const query = readFileSync(new URL('./fixtures/' + fixture + '-query.txt', import.meta.url), 'utf8').trim();
    const check = async () => {
      await expect(page.locator('.surface-layer-problem polygon')).toHaveCount(1);
      const mark = page.locator('.surface-layer-answer polygon');
      await expect(mark).toHaveCount(1);
      const vertices = await mark.evaluate(node => Array.from((node as SVGPolygonElement).points, p => [p.x, p.y]));
      expect(vertices).toHaveLength(shape.oldSides);
      expect(vertices.reduce((n,[x]) => n+x,0)/vertices.length).toBeCloseTo(shape.oldX,4);
      expect(vertices.reduce((n,[,y]) => n+y,0)/vertices.length).toBeCloseTo(shape.oldY,4);
    };
    await page.goto('/master');
    await openPuzzleFile(page, bytes);
    await check();
    const file = await savePuzzleFile(page);
    expect(file.state).toEqual(JSON.parse(bytes.toString()).state);
    await page.goto('/rules/');
    await page.evaluate(() => localStorage.clear());
    await page.goto('/master' + query);
    await check();
    expect((await savePuzzleFile(page)).topologySettings).toEqual(file.topologySettings);
  });
}

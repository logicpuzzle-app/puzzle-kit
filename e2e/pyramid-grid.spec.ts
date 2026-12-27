import { test, expect } from './fixtures';
import { openPuzzleFile, savePuzzleFile } from './puzzle-file';
import { point } from './canvas-point';
import { readFileSync } from 'node:fs';
import type { PuzzleExport } from '../src/types';
import { gridSlots } from '../src/utils/gridReferences';

const data = JSON.parse(readFileSync(new URL('./fixtures/pyramid-grid.json', import.meta.url), 'utf8')) as PuzzleExport;

for (const useTopology of [false, true]) {
  test('square pyramid ' + (useTopology ? 'Topology' : 'Grid') + ' keeps bottom fill and staggered number through reload @production', async ({ page, isMobile }) => {
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const tap = async (x: number, y: number) => {
      const target = await point(page, x, y);
      if (isMobile) await page.touchscreen.tap(target.x, target.y);
      else await page.mouse.click(target.x, target.y);
    };
    await page.goto('/master');
    const original = { ...data, topologySettings: { ...data.topologySettings, useTopology } };
    await openPuzzleFile(page, Buffer.from(JSON.stringify(original)));
    await expect(page.locator('#puzzle-canvas .topology-grid-layer > polygon')).toHaveCount(45);
    const fill = page.locator('#puzzle-canvas .surface-layer-answer > *');
    const number = page.locator('#puzzle-canvas .number-layer-problem text');
    const checkFill = async () => {
      await expect(fill).toHaveCount(1);
      expect(await fill.evaluate(n => {
        const b = (n as SVGGraphicsElement).getBBox();
        return [b.x, b.y, b.width, b.height];
      })).toEqual([180, 340, 40, 40]);
    };
    const checkNumber = async () => {
      await expect(number).toHaveText('5');
      await expect(number).toHaveAttribute('x', '140');
      expect(Math.abs(Number(await number.getAttribute('y')) - 240)).toBeLessThanOrEqual(3);
    };
    await button('Answer').click();
    await button('Surface').click();
    await tap(200, 360);
    await checkFill();
    await page.keyboard.press('Control+z');
    await expect(fill).toHaveCount(0);
    await page.keyboard.press('Control+Shift+z');
    await checkFill();
    await button('Problem').click();
    await button('Number').click();
    await tap(140, 240);
    await page.keyboard.press('5');
    await checkNumber();
    await button('Answer').click();
    const saved = await savePuzzleFile(page);
    expect(saved.topologySettings?.useTopology).toBe(useTopology);
    const slots = gridSlots(saved.grid);
    const at = (x: number, y: number) => saved.topologySettings!.topology!.cells.find(
      ([, cell]) => cell.center.x === x && cell.center.y === y,
    )![0];
    expect(Object.values(saved.state.answer.surfaces).map(s => s.cellId))
      .toEqual([useTopology ? at(200, 360) : slots.cell(8, 4)]);
    expect(Object.values(saved.state.problem.numbers).map(n => n.cellId))
      .toEqual([useTopology ? at(140, 240) : slots.cell(5, 1)]);
    await page.reload();
    await openPuzzleFile(page, Buffer.from(JSON.stringify(saved)));
    await checkFill();
    await checkNumber();
    expect((await savePuzzleFile(page)).state).toEqual(saved.state);
  });
}

test('Grid pyramid restores a saved staggered mask from its retained base @production', async ({ page }) => {
  await page.goto('/master');
  await openPuzzleFile(page, readFileSync(new URL('./fixtures/pyramid-legacy-holes.json', import.meta.url)));
  const cells = page.locator('#puzzle-canvas .topology-grid-layer > polygon');
  await expect(cells).toHaveCount(13);
  const centres = await cells.evaluateAll(nodes => nodes.map(node => {
    const b = (node as SVGGraphicsElement).getBBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  }));
  expect(centres).not.toContainEqual({ x: 100, y: 80 });
  expect(centres).not.toContainEqual({ x: 120, y: 120 });
  expect(centres).toContainEqual({ x: 80, y: 120 });
  const saved = await savePuzzleFile(page);
  const slots = gridSlots(saved.grid);
  expect(saved.grid.voidCells).toEqual([slots.cell(1, 0), slots.cell(2, 1)]);
  expect(saved.topologySettings?.topology?.cells).toHaveLength(13);
  await page.reload();
  await openPuzzleFile(page, Buffer.from(JSON.stringify(saved)));
  await expect(cells).toHaveCount(13);
  expect((await savePuzzleFile(page)).topologySettings).toEqual(saved.topologySettings);
});

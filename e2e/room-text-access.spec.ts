import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

async function init(page: Page) {
  await page.goto('/master');
  await expect(page.locator('#puzzle-canvas')).toBeVisible();
  await page.evaluate(async () => {
    const path = '/src/store/puzzleStore.ts';
    const { usePuzzleStore } = await import(path);
    const s = usePuzzleStore.getState();
    s.newPuzzle({ rows: 6, cols: 6, gridType: 'square' });
    s.setActiveLayer('problem');
    s.setCurrentSchemaId('lits');
    s.setRoomMap(Object.fromEntries([...usePuzzleStore.getState().topology.cells.keys()].map(id => [id, 0])));
    const lookupPath = '/src/utils/topology/queries.ts';
    const { findCellByIndex } = await import(lookupPath);
    for (const col of [1, 2, 3, 4]) {
      const cell = findCellByIndex(usePuzzleStore.getState().topology, 1, col);
      if (!cell) throw Error('Missing fixture cell');
      s.addSurface({ cellId: cell.id, color: '#000000', layer: 'answer' });
    }
    s.setTool('line-normal', 'line');
    s.setToolSettings({ lineGridPoints: ['vertex'], lineDirections: ['straight'], lineHalfMode: false });
  });
}

async function vertex(page: Page, row: number, col: number) {
  await page.locator('#puzzle-canvas').scrollIntoViewIfNeeded();
  return page.locator('#puzzle-canvas > g').first().evaluate(async (g, [row, col]) => {
    const path = '/src/store/puzzleStore.ts';
    const { usePuzzleStore } = await import(path);
    const gridPath = '/src/utils/gridReferences.ts';
    const lookupPath = '/src/utils/gridIds.ts';
    const { gridVertexAt } = await import(gridPath);
    const { buildVertexGridToTopologyMap } = await import(lookupPath);
    const { grid, topology } = usePuzzleStore.getState();
    const key = gridVertexAt(grid, row, col);
    const p = buildVertexGridToTopologyMap(topology, grid).get(key)?.position;
    if (!p) throw Error('Missing fixture vertex');
    const q = new DOMPoint(p.x, p.y).matrixTransform((g as SVGGraphicsElement).getScreenCTM()!);
    return { x: q.x, y: q.y };
  }, [row, col]);
}

async function check(page: Page, result: string) {
  await page.getByRole('button', { name: 'Answer', exact: true }).click();
  await page.getByRole('button', { name: 'Check Answer', exact: true }).click();
  await expect(page.getByText(result, { exact: true }).first()).toBeVisible();
  await page.getByText('Close', { exact: true }).click();
}

test('LITS imported rooms follow a drawn divider through undo, redo and reload', async ({ page }) => {
  await init(page);
  await check(page, 'Correct!');
  await page.getByRole('button', { name: 'Problem', exact: true }).click();
  await page.getByRole('button', { name: 'Border', exact: true }).click();
  const a = await vertex(page, 0, 3), b = await vertex(page, 6, 3);
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 24 }); await page.mouse.up();
  await check(page, 'Incorrect');
  await page.getByTitle(/Undo \(Ctrl\+Z\)/).first().click();
  await check(page, 'Correct!');
  await page.getByTitle(/Redo/).first().click();
  await check(page, 'Incorrect');
  await expect.poll(() => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('puzzlekit_autosave') || '{}').state?.problem?.lines || {}).length)).toBeGreaterThan(0);
  await page.reload();
  await expect(page.locator('#puzzle-canvas')).toBeVisible();
  await check(page, 'Incorrect');
});

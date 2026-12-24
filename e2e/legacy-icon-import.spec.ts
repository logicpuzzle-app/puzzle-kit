import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures';
import { openPuzzleFile, savePuzzleFile } from './puzzle-file';

const file = readFileSync(new URL('./fixtures/legacy-icon-hex.json', import.meta.url));
const query = readFileSync(new URL('./fixtures/legacy-icon-hex-query.txt', import.meta.url), 'utf8').trim();

test('v1.0.0 toolbar files and shared URLs keep hexagonal problem and answer marks @production', async ({ page }) => {
  const problem = page.locator('.surface-layer-problem polygon');
  const answer = page.locator('.surface-layer-answer polygon');
  // Record the geometry from the old renderer, independently of the file's keys.
  async function expectMarks() {
    for (const [layer, x] of [[problem, 71.96152], [answer, 141.24356]] as const) {
      await expect(layer).toHaveCount(1);
      const vertices = await layer.evaluate(node => Array.from((node as SVGPolygonElement).points, p => [p.x, p.y]));
      expect(vertices).toHaveLength(6);
      expect(vertices.reduce((sum, [vx]) => sum + vx, 0) / 6).toBeCloseTo(x, 4);
      expect(vertices.reduce((sum, [, vy]) => sum + vy, 0) / 6).toBeCloseTo(40, 4);
    }
  }

  await page.goto('/master');
  await openPuzzleFile(page, file);
  await expectMarks();
  const saved = await savePuzzleFile(page);
  expect(saved.state).toEqual(JSON.parse(file.toString()).state);
  expect(saved.topologySettings?.useTopology).toBe(true);
  expect(saved.topologySettings?.topology).toBeDefined();

  // The shared link must restore the board without any help from autosave.
  await page.goto('/rules/');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/master' + query);
  await expectMarks();
  await expect.poll(() => page.evaluate(() => !!localStorage.getItem('puzzlekit_autosave'))).toBe(true);
  await page.reload();
  await expectMarks();
  expect((await savePuzzleFile(page)).topologySettings).toEqual(saved.topologySettings);
});

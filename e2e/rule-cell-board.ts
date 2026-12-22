import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();

export async function playCellBoard(page: Page, example: string, side: number, touch: boolean, number = 1, columns = side) {
  let installed = false;
  page.on('response', response => {
    if (new URL(response.url()).pathname === '/rule-tapa/manifest.json') installed = true;
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules/?rule=tapa-' + example);
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  await page.locator('.rule-builtin').getByRole('combobox', { name: 'Example number' }).selectOption(String(number));
  await button(page, 'Play example').click();
  await expect(page.locator('.rule-workspace-bar')).toContainText('#' + number);
  const key = (name: string) => button(page, name).click();
  const markOn = (rows: number, cols: number) => async (slot: number, end?: number) => {
    const box = (await page.locator('.topology-grid-lines,.square-grid-lines').first().boundingBox())!;
    const center = (n: number): [number, number] => [box.x + (n % cols + 0.5) * box.width / cols,
      box.y + (Math.floor(n / cols) + 0.5) * box.height / rows];
    if (end === undefined) return touch ? page.touchscreen.tap(...center(slot)) : page.mouse.click(...center(slot));
    await page.mouse.move(...center(slot));
    await page.mouse.down();
    await page.mouse.move(...center(end), { steps: 10 });
    await page.mouse.up();
  };
  async function verify(result: 'correct' | 'incorrect' | 'possible' | 'conflict') {
    await key(result === 'possible' || result === 'conflict' ? 'Check progress' : 'Submit answer');
    await expect(page.locator('.rule-board-tools [data-result]')).toHaveAttribute('data-result', result);
  }
  const lines = page.locator('.line-layer-answer path:not([stroke-opacity])');
  const paint = page.locator('.surface-layer-answer polygon,.surface-layer-answer rect');
  return { mark: markOn(side, columns), markOn, key, verify, lines, paint };
}

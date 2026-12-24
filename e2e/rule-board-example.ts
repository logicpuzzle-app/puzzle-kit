import { readFileSync } from 'node:fs';
import type { Page, TestInfo } from '@playwright/test';
import { test, expect } from './fixtures';

/** Replace just the catalog. Checking and solving use the real installed worker. */
export async function openBoardExample(page: Page, info: TestInfo, file: string | {
  records: { recordId: string; boardSample: { h: number; w: number } }[];
}, tool: string | { branch: string }, language: 'en' | 'ja' = 'en') {
  const sample = typeof file === 'string' ?
    JSON.parse(readFileSync(new URL('./fixtures/' + file, import.meta.url), 'utf8')) : file;
  let installed = false;
  await page.route('**/rule-engine/manifest.json', async route => {
    installed = true;
    await route.fulfill({ json: sample });
  });
  await page.addInitScript(lang => localStorage.setItem('puzzlekit-language', lang), language);
  const [record] = sample.records;
  const query = typeof tool === 'string' ? '' : '&branch=' + encodeURIComponent(tool.branch);
  await page.goto('/rules?rule=' + record.recordId + query);
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
  const mode = (name: string) => page.locator('.rule-workspace-bar').getByRole('button', { name, exact: true }).click();
  if (typeof tool === 'string') {
    await page.locator('[data-source=kit] [data-tool="' + tool + '"]').click();
    await expect(page.locator('[data-source=engine] .is-linked').first()).toBeVisible();
    await button(language === 'en' ? 'Play example' : '例題を解く').click();
  } else {
    await page.locator('.variant-preview').getByRole('button', { name: language === 'en' ? 'Open in Kit' : 'Kit本体で開く' }).click();
  }
  await expect(page.locator('iframe.program-board')).toHaveCount(0);
  const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
  const status = page.locator('.rule-board-tools [role=status]');
  const verify = async (value: string) => {
    const partial = ['possible', 'conflict'].includes(value);
    const name = language === 'en' ? (partial ? 'Check progress' : 'Submit answer') : (partial ? '途中チェック' : '解答判定');
    await button(name).click();
    await expect(status).toHaveAttribute('data-result', value);
  };
  const point = async (r: number, c: number): Promise<[number, number]> => {
    const box = (await grid.boundingBox())!;
    return [box.x + c * box.width / record.boardSample.w, box.y + r * box.height / record.boardSample.h];
  };
  const tap = async (r: number, c: number) => {
    const pos = await point(r, c);
    if (info.project.use.hasTouch) await page.touchscreen.tap(...pos);
    else await page.mouse.click(...pos);
  };
  const cell = (r: number, c: number) => tap(r + 0.5, c + 0.5);
  const stroke = async (r: number, c: number, y: number, x: number) => {
    await page.mouse.move(...await point(r, c));
    await page.mouse.down();
    await page.mouse.move(...await point(y, x), { steps: 24 });
    await page.mouse.up();
  };
  return { button, mode, verify, point, tap, cell, stroke };
}

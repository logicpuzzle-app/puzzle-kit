import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { PuzzleExport } from '../src/types';
import { openPuzzleFile } from './puzzle-file';

// Native events distinguish a missed tap from an application/history failure.
// Keep this bounded and local to the deterministic gesture harness.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const events: Record<string, unknown>[] = [];
    Object.assign(window, { __qaInputEvents: events });
    for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'click']) {
      document.addEventListener(type, event => {
        const pointer = event as PointerEvent;
        const target = event.target instanceof Element ? event.target : null;
        const button = target?.closest('button');
        events.push({
          type, time: performance.now(), pointerId: pointer.pointerId,
          pointerType: pointer.pointerType, x: pointer.clientX, y: pointer.clientY,
          target: button?.title || target?.tagName, disabled: button?.disabled,
        });
        if (events.length > 100) events.shift();
      }, true);
    }
  });
});

test.afterEach(async ({ page }, testInfo) => {
  if (page.isClosed()) return;
  const events = await page.evaluate(() =>
    (window as unknown as { __qaInputEvents: unknown[] }).__qaInputEvents ?? []);
  await testInfo.attach('input-events', {
    body: JSON.stringify(events, null, 2), contentType: 'application/json',
  });
});

async function point(page: Page, x: number, y: number) {
  await page.locator('#puzzle-canvas').scrollIntoViewIfNeeded();
  return page.locator('#puzzle-canvas > g').first().evaluate((g, p) => {
    const matrix = (g as SVGGraphicsElement).getScreenCTM();
    if (!matrix) throw new Error('Missing board transform');
    const s = new DOMPoint(p.x, p.y).matrixTransform(matrix);
    return { x: s.x, y: s.y };
  }, { x, y });
}

async function gesture(page: Page, start: {x:number;y:number}, end: {x:number;y:number}, cancel = false) {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...start, id: 1 }] });
    for (let step = 1; step <= 8; step++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x + (end.x-start.x)*step/8, y: start.y + (end.y-start.y)*step/8, id: 1 }] });
    }
    // Model stopping the finger before lifting it. Without this stationary
    // contact, Linux CDP emits GestureFlingStart and consumes the next toolbar
    // tap as GestureFlingCancel (confirmed in Chromium's input trace). This
    // duration belongs to the input gesture, not an application settling wait.
    if (!cancel) await page.waitForTimeout(150);
    await cdp.send('Input.dispatchTouchEvent', { type: cancel ? 'touchCancel' : 'touchEnd', touchPoints: [] });
  } finally { await cdp.detach(); }
}

test('a touch interrupted by File Open cannot pan the replacement board', { tag: '@production' }, async ({ page }) => {
  const file = readFileSync(new URL('./fixtures/line-opaque-board.json', import.meta.url));
  const board = JSON.parse(file.toString()) as PuzzleExport;
  const cells = board.topologySettings!.topology!.cells;
  const position = (col: number) => {
    const center = cells.find(([, c]) => c.index?.[0] === 0 && c.index?.[1] === col)![1].center;
    return point(page, center.x, center.y);
  };
  await page.goto('/master');
  await openPuzzleFile(page, file);
  await expect(page.getByText('3 × 3', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Problem', exact: true }).click();
  await page.getByRole('button', { name: 'Line', exact: true }).click();
  const close = page.getByTitle('Close', { exact: true });
  if (await close.isVisible()) await close.click();
  const lines = page.locator('.line-layer-problem path:not([stroke-opacity])');
  const left = await position(0), right = await position(1);
  await gesture(page, left, right);
  await expect(lines).toHaveCount(1);

  // Finish opening the empty file between touchStart and the first move.
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('filechooser');
  await page.getByText('Open', { exact: true }).click();
  const chooser = await pending;
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...right, id: 1 }] });
    await chooser.setFiles({ name: 'empty.json', mimeType: 'application/json', buffer: file });
    await expect(lines).toHaveCount(0);
    const before = await position(0);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...left, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    expect(await position(0)).toEqual(before);
  } finally { await cdp.detach(); }
  await expect(page.getByTitle(/Undo \(Ctrl\+Z\)/).first()).toBeDisabled();
  await gesture(page, left, right);
  await expect(lines).toHaveCount(1);
  await page.getByTitle(/Undo \(Ctrl\+Z\)/).first().click();
  await expect(lines).toHaveCount(0);
});

test('touch orthogonal draws an undoable line', async ({ page }) => {
  await page.goto('/harness.html?scenario=orthogonal');
  await gesture(page, await point(page, 80, 80), await point(page, 160, 80));
  const lines = page.locator('.line-layer-problem > *');
  await expect(lines).not.toHaveCount(0);
  const count = await lines.count();
  await page.getByTitle(/Undo \(Ctrl\+Z\)/).first().tap();
  await expect(lines).toHaveCount(0);
  await page.getByTitle(/Redo/).first().tap();
  await expect(lines).toHaveCount(count);
});

test('touch pan mode moves the viewport without drawing', async ({ page }) => {
  await page.goto('/harness.html?scenario=free-segment');
  await page.getByTitle('Pan Mode', { exact: true }).tap();
  const before = await point(page, 80, 80);
  await gesture(page, before, { x: before.x + 60, y: before.y + 30 });
  const after = await point(page, 80, 80);
  expect(after.x - before.x).toBeCloseTo(60, 0);
  expect(after.y - before.y).toBeCloseTo(30, 0);
  await expect(page.locator('.line-layer-problem > *')).toHaveCount(0);
});

test('cancelled touch discards a pending free segment and allows the next stroke', async ({ page }) => {
  await page.goto('/harness.html?scenario=free-segment');
  const start = await point(page, 80, 80), end = await point(page, 160, 80);
  await gesture(page, start, end, true);
  const lines = page.locator('.line-layer-problem > *');
  await expect(lines).toHaveCount(0);
  await gesture(page, start, end);
  await expect(lines).not.toHaveCount(0);
  const count = await lines.count();
  await page.getByTitle(/Undo \(Ctrl\+Z\)/).first().tap();
  await expect(lines).toHaveCount(0);
  await page.getByTitle(/Redo/).first().tap();
  await expect(lines).toHaveCount(count);
});

import { expect, test } from './fixtures';
import { point } from './canvas-point';
import type { Locator } from '@playwright/test';

for (const [lang, angle] of [['ja', 0], ['en', 90]] as const) {
  test('Paint keeps the raw stroke through a color change and a single undo and redo (' + lang + ')', async (
    { page, browserName, isMobile }, info,
  ) => {
    const ja = lang === 'ja';
    const touch = isMobile && browserName === 'chromium';
    const select = async (element: Locator) => {
      if (isMobile) await element.tap(); else await element.click();
    };
    const title = (name: string) => page.getByTitle(name, { exact: true });
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await page.addInitScript(({ lang, boardRotation }) => {
      localStorage.setItem('puzzlekit-language', lang);
      localStorage.setItem('puzzlekit_grid_config', JSON.stringify({ version: 1, timestamp: Date.now(),
        data: { rows: 9, cols: 9, cellSize: 40, gridType: 'square', gridStyle: 'normal', frameStyle: 'normal', boardRotation },
      }));
    }, { lang, boardRotation: angle });
    await page.goto('/paint');
    const line = title(ja ? '線' : 'lines');
    const free = title(ja ? 'フリーハンド' : 'Freehand');
    await select(line);
    await select(button(ja ? '辺' : 'Edge'));
    await select(button(ja ? '×印' : 'X Mark'));
    await select(free);
    await select(title(ja ? '赤' : 'Red'));
    const route = [[127, 167], [165, 138], [192, 212], [244, 157], [261, 213], [263, 215]];
    const screen = await Promise.all(route.map(([x, y]) => point(page, x, y)));
    const axis = await point(page, route[0][0] + 40, route[0][1]);
    expect(angle === 0 ? axis.x - screen[0].x : axis.y - screen[0].y).toBeGreaterThan(0);
    expect(angle === 0 ? axis.y : axis.x).toBeCloseTo(angle === 0 ? screen[0].y : screen[0].x, 2);
    const [start, ...path] = screen;
    if (touch) {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...start, id: 1 }] });
      for (const step of path) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...step, id: 1 }] });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
    } else {
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      for (const step of path) await page.mouse.move(step.x, step.y);
      await page.mouse.up();
    }
    const marks = page.locator('#puzzle-canvas .line-layer-answer path:not([stroke-opacity])');
    const trace = () => marks.evaluateAll(paths => paths.map(node => {
      const path = node as SVGPathElement;
      const { x, y } = path.getPointAtLength(0);
      const end = path.getPointAtLength(path.getTotalLength());
      return { start: [x, y], end: [end.x, end.y], color: path.getAttribute('stroke') };
    }));
    const stroke = await trace();
    expect(stroke.length).toBeGreaterThan(1);
    const check = (a: number[], b: number[]) => expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(1.8);
    for (const [i, segment] of stroke.entries()) {
      expect(segment.color?.toUpperCase()).toBe('#C3352E');
      check(segment.start, i === 0 ? route[0] : stroke[i - 1].end);
    }
    check(stroke[stroke.length - 1].end, route[route.length - 1]);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(Array.from(document.images).filter(i => i.getClientRects().length).map(i => i.decode()));
    });
    await page.screenshot({ path: info.outputPath('freehand.png') });
    await select(title(ja ? '元に戻す' : 'Undo'));
    await expect(marks).toHaveCount(0);
    await select(title(ja ? 'やり直す' : 'Redo'));
    await expect(marks).toHaveCount(stroke.length);
    expect(await trace()).toEqual(stroke);
    await select(line);
    await expect(button(ja ? '辺' : 'Edge')).toHaveClass(/bg-office-accent/);
    await page.screenshot({ path: info.outputPath('return-to-line.png') });
  });
}

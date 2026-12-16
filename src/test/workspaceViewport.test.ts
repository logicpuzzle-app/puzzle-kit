import { expect, it } from 'vitest';
import { boardFrame, viewAfterResize } from '../hooks/workspaceViewport';

const box = { width: 390, height: 543 };
const board = { width: 360, height: 360 };
const first = boardFrame(box, board)!;
const small = boardFrame({ width: 390, height: 289 }, board, { left: 270, top: 251 })!;

it('fits the whole board above controls only when a centered board would cover them', () => {
  expect(first.fit).toEqual({ zoom: 1, panX: 15, panY: 91.5 });
  expect(boardFrame(box, board, { left: 270, top: 505 })).toEqual(first);
  const zoomed = viewAfterResize(first.fit, small, first);
  expect(zoomed.panY + zoomed.zoom * board.height).toBeLessThan(251);
  expect(2 * zoomed.panX + zoomed.zoom * board.width).toBeCloseTo(390);
  expect(viewAfterResize(zoomed, first, small)).toEqual(first.fit);
  const wide = boardFrame({ width: 800, height: 289 }, board, { left: 650, top: 251 })!;
  expect(wide.fit.zoom).toBeCloseTo(289 / 360);
});

it('preserves a manual pan or zoom about the viewport center as controls move in and out', () => {
  for (const view of [{ ...first.fit, panX: 52.5 }, { zoom: 1.8, panX: -12, panY: 238 }]) {
    const next = viewAfterResize(view, small, first);
    expect(next.zoom).toBe(view.zoom);
    expect((small.width / 2 - next.panX) / next.zoom).toBeCloseTo((first.width / 2 - view.panX) / view.zoom);
    expect((small.height / 2 - next.panY) / next.zoom).toBeCloseTo((first.height / 2 - view.panY) / view.zoom);
    expect(viewAfterResize(next, first, small)).toEqual(view);
  }
});

it('ignores hidden or incomplete geometry and fits a new board even after manual zoom', () => {
  for (const width of [0, -1, NaN, Infinity]) {
    expect(boardFrame({ ...box, width }, board)).toBeUndefined();
    expect(boardFrame(box, { ...board, width })).toBeUndefined();
  }
  expect(viewAfterResize({ zoom: 3, panX: -100, panY: 128 }, first)).toEqual(first.fit);
});

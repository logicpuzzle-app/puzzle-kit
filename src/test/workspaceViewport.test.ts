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

it('keeps the full available scale to the left of a corner toolbar on short screens', () => {
  const space = { width: 268, height: 113 }, controls = { left: 140, top: 65 };
  const short = boardFrame(space, { width: 200, height: 200 }, controls)!;
  expect(short.fit.zoom).toBeCloseTo(113 / 200);
  expect(short.fit.panY).toBeCloseTo(0);
  expect(short.fit.panX).toBeCloseTo(23);
  expect(short.fit.panX + short.fit.zoom * 200).toBeLessThan(controls.left);
  const wide = boardFrame(space, { width: 360, height: 180 }, controls)!;
  expect(wide.fit.panY + wide.fit.zoom * 180).toBeLessThan(controls.top);
  const manual = { zoom: 1.5, panX: -9, panY: 2 };
  expect(viewAfterResize(viewAfterResize(manual, wide, short), short, wide)).toEqual(manual);
});

it('ignores hidden or incomplete geometry and fits a new board even after manual zoom', () => {
  for (const width of [0, -1, NaN, Infinity]) {
    expect(boardFrame({ ...box, width }, board)).toBeUndefined();
    expect(boardFrame(box, { ...board, width })).toBeUndefined();
  }
  expect(viewAfterResize({ zoom: 3, panX: -100, panY: 128 }, first)).toEqual(first.fit);
});

it('uses spare room for a small rule board but leaves other workspace scales alone', () => {
  const space = { width: 1024, height: 586 };
  const diagram = { width: 400, height: 240 };
  const controls = { left: 905, top: 540 };
  const enlarged = boardFrame(space, diagram, controls, 1.5)!;
  expect(enlarged.fit).toEqual({ zoom: 1.5, panX: 212, panY: 113 });
  expect(boardFrame(space, diagram, controls)!.fit.zoom).toBe(1);
  const compact = boardFrame({ width: 320, height: 123 }, diagram, { left: 202, top: 85 }, 1.5)!;
  expect(compact.fit.zoom).toBeLessThan(1);
  expect(viewAfterResize(enlarged.fit, compact, enlarged)).toEqual(compact.fit);
  const actual = { zoom: 1, panX: 312, panY: 173 };
  expect(viewAfterResize(actual, compact, enlarged).zoom).toBe(1);
  expect(viewAfterResize(viewAfterResize(actual, compact, enlarged), enlarged, compact)).toEqual(actual);
});

it('never shrinks a board that fits at actual size beside the zoom buttons', () => {
  const space = { width: 370, height: 208 };
  const controls = { left: 255, top: 166 };
  const diagram = { width: 240, height: 180 };
  const { fit } = boardFrame(space, diagram, controls, 1.5)!;
  expect(fit.zoom).toBeCloseTo(251 / 240);
  expect(fit.panX).toBeCloseTo(0);
  expect(fit.panX + diagram.width * fit.zoom).toBeLessThan(controls.left);
  expect(fit.panY).toBeGreaterThan(0);
});

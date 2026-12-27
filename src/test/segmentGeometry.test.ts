import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import fixture from '../../e2e/fixtures/line-opaque-board.json';
import { useLineSelection } from '../hooks/canvasInput/useLineSelection';
import { createPuzzleStore } from '../store/puzzleStore';
import type { LineElement, Point } from '../types';
import { mergeLineOverlaps, normalizeLineOverlaps } from '../utils/lineOverlap';
import { nearestSegment, pointToLineSegmentDistance } from '../utils/lineUtils';

afterEach(cleanup);

function setup() {
  const store = createPuzzleStore().useStore;
  // Give a corner and a cell the same key, retaining each one's geometry.
  const data = JSON.stringify(fixture).replaceAll('"vertex/@0"', '"cell-0-0"');
  expect(store.getState().importPuzzle(data)).toBe(true);
  const { grid, topology, puzzle } = store.getState();
  if (!topology) throw new Error('Missing fixture topology');
  return { grid, topology, puzzle };
}

function line(id: string, from: string, to: string, extra: Partial<LineElement> = {}): LineElement {
  return { id, from, to, fromType: 'cell', toType: 'cell', lineTarget: 'cell', layer: 'problem',
    style: 'solid', color: '#000000', thickness: 'normal', ...extra };
}

it('keeps the entire earlier record when covered and re-evaluates moved or renamed anchors', () => {
  const { grid, topology } = setup();
  const whole = line(' 空白 ', 'cell-99-99', 'cell-0-0');
  const short = line('cell-0-0', 'cell-0-0', 'cell-2-2');
  const lines = { [whole.id]: whole };
  const add = (candidate: LineElement) => mergeLineOverlaps(candidate, lines, grid, topology);
  expect(add(short).line).toBe(whole);
  expect(add({ ...short, fromType: 'vertex' }).removed).toEqual([]);
  expect(add({ ...short, fromType: undefined, toType: undefined }).removed).toEqual([]);
  expect(add({ ...short, to: 'cell-1-1' }).removed).toEqual([]);
  expect(add({ ...short, toType: undefined }).removed).toEqual([]);
  expect(mergeLineOverlaps(short, lines, grid, null, {}, true).removed).toEqual([]);
  const original = topology.cells.get('cell-2-2')!;
  topology.cells.set(original.id, { ...original, center: { x: 80, y: 80 } });
  expect(add(short).removed).toEqual([]);
  topology.cells.delete(original.id);
  topology.cells.set(' 新 ', { ...original, id: ' 新 ' });
  expect(add(short).removed).toEqual([]);
  expect(add({ ...short, to: ' 新 ' }).line).toBe(whole);
});

it('preserves distinct endpoint IDs at coincident positions and rejects inconsistent record keys', () => {
  const { grid, topology } = setup();
  const first = line('first', 'corner|south', 'cell-not-numeric');
  const second = line('second', 'edge-1-2', 'opaque/β');
  const lines = { first, second };
  const other = topology.cells.get('edge-1-2')!;
  const center = topology.cells.get('corner|south')!.center;
  topology.cells.set(other.id, { ...other, center });
  expect(mergeLineOverlaps(second, { first }, grid, topology).removed).toEqual([]);
  expect(normalizeLineOverlaps(lines, grid, topology)).toEqual(lines);
  const broken = { first, different: { ...second, from: 'corner|south' } };
  expect(normalizeLineOverlaps(broken, grid, topology)).toBe(broken);
});

it('replays drawings in order, preserving untouched records and the orientation of a legacy extension', () => {
  const { grid, topology } = setup();
  const long = line('long', 'room::end', 'edge-1-2');
  const short = line('short', 'edge-1-2', ' 空白 ');
  const stale = line('stale', 'cell-1-1', 'room::end');
  const front = line('front', 'corner|south', 'opaque/β');
  const restored = normalizeLineOverlaps({ long, stale, front, short }, grid, topology);
  expect(Object.keys(restored)).toEqual(['stale', 'front', 'long']);
  expect(restored.long).toBe(long);
  expect(restored.stale).toBe(stale);
  expect(restored.front).toBe(front);
  const center = topology.cells.get(' 空白 ')!;
  topology.cells.set('inside', { ...center, id: 'inside', center: { x: 60, y: 120 } });
  const reverse = { ...short, from: short.to, to: short.from };
  const extension = line('extend', 'inside', 'room::end', { fromType: undefined, toType: undefined });
  expect(mergeLineOverlaps(extension, { short: reverse }, grid, topology)).toEqual({
    line: { ...long, id: extension.id }, removed: [reverse],
  });
});

it('uses strict distances, degenerate endpoints and stable hit order', () => {
  const p = { x: 8, y: 9 }, a = { x: 5, y: 5 }, b = { x: 5, y: 13 };
  expect(pointToLineSegmentDistance(p, a, a)).toBe(5);
  expect(pointToLineSegmentDistance(p, a, b)).toBe(3);
  expect(nearestSegment(p, 3, [[a, b]])).toBeNull();
  expect(nearestSegment(p, 4, [[b, a], [a, b]])).toBe(0);
  expect(nearestSegment(p, 4, [[a, a], [b, a]])).toBe(1);
  expect(nearestSegment(p, 4, [])).toBeNull();
  expect(nearestSegment({ ...p, x: NaN }, 4, [[a, b]])).toBeNull();
  expect(pointToLineSegmentDistance(p, a, { ...b, y: Infinity })).toBe(Infinity);
});

it('maps hits back to valid records on the active layer and selects only the current freehand stroke', () => {
  const { grid, puzzle, topology } = setup();
  const first = line('cell-0-0', 'cell-0-0', 'cell-99-99');
  const other = { ...first, id: 'other' };
  const stale = { ...other, id: 'stale', from: 'cell-1-1' };
  const stroke = { ...first, id: 'pen', isFree: true, fromX: 40, fromY: 80, toX: 80, toY: 80, strokeId: 'a' };
  const lines = { stale, mismatched: other, [first.id]: first, other, pen: stroke,
    next: { ...stroke, id: 'next', fromX: 80, toX: 120 },
    broken: { ...stroke, id: 'broken', toY: NaN },
    answer: { ...stroke, id: 'answer', layer: 'answer' as const },
  };
  const setHighlightedLineIds = vi.fn();
  const { result } = renderHook(() => useLineSelection({
    grid, puzzle: { ...puzzle, problem: { ...puzzle.problem, lines } },
    topology, useTopology: true, activeLayer: 'problem', highlightedLineIds: [], setHighlightedLineIds,
  }));
  function click(p: Point) {
    result.current.recordMouseDown(p);
    result.current.handleMouseUp(p, { isLineCategory: true, isRightButton: false, lineWasDrawn: false, isMultiSelect: false });
  }
  click({ x: 80, y: 40 });
  expect(setHighlightedLineIds).toHaveBeenLastCalledWith([first.id]);
  click({ x: 95, y: 80 });
  expect(setHighlightedLineIds).toHaveBeenLastCalledWith(['pen', 'next']);
  click({ x: 80, y: 52 });
  expect(setHighlightedLineIds).toHaveBeenCalledTimes(2);
});

import { describe, expect, it } from 'vitest';
import {
  mergeEndpointLines, mergeMidpointLines, normalizeChain, normalizeExistingChain,
  areLinesConnected, mergeDirectedLines, splitChain, buildOrderedChain,
  canMergeDirectedLines, findChainEndpoints, chooseArrowEndpoint,
  groupLinesByConnectivity, groupLinesByCollinearity,
  getChainArrowDirections, groupLinesByConnection, areLinesCollinearConnected,
  type LineWithPosition,
} from '../utils/lineMerge';

const makeLine = (
  id: string,
  from: [number, number],
  to: [number, number],
  directed: 'endpoint' | 'midpoint' | undefined = 'endpoint',
  arrowDirection: 'forward' | 'backward' | undefined = undefined
): LineWithPosition => ({
  line: {
    id,
    // Coordinate-only fixture. Tests with board endpoints supply independent IDs.
    color: '#000',
    thickness: 'normal',
    style: 'solid',
    layer: 'answer',
    directed,
    arrowDirection,
  },
  fromX: from[0],
  fromY: from[1],
  toX: to[0],
  toY: to[1],
  midpoint: null,
});


describe('merged arrow paths', () => {
  it('keeps every turn of a scrambled endpoint chain', () => {
    const a = makeLine('a', [0, 0], [20, 0], 'endpoint', 'forward');
    const b = makeLine('b', [20, 0], [20, 10], 'endpoint', 'forward');
    const c = makeLine('c', [20, 10], [0, 10], 'endpoint', 'forward');
    const d = makeLine('d', [0, 10], [0, 30], 'endpoint', 'forward');
    const chains = mergeEndpointLines([c, a, d, b]);
    expect(chains).toHaveLength(1);
    expect(chains[0].points).toEqual([
      { x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 10 },
      { x: 0, y: 10 }, { x: 0, y: 30 },
    ]);
  });

  it('reverses the endpoint path for backward arrows', () => {
    const a = makeLine('a', [0, 0], [10, 0], 'endpoint', 'backward');
    const b = makeLine('b', [10, 0], [10, 20], 'endpoint', 'backward');
    const chains = mergeEndpointLines([b, a]);
    expect(chains).toHaveLength(1);
    expect(chains[0].points).toEqual([
      { x: 10, y: 20 }, { x: 10, y: 0 }, { x: 0, y: 0 },
    ]);
  });

  it('uses explicit midpoint direction despite reversed input order', () => {
    const a = makeLine('a', [0, 0], [10, 0], 'midpoint', 'forward');
    const b = makeLine('b', [10, 0], [20, 0], 'midpoint', 'forward');
    const chains = mergeMidpointLines([b, a]);
    expect(chains).toHaveLength(1);
    expect(chains[0].points).toEqual([
      { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 },
    ]);
  });

  it('uses the first input segment when midpoint direction is unspecified', () => {
    const a = makeLine('a', [0, 0], [10, 0], 'midpoint');
    const b = makeLine('b', [10, 0], [10, 20], 'midpoint');
    const c = makeLine('c', [10, 20], [0, 20], 'midpoint');
    expect(mergeMidpointLines([a, c, b])[0].points).toEqual([
      { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 20 }, { x: 0, y: 20 },
    ]);
    expect(mergeMidpointLines([c, a, b])[0].points).toEqual([
      { x: 0, y: 20 }, { x: 10, y: 20 }, { x: 10, y: 0 }, { x: 0, y: 0 },
    ]);
  });

  it('resolves unspecified midpoint direction when the first input is interior', () => {
    const a = makeLine('a', [0, 0], [20, 0], 'midpoint');
    const b = makeLine('b', [20, 0], [20, 10], 'midpoint');
    const c = makeLine('c', [20, 10], [0, 10], 'midpoint');
    const d = makeLine('d', [0, 10], [0, 20], 'midpoint');
    const e = makeLine('e', [0, 20], [20, 20], 'midpoint');
    const chains = mergeMidpointLines([c, a, e, b, d]);
    expect(chains).toHaveLength(1);
    expect(chains[0].points).toEqual([
      { x: 20, y: 20 }, { x: 0, y: 20 }, { x: 0, y: 10 },
      { x: 20, y: 10 }, { x: 20, y: 0 }, { x: 0, y: 0 },
    ]);
  });
});

describe('collinear groups and isolated segments', () => {
  it('separates connected horizontal, vertical and left-pointing groups', () => {
    const a = makeLine('a', [0, 0], [10, 0], 'midpoint');
    const b = makeLine('b', [10, 0], [20, 0], 'midpoint');
    const c = makeLine('c', [20, 0], [20, 10], 'midpoint');
    const d = makeLine('d', [20, 10], [20, 20], 'midpoint');
    const e = makeLine('e', [20, 20], [10, 20], 'midpoint');
    const f = makeLine('f', [10, 20], [0, 20], 'midpoint');
    const groups = groupLinesByConnection([f, c, a, e, b, d], areLinesCollinearConnected);
    expect(groups.map(ids => new Set(ids))).toEqual(expect.arrayContaining([new Set(['a', 'b']), new Set(['c', 'd']), new Set(['e', 'f'])]));
    expect(groups).toHaveLength(3);
  });

  it('keeps a single left-pointing segment forward relative to its stored endpoints', () => {
    const chain = normalizeChain([makeLine('e', [20, 20], [10, 20], 'midpoint')]);
    expect(chain).toMatchObject({
      lineIds: ['e'], startPoint: { x: 20, y: 20 }, endPoint: { x: 10, y: 20 },
    });
    expect(getChainArrowDirections(chain!)).toEqual(new Map([['e', 'forward']]));
  });

  it('does not group bends or disconnected collinear segments', () => {
    const segments = [
      makeLine('a', [0, 0], [10, 0], 'midpoint'),
      makeLine('b', [10, 0], [10, 10], 'midpoint'),
      makeLine('c', [20, 0], [30, 0], 'midpoint'),
    ];
    expect(groupLinesByConnection(segments, areLinesCollinearConnected)).toEqual([]);
  });
});

function path() {
  const a = makeLine('β', [0, 0], [1, 0], 'endpoint', 'forward');
  const b = makeLine('a|b', [1, 0], [2, 0], 'endpoint', 'forward');
  const c = makeLine('cell-99-99', [2, 0], [2, 1], 'endpoint', 'forward');
  for (const [stroke, from, to] of [
    [a, ' 0 ', 'β'], [b, 'β', 'a|b'], [c, 'a|b', '__proto__'],
  ] as const) {
    Object.assign(stroke.line, { from, to, fromType: 'cell', toType: 'cell' });
  }
  return [a, b, c];
}

describe('scoped arrow chains', () => {
  it('uses current typed endpoints independently of record IDs, order and positions', () => {
    const [a, b, c] = path();
    const order = [c, a, b];
    expect(groupLinesByConnectivity(order)).toEqual([['cell-99-99', 'β', 'a|b']]);
    expect(groupLinesByCollinearity(order)).toEqual([['β', 'a|b']]);
    expect(canMergeDirectedLines(a, b)).toBe('head-to-tail');
    expect(normalizeChain(order)?.lineIds).toEqual(['β', 'a|b', 'cell-99-99']);
    const moved = order.map(l => ({ ...l, fromX: -l.fromY, fromY: l.fromX, toX: -l.toY, toY: l.toX }));
    expect(normalizeExistingChain(moved)).toMatchObject({
      lineIds: ['β', 'a|b', 'cell-99-99'], startPoint: { x: 0, y: 0 }, endPoint: { x: -1, y: 2 },
    });
    expect(groupLinesByConnectivity(moved)).toEqual(groupLinesByConnectivity(order));
  });

  it('rejects a positional match with the wrong kind, changed label, stale position or missing endpoint', () => {
    const [a, b] = path();
    for (const second of [
      { ...b, line: { ...b.line, fromType: 'vertex' as const } },
      { ...b, line: { ...b.line, from: 'β ' } },
      { ...b, fromX: 1.001 },
      { ...b, line: { ...b.line, fromType: undefined } },
      { ...b, line: { ...b.line, from: undefined } },
      { ...b, line: { ...b.line, id: a.line.id } },
      { ...b, line: { ...b.line, layer: 'problem' as const } },
      makeLine('no refs', [1, 0], [2, 0]),
    ]) {
      expect(areLinesConnected(a, second)).toBe(false);
      expect(canMergeDirectedLines(a, second)).toBeNull();
      expect(normalizeChain([a, second])).toBeNull();
    }
  });

  it('only connects edge records using resolved endpoints', () => {
    const [a, b] = path();
    Object.assign(b.line, { edgeId: ' 0 ', fromType: undefined, toType: undefined, from: undefined, to: undefined });
    expect(areLinesConnected(a, b)).toBe(false);
    b.anchors = [{ id: 'β', type: 'cell' }, { id: 'a|b', type: 'cell' }];
    expect(areLinesConnected(a, b)).toBe(true);
    b.anchors = [{ id: 'β', type: 'edge' }, { id: 'a|b', type: 'edge' }];
    expect(areLinesConnected(a, b)).toBe(false);
  });

  it('keeps subpixel positions, explicit bends and the requested arrow end exactly', () => {
    const a = makeLine('one', [76.2102355330306, 106.81415022205297], [95, 146], 'endpoint', 'backward');
    const b = makeLine('two', [95, 146], [98, 170], 'endpoint', 'backward');
    a.midpoint = { x: 91.5, y: 144 };
    const start = { x: a.fromX, y: a.fromY };
    const ends = findChainEndpoints([b, a]);
    expect(ends?.start).toEqual(start);
    expect(chooseArrowEndpoint(ends, [a, b])).toEqual(start);
    expect(mergeEndpointLines([b, a])[0].points).toEqual([{ x: 98, y: 170 }, { x: 95, y: 146 }, a.midpoint, start]);
    expect(normalizeChain([a, b], { x: 98, y: 170 })?.startPoint).toEqual(start);
  });

  it('splits before the selected record only if the whole order and bounds still match', () => {
    const [a, b, c] = path();
    const lines = [b, c, a];
    const chain = buildOrderedChain(lines, { x: 2, y: 1 });
    expect(splitChain(chain, 'a|b', lines)).toMatchObject({
      before: { lineIds: ['cell-99-99'], lineDirections: [false], endPoint: { x: 2, y: 0 } },
      after: { lineIds: ['a|b', 'β'], lineDirections: [false, false], startPoint: { x: 2, y: 0 } },
    });
    const none = { before: null, after: null };
    for (const bad of [
      { ...chain, startPoint: { x: 1, y: 0 } },
      { ...chain, lineDirections: [false, true, false] },
      { ...chain, lineIds: ['β', 'β', 'a|b'] },
      { ...chain, lineIds: ['β', 'a|b', 'old record'] },
    ]) expect(splitChain(bad, 'a|b', lines)).toEqual(none);
    expect(splitChain(chain, 'removed', lines)).toEqual(none);
    expect(splitChain(chain, 'a|b', [a, b])).toEqual(none);
  });

  it('shows remaining strokes separately on stale groups without duplicating any line', () => {
    const [a, b, c] = path();
    const group = { id: 'title', layer: 'answer' as const, groupType: 'arrow' as const, lineIds: ['β', 'a|b', 'cell-99-99'] };
    for (const changes of [
      { id: 'missing' }, { layer: 'problem' as const }, { lineIds: ['β', 'β', 'a|b'] },
      { lineIds: ['β', 'deleted', 'a|b'] }, { lineIds: ['β', 'cell-99-99'] },
    ]) {
      const chains = mergeDirectedLines([a, b, c], { title: { ...group, ...changes } });
      expect(chains.map(l => l.lines)).toEqual([[a], [b], [c]]);
    }
    const merged = mergeDirectedLines([a, b, c], { title: group, other: { ...group, id: 'other' } });
    expect(merged).toHaveLength(1);
    expect(merged[0].lines).toHaveLength(3);
  });

  it('preserves components spanning multiple batches of a dense custom relation', () => {
    const strokes = Array.from({ length: 300 }, (_, i) => makeLine(String(i), [i, 0], [i + 1, 0]));
    const groups = groupLinesByConnection(strokes, (a, b) => a.fromX % 2 === b.fromX % 2);
    expect(groups).toEqual([0, 1].map(k => strokes.filter(s => s.fromX % 2 === k).map(s => s.line.id)));
  });

  it('delegates custom predicate components once per pair, keeping the host input order', () => {
    const [a, b, c] = path();
    let calls = 0;
    expect(groupLinesByConnection([c, a, b], (x, y) => {
      calls++;
      return x === c && y === b;
    })).toEqual([['cell-99-99', 'a|b']]);
    expect(calls).toBe(3);
    expect(groupLinesByConnection([c, a, c], () => true)).toEqual([]);
  });
});

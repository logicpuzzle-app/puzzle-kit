import { describe, expect, it } from 'vitest';
import { normalizeLineGroup } from './lines';
import type { LineWithPosition } from '../../../../utils/lineMerge';

type Endpoint = { id: string; x: number; y: number };
const p = { id: 'north', x: 0, y: 0 };
const q = { id: 'corner-B', x: 20, y: 0 };
const r = { id: 'edge-9', x: 20, y: 10 };
const t = { id: 'corner-A', x: 0, y: 10 };
const u = { id: 'd | e', x: 0, y: 30 };
const v = { id: '0', x: 10, y: 0 };
const w = { id: 'a', x: 10, y: 20 };

const makeSegment = (
  id: string,
  from: Endpoint,
  to: Endpoint,
  directed: 'endpoint' | undefined = undefined,
  arrowDirection: 'forward' | 'backward' | undefined = undefined
): LineWithPosition => ({
  line: {
    id,
    from: from.id,
    to: to.id,
    fromType: 'vertex',
    toType: 'vertex',
    color: '#000',
    thickness: 'normal',
    style: 'solid',
    layer: 'answer',
    directed,
    arrowDirection,
  },
  fromX: from.x,
  fromY: from.y,
  toX: to.x,
  toY: to.y,
  midpoint: null,
});

describe('normalizeLineGroup', () => {
  it('orders a converted zigzag and assigns every segment direction', () => {
    const a = makeSegment('a', p, q, 'endpoint');
    const b = makeSegment('b', q, r, 'endpoint');
    const c = makeSegment('c', r, t, 'endpoint');
    const d = makeSegment('d', t, u, 'endpoint');
    expect(normalizeLineGroup([c, a, d, b])).toMatchObject({
      lineIds: ['a', 'b', 'c', 'd'],
      arrowDirections: new Map([
        ['a', 'forward'], ['b', 'forward'], ['c', 'forward'], ['d', 'forward'],
      ]),
    });
  });

  it('preserves an existing backward heading through a bend', () => {
    const a = makeSegment('a', p, v, 'endpoint', 'backward');
    const b = makeSegment('b', v, w, 'endpoint', 'backward');
    expect(normalizeLineGroup([b, a])).toMatchObject({
      lineIds: ['b', 'a'],
      arrowDirections: new Map([['a', 'backward'], ['b', 'backward']]),
    });
  });

  it('assigns backward only to the segment stored against the chain flow', () => {
    const a = makeSegment('a', p, v, 'endpoint');
    const b = makeSegment('b', q, v, 'endpoint');
    expect(normalizeLineGroup([a, b])).toMatchObject({
      lineIds: ['a', 'b'],
      arrowDirections: new Map([['a', 'forward'], ['b', 'backward']]),
    });
  });

  it('normalizes conflicting arrows into one connected heading', () => {
    const a = makeSegment('a', p, v, 'endpoint', 'forward');
    const b = makeSegment('b', v, q, 'endpoint', 'forward');
    const c = makeSegment('c', q, r, 'endpoint', 'backward');
    const result = normalizeLineGroup([c, a, b]);
    // Conflicting arrows have no preferred winner, but must form one ordered path.
    expect([
      { lineIds: ['a', 'b', 'c'], arrowDirections: { a: 'forward', b: 'forward', c: 'forward' } },
      { lineIds: ['c', 'b', 'a'], arrowDirections: { a: 'backward', b: 'backward', c: 'backward' } },
    ]).toContainEqual({ lineIds: result.lineIds, arrowDirections: Object.fromEntries(result.arrowDirections) });
  });
});

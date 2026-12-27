import { expect, it } from 'vitest';
import { pair, PairMap, PairSet, samePair } from '../utils/endpointPairs';
import { borders, lattice } from '../constraints/helpers/lattice';
import { readLineAnswer } from '../rule-kit/lineAnswer';
import { validationFixture } from './validationFixture';
import { rotateFixture } from './roomFixture';

it('preserves exact endpoint values, first insertion order and scope without sorting or encoding', () => {
  const map = new PairMap<number>();
  const first: [string, string] = ['a|b', 'c'];
  map.set(first, 1);
  first[0] = 'changed';
  const other = [
    pair('a','b|c'), pair('a|b ', 'c'), pair('A|b','c'), pair('a|b','C'),
    pair('é','🚆'), pair('e\u0301','🚆'), pair('x\0y','z'), pair('x','y\0z'),
    pair('__proto__', 'constructor'), pair('cell-0-0', 'vertex-0-0'),
  ];
  other.forEach((key, i) => map.set(key, i + 2));
  map.set(pair('c','a|b'), 0);
  expect([...map.keys()]).toEqual([pair('a|b','c'), ...other]);
  expect([...map.values()]).toEqual([0, ...other.map((_, i) => i + 2)]);
  expect(map.size).toBe(1 + other.length);
  expect(map.get(first)).toBeUndefined();
  const selected = new PairSet(map.keys());
  const copy = new PairSet(selected);
  for (const [key, value] of map) {
    const reverse = pair(key[1], key[0]);
    expect(samePair(reverse, key)).toBe(true);
    expect(map.get(reverse)).toBe(value);
    expect(copy.has(reverse)).toBe(true);
    copy.add(reverse);
  }
  expect(copy.size).toBe(map.size);
  copy.add(pair('new','edge'));
  expect(selected.has(pair('edge','new'))).toBe(false);
  expect(samePair(undefined, first)).toBe(false);
});

it('keeps same-named cell and vertex pairs on different edges through rotation and reversal', () => {
  const { ctx, problem } = validationFixture();
  const source = ctx.topology;
  const from = 'c', to = 'cell-0-0';
  const rename = (id: string) => id === from ? to : id;
  const vertex = source.vertices.get(from)!;
  source.vertices.delete(from);
  source.vertices.set(to, { ...vertex, id: to });
  for (const v of source.vertices.values()) v.adjacentVertices = v.adjacentVertices.map(rename);
  for (const cell of source.cells.values()) cell.boundaryVertices = cell.boundaryVertices.map(rename);
  for (const e of source.edges.values()) {
    e.startVertex = rename(e.startVertex);
    e.endVertex = rename(e.endVertex);
  }
  for (const topology of [ctx.topology, rotateFixture(ctx.topology)]) {
    const current = { ...ctx, topology };
    const board = lattice(current)!;
    const layout = borders(current, board, problem)!;
    const cells = layout.between.get(pair(to, 'a|b'))!;
    const vertices = layout.byEndpoints.get(pair('a|b', to))!;
    expect(cells.id).toBe('border / 1');
    expect(vertices.id).toBe('a|b');
    expect(layout.between.get(pair('a|b', to))).toBe(cells);
    expect(layout.byEndpoints.get(pair(to, 'a|b'))).toBe(vertices);
    expect(layout.between.has(pair('a|b', 'cell-1-1'))).toBe(false);
  }
});

it('projects a reversed cell stroke and a cross through the same live edge index in both wire orders', () => {
  const { ctx, problem, answer } = validationFixture();
  const board = lattice(ctx)!;
  const layout = borders(ctx, board, problem)!;
  const edge = layout.between.get(pair('A','a|b'))!;
  const other = layout.between.get(pair('A','a'))!;
  answer.lines['a|b'] = {
    id:'a|b', layer:'answer', style:'solid', thickness:'normal', color:'#000',
    from:'A', to:'a|b', fromType:'cell', toType:'cell', lineTarget:'cell', edgeId:edge.id,
  };
  answer.symbols.mark = { id:'mark', layer:'answer', pointType:'edge', cellId:other.id,
    symbolType:'cross', rotation:0, size:'large', color:'#000' };
  const axis = () => readLineAnswer('line', ctx, board, null, 'axis', true);
  expect(axis()).toEqual({ line: [null,0,1,null] });
  expect(readLineAnswer('line',ctx,board,null,'cell',true)).toEqual({ line: [null,1,null,0] });
  answer.symbols.mark.cellId = edge.id;
  expect(axis).toThrow();
  answer.symbols.mark.cellId = 'edge-h-0-0';
  expect(axis).toThrow();
  answer.symbols.mark.cellId = other.id;
  answer.lines['a|b'].edgeId = other.id;
  expect(axis).toThrow();
});

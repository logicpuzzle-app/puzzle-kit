import { expect, it } from 'vitest';
import { lattice } from '../constraints/helpers/lattice';
import { contactPoints, fillDirections, guideSymbol, pointSites } from '../constraints/helpers/fillMarks';
import { clue, symbol, validationFixture } from './validationFixture';

it('resolves points by incidence, keeping equal cell and vertex names distinct', () => {
  const { ctx, problem } = validationFixture();
  const b = lattice(ctx)!;
  const sites = pointSites(ctx, b)!;
  expect(sites.cell.get('cell-0-0')).toEqual([0, 2]);
  expect(sites.cell.get('a')).toEqual([2, 2]);
  expect(sites.vertex.get('a')).toEqual([1, 1]);
  expect(sites.edge.get('border / 1')).toEqual([0, 1]);
  expect(sites.edge.get('border / 6')).toEqual([1, 2]);
  expect(sites.vertex.has('a|b')).toBe(false);
  const s = problem.symbols;
  s.center = { ...symbol('a'), id: 'center' };
  s.other = { ...symbol('a'), id: 'other', pointType: 'vertex' };
  s.mid = { ...symbol('border / 1'), id: 'mid', pointType: 'edge' };
  const dots = () => contactPoints('contact', ctx, b);
  expect(dots()).toEqual({ dots: [[2, 2, 'one'], [1, 1, 'one'], [0, 1, 'one']], triangles: [] });
  s.other.cellId = 'a|b';
  expect(dots()).toBeNull();
  s.other.cellId = 'a';
  s.other.pointType = 'cell';
  expect(dots()).toBeNull();
  s.other.pointType = 'vertex';
  s.mid.cellId = 'edge-0-0';
  expect(dots()).toBeNull();
  s.mid.cellId = 'border / 1';
  s.mid.id = 'borrowed';
  expect(dots()).toBeNull();
  s.mid.id = 'mid';
  delete s.mid.pointType;
  expect(dots()).toBeNull();
  s.mid.pointType = 'edge';
  const corner = ctx.topology.cells.get('a')!;
  corner.boundaryVertices = corner.boundaryVertices.filter(id => id !== 'a');
  expect(dots()).toBeNull();
});

it('allows a tie in Tetrochain K only at an edge or intersection', () => {
  const { ctx, problem } = validationFixture();
  const b = lattice(ctx)!;
  problem.symbols.symbol = { ...symbol('a', 'circle-gray'), pointType: 'vertex' };
  const marks = () => contactPoints('majority', ctx, b);
  expect(marks()).toEqual({ dots: [[1, 1, 'gray']], triangles: [] });
  expect(contactPoints('contact', ctx, b)).toBeNull();
  problem.symbols.symbol.pointType = 'cell';
  expect(marks()).toBeNull();
  problem.symbols.symbol.symbolType = 'circle-filled';
  expect(marks()).toEqual({ dots: [[2, 2, 'black']], triangles: [] });
  problem.symbols.symbol.rotation = 90;
  expect(marks()).toBeNull();
});

it('distinguishes a Kurarin tie from a Sansa Road triangle at the same cell', () => {
  const { ctx, problem } = validationFixture();
  const b = lattice(ctx)!;
  problem.symbols.symbol = { ...symbol('a', 'circle-gray'), pointType: 'cell' };
  expect(contactPoints('loopMajority', ctx, b)).toEqual({ dots: [[2, 2, 'gray']], triangles: [] });
  expect(contactPoints('roadMajority', ctx, b)).toBeNull();
  problem.symbols.symbol.symbolType = 'triangle';
  expect(contactPoints('loopMajority', ctx, b)).toBeNull();
  problem.symbols.other = { ...symbol('a', 'circle-gray'), pointType: 'vertex', id: 'other' };
  expect(contactPoints('roadMajority', ctx, b)).toEqual({ dots: [[1, 1, 'gray']], triangles: ['a'] });
});

it('separates a star from a direction on that cell, rejecting competing records', () => {
  const { ctx, problem } = validationFixture();
  const b = lattice(ctx)!;
  const read = () => fillDirections('guide', ctx, b);
  const s = problem.symbols;
  s.symbol = symbol('cell-0-0', guideSymbol.left);
  expect(read()).toBeNull();
  s.goal = { ...symbol('cell-0-0', guideSymbol.star), id: 'goal' };
  expect(read()).toEqual({ star: 'cell-0-0', entries: new Map([['cell-0-0', [3, -1]]]) });
  s.extra = { ...s.goal, cellId: 'A', id: 'extra' };
  expect(read()).toBeNull();
  s.extra = { ...s.symbol, id: 'extra' };
  expect(read()).toBeNull();
  delete s.extra;
  s.goal.pointType = 'vertex';
  expect(read()).toBeNull();
  s.goal = { ...s.goal, pointType: 'cell', cellId: 'cell-1-1' };
  expect(read()).toBeNull();
});

it('checks direction, number and record identity before projecting an arrow', () => {
  const { ctx, problem } = validationFixture();
  const b = lattice(ctx)!;
  const n = { ...clue('a', '0'), direction: 4 as const };
  const read = () => fillDirections('arrowShade', ctx, b);
  problem.numbers.clue = n;
  expect(read()?.entries.get('a')).toEqual([4, 0]);
  for (const bad of [{ angle: 0 }, { angle: 90 }, { direction: 0 as const }, { value: '256' },
    { value: '00' }, { cellId: 'border / 7' }, { id: 'a' }, { clueShade: 'white' as const }]) {
    problem.numbers.clue = { ...n, ...bad };
    expect(read()).toBeNull();
  }
  problem.numbers.clue = clue('a', '?');
  expect(read()?.entries.get('a')).toEqual([0, -1]);
  problem.numbers.other = { ...n, id: 'other' };
  expect(read()).toBeNull();
});

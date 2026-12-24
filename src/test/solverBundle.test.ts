import { expect, it } from 'vitest';
import { LoopEdgeState, LoopWallState, SimpleloopField } from '../../solver/solvers/simpleloop.js';
import { TajmahalField } from '../../solver/solvers/tajmahal.js';

it('keeps the wall type and value interoperable with the empty loop edge', () => {
  const wall: LoopEdgeState.WALL = LoopWallState.EMPTY;
  const empty: LoopEdgeState.EMPTY = LoopEdgeState.WALL;
  expect(LoopWallState).toBe(LoopEdgeState);
  expect(wall).toBe('empty');
  expect(empty).toBe(wall);
  const board = new SimpleloopField(2, 2);
  board.setYokoEdge(0, 0, LoopWallState.WALL);
  board.setTateEdge(0, 0, empty);
  expect(board.getYokoEdge(0, 0)).toBe(LoopEdgeState.EMPTY);
  expect(board.getTateEdge(0, 0)).toBe(LoopEdgeState.WALL);
});

it('keeps Taj Mahal candidate overlap checks independent of the omitted argument', () => {
  const board = new TajmahalField(5, 5);
  for (const [r, c] of [[2, 2], [2, 6], [5, 3], [6, 7]]) board.setNumber(r, c, 1);
  board.initCand();
  const a = board.squareCand.find(p => p.centerPos.row === 2 && p.centerPos.col === 2 && p.size === 2)!;
  const b = board.squareCand.find(p => p.centerPos.row === 6 && p.centerPos.col === 7 && p.size === 2)!;
  expect(a.isDuplicate(a)).toBe(true);
  expect(a.isDuplicate(b)).toBe(false);
  expect(b.isDuplicate(a)).toBe(false);
  expect(a.isCross(b)).toBe(false);
});

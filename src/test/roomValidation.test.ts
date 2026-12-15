import { expect, it } from 'vitest';
import { clue, shade, symbol, validationFixture } from './validationFixture';
import { partitionRooms } from '../constraints/helpers/rooms';
import { getHighlightProvider } from '../constraints/highlights';
import { norinoriSchema } from '../constraints/schemas/norinori';

function twoRows() {
  const f = validationFixture();
  f.problem.roomMap = { 'a|b': 7, 'cell-0-0': 7, A: 0, a: 0 };
  return f;
}
it('uses actual adjacent cells for pairs, white areas and the room completion guide', () => {
  const { ctx, run, answer } = twoRows();
  answer.surfaces.one = shade('a|b');
  answer.surfaces.two = { ...shade('cell-0-0'), id: 'two' };
  expect(run('checkSingleShadeCell', 'checkOverShadeCell', 'checkConnectUnshadeRB').complete).toBe(true);
  expect(run('checkAdjacentShadeCell').errors[0].elements).toEqual(['a|b', 'cell-0-0']);
  const view = { ...ctx, schema: norinoriSchema, activeLayer: 'answer' as const, currentInputMode: 'auto' as const };
  const fills = getHighlightProvider('norinori.room-complete')!(view, norinoriSchema.highlight![0])!.fills!;
  expect(fills.map(f => f.cellId)).toEqual(['a|b', 'cell-0-0']);
  expect(run('checkNoShadeCellInArea').errors[0].elements).toEqual(['A', 'a']);
  answer.surfaces.two.cellId = 'a';
  expect(run('checkConnectUnshadeRB').errors).toHaveLength(1);
});
it('uses the room clue and its exact key for counts and the largest white area', () => {
  const { run, problem, answer } = twoRows();
  answer.surfaces.one = shade('a|b');
  problem.numbers.clue = clue('cell-0-0', '1');
  expect(run('checkShadeCellCount', 'checkAttainedSize', 'checkUnshadedSize').complete).toBe(true);
  problem.numbers.clue.value = '2';
  expect(run('checkShadeCellCount').errors[0].elements).toEqual(['cell-0-0']);
  expect(run('checkAttainedSize').errors).toHaveLength(1);
  problem.numbers.clue.value = '0';
  expect(run('checkUnshadedSize').errors[0].elements).toEqual(['cell-0-0']);
});
it('rejects a non-symmetric shape and asymmetric shading independently', () => {
  const { run, answer, problem } = twoRows();
  answer.surfaces.one = shade('A');
  expect(run('checkRoomSymm').complete).toBe(true);
  expect(run('checkFractal').errors[0].elements).toEqual(['A', 'a']);
  problem.roomMap!.A = 7;
  expect(new Set(run('checkRoomSymm').errors[0].elements)).toEqual(new Set(['a|b', 'cell-0-0', 'A']));
});
it('counts each occupied cell once and compares equal numbers across room boundaries', () => {
  const { run, answer, problem } = twoRows();
  problem.numbers.n = clue('a|b', '1');
  answer.symbols.one = symbol('a|b', 'circle', 'answer');
  answer.symbols.two = { ...symbol('A', 'circle', 'answer'), id: 'other' };
  expect(run('checkNumCountOver', 'checkNumCountLack', 'checkConnectNumber', 'checkNoEmptyArea').complete).toBe(true);
  expect(run('checkSideAreaNumber').errors[0].elements).toEqual(['a|b', 'A']);
  answer.symbols.two.cellId = 'a';
  expect(run('checkConnectNumber').errors).toHaveLength(1);
  answer.numbers.n = { ...clue('cell-0-0', '3'), layer: 'answer' };
  expect(run('checkNotMultiNum').errors).toHaveLength(1);
});
it('honors actual dividers when there is a single default label', () => {
  const { ctx, problem } = validationFixture();
  problem.roomMap = Object.fromEntries(Array.from(ctx.topology.cells.keys(), id => [id, 5]));
  const edges = [...ctx.topology.edges.values()].filter(e => e.adjacentCells.length === 2 &&
    e.adjacentCells.some(id => id === 'A' || id === 'a') && e.adjacentCells.some(id => id === 'a|b' || id === 'cell-0-0'));
  for (const { id } of edges) problem.lines[id] = { id, edgeId: id, layer: 'problem', lineTarget: 'edge',
    style: 'solid', color: '#000', thickness: 'normal' };
  expect(partitionRooms(ctx)?.rooms.size).toBe(2);
});
it('rejects stale labels, missing boards and conflicting adjacency metadata', () => {
  const { ctx, run, problem } = twoRows();
  problem.roomMap!.missing = 7;
  expect(run('checkShadeCellCount').errors[0].failcode).toBe('unavailable');
  delete problem.roomMap!.missing;
  expect(partitionRooms({ ...ctx, topology: null })).toBeNull();
  ctx.topology.cells.get('A')!.adjacentCells = [];
  expect(run('checkSingleShadeCell').errors[0].failcode).toBe('unavailable');
});

import { expect, it } from 'vitest';
import { validationQueries } from '../constraints/helpers/validationQueries';
import { clue, shade, symbol, validationFixture } from './validationFixture';

function square() {
  const f = validationFixture();
  const route = ['a|b', 'cell-0-0', 'a', 'A', 'a|b'];
  route.slice(1).forEach((to, i) => {
    const id = 'line' + i;
    f.answer.lines[id] = { id, from: route[i], to, fromType: 'cell', toType: 'cell',
      lineTarget: 'cell', layer: 'answer', style: 'solid', thickness: 'normal', color: '#000' };
  });
  return f;
}

it('traces actual neighbors and reports the original pearl key', () => {
  const { run, problem } = square();
  expect(run('checkLineExist', 'checkLineDeadend', 'checkLineOneLoop', 'checkNoLine').complete).toBe(true);
  problem.symbols.pearl = symbol('a|b');
  expect(run('checkWhitePearlStraight').errors[0].elements).toEqual(['a|b']);
  problem.symbols.pearl = symbol('A', 'circle-filled');
  expect(run('checkBlackPearlExtend').errors[0].elements).toEqual(['A']);
  problem.symbols.pearl.pointType = 'vertex';
  expect(run('checkBlackPearlExtend').complete).toBe(true);
});
it('does not route a simple loop through a forbidden cell', () => {
  const { run, problem } = square();
  problem.surfaces.hole = shade('cell-0-0', 'problem');
  expect(run('checkNoLine').errors[0].elements).toEqual(['cell-0-0']);
});
it('requires the declared kind and rejects an unresolved cell or conflicting edge', () => {
  const { answer, run } = square();
  const line = answer.lines.line0;
  line.fromType = 'vertex';
  expect(run('checkLineBranch').undecided).toBe(true);
  line.fromType = 'cell';
  line.from = 'cell-1-1';
  expect(run('checkLineBranch').undecided).toBe(true);
  line.from = 'a|b';
  line.edgeId = 'a|b';
  expect(run('checkLineBranch').undecided).toBe(true);
});
it('uses metadata even when a reference keeps its name after a reflection', () => {
  const { ctx, problem, answer } = square();
  problem.symbols.pearl = symbol('a|b');
  problem.numbers.n = clue('cell-0-0', '7');
  answer.surfaces.s = shade('a');
  const first = validationQueries(ctx).methods;
  expect(first.getNumber(0, 1)).toBe('7');
  expect(first.getSymbol(0, 0)?.cellId).toBe('a|b');
  expect(first.isCellShaded(1, 1)).toBe(true);
  for (const cell of ctx.topology.cells.values()) {
    const [r, c] = cell.index!;
    cell.index = [r, 1 - c!];
  }
  const second = validationQueries(ctx).methods;
  expect(second.getNumber(0, 0)).toBe('7');
  expect(second.getSymbol(0, 1)?.cellId).toBe('a|b');
  expect(second.isCellShaded(1, 0)).toBe(true);
});
it('separates the edge record from the center line and never splits its key', () => {
  const { answer, ctx } = square();
  answer.lines['a|b-c'] = { ...answer.lines.line0, id: 'a|b-c', lineTarget: 'edge',
    from: 'a|b', to: 'c', fromType: 'vertex', toType: 'vertex' };
  const q = validationQueries(ctx);
  expect([...q.methods.getEdgeLines().keys()]).toEqual(['a|b-c']);
  expect(q.methods.getCellLines(0, 0).directions).toEqual(new Set(['down', 'right']));
  expect(q.unresolved()).toBe(false);
});

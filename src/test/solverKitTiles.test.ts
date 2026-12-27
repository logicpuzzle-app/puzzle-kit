import { expect, it } from 'vitest';
import { createPuzzleStore } from '../store/puzzleStore';
import { createEmptyElements } from '../store/slices/elements/state';
import { vertexRows } from '../constraints/helpers/vertexRows';
import { vertexSymbol } from '../utils/vertexClueSymbols';
import { solverSlots } from '../solver/gridSlots';
import { solverKitUrl, UnsupportedSolverInput } from '../solver/sdkInput';
import { solverKitResult, InvalidSolverOutput, type KitResult } from '../solver/sdkResult';

const grid = { ...createPuzzleStore().useStore.getState().grid, gridType: 'square' as const,
  rows: 2, cols: 2, marginTop: 2, marginLeft: 1 };
const slots = solverSlots(grid);
const item = (x: number, y: number, item: string) => ({ x, y, item, color: 'green' });
const result = (kind: string, data: ReturnType<typeof item>[]): KitResult => ({
  kind, status: 'ok', engine: 'cspuz', answerKind: 'full', solutions: '1', elapsedMs: 2,
  raw: { board: { height: 2, width: 2, data } },
});
const given = (id: string, r: number, c: number, value: string) => ({ id, cellId: slots.cell(r, c), value,
  position: 'center' as const, size: 'large' as const, layer: 'problem' as const, color: '#000000' });

it('projects all nine Slant vertices including the far corner and requires all four cell answers', () => {
  const pid = 'gokigen', problem = createEmptyElements();
  problem.symbols.q = { id: 'q', cellId: vertexRows(grid)[2][2], layer: 'problem', pointType: 'vertex',
    symbolType: vertexSymbol(0), rotation: 0, size: 'large', color: '#000000' };
  expect(solverKitUrl(pid, grid, problem)).toMatch(/gokigen\/2\/2\/n0$/);
  const lines = [item(1,1,'slash'),item(3,1,'slash'),item(1,3,'slash'),item(3,3,'slash')];
  const complete = result(pid, lines);
  const solve = (x: KitResult) => solverKitResult(pid, grid, problem, x);
  expect(solve(complete).success).toBe(true);
  for (const wrong of [
    { ...complete, kind: 'slashpack' }, result(pid, lines.slice(1)), result(pid, [...lines, lines[0]]),
    ...[item(1,1,'dot'), item(1,1,'aboloLowerLeft'), item(0,0,'slash'), item(5,3,'slash'), item(1.5,1,'slash')]
      .map(bad => result(pid, [bad, ...lines.slice(1)])),
  ]) expect(() => solve(wrong)).toThrow(InvalidSolverOutput);
  const partial = solve({ ...result(pid, lines.slice(0,1)), solutions: '2+', answerKind: 'common' });
  expect(partial.status).toBe('multiple');
  expect(Object.values(partial.partialAnswer!.symbols)).toMatchObject([
    { cellId: slots.cell(0,0), pointType: 'cell', symbolType: 'diagonal-slash' },
  ]);
  expect(solve({ ...complete, answerKind: 'example', solutions: '2+' }).partialAnswer).toBeUndefined();
  problem.symbols.q.cellId = 'vertex-99-99';
  expect(() => solverKitUrl(pid, grid, problem)).toThrow(UnsupportedSolverInput);
  expect(() => solve(complete)).toThrow(InvalidSolverOutput);
});

it('checks the actual shaded corner and rejects a solution without any triangle', () => {
  const pid = 'shakashaka', problem = createEmptyElements();
  const shapes = [item(1,1,'aboloUpperLeft'),item(3,1,'aboloUpperRight'),
    item(1,3,'aboloLowerLeft'),item(3,3,'aboloLowerRight')];
  const solve = (marks: typeof shapes) => solverKitResult(pid, grid, problem, result(pid, marks));
  const answer = solve(shapes);
  expect(answer.success).toBe(true);
  expect(Object.values(answer.answer!.symbols).map(s => s.symbolType))
    .toEqual(['triangle-nw', 'triangle-ne', 'triangle-sw', 'triangle-se']);
  expect(() => solve([...shapes.slice(0,3), item(3,3,'aboloUpperLeft')])).toThrow(InvalidSolverOutput);
  expect(() => solve(shapes.map(s => ({ ...s, item: 'dot' })))).toThrow(InvalidSolverOutput);
  for (const [i, s] of shapes.entries()) {
    const key = 'hint-' + i;
    problem.numbers[key] = given(key, (s.y-1)/2, (s.x-1)/2, '?');
  }
  expect(solverKitUrl(pid, grid, problem)).toMatch(/shakashaka\/2\/2\/\.\.\.\.$/);
  expect(() => solve([])).toThrow(InvalidSolverOutput);
});

it('distinguishes dotted Slash Pack cells from the givens omitted by the SDK', () => {
  const pid = 'slashpack', problem = createEmptyElements();
  problem.numbers.a = given('a', 0, 0, '2');
  problem.numbers.b = given('b', 0, 1, '?');
  expect(solverKitUrl(pid, grid, problem)).toMatch(/slashpack\/2\/2\/2\.h$/);
  const dots = [item(1,3,'dot'),item(3,3,'dot')];
  const solve = (marks: typeof dots) => solverKitResult(pid, grid, problem, result(pid, marks));
  expect(Object.values(solve(dots).answer!.symbols).map(s => s.symbolType))
    .toEqual(['triangle-white','triangle-white']);
  expect(() => solve(dots.slice(1))).toThrow(InvalidSolverOutput);
  expect(() => solve([...dots, item(1,1,'slash')])).toThrow(InvalidSolverOutput);
  problem.numbers.a.value = '16';
  expect(solverKitUrl(pid, grid, problem)).toMatch(/slashpack\/2\/2\/-10\.h$/);
  problem.numbers.a.value = '0';
  expect(() => solverKitUrl(pid, grid, problem)).toThrow(UnsupportedSolverInput);
});

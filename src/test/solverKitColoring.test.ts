import { expect, it } from 'vitest';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { createRuleSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import { solverSlots } from '../solver/gridSlots';
import { solverKitUrl, UnsupportedSolverInput } from '../solver/sdkInput';
import { solverKitResult, InvalidSolverOutput, type KitResult } from '../solver/sdkResult';
import { createEmptyElements } from '../store/slices/elements/state';

const grid = { ...createRuleSession(constraintCatalog.getSchema('creek')!, true).store.getState().grid,
  rows: 2, cols: 2, marginTop: 2, marginLeft: 1 };
const slots = solverSlots(grid);
const mark = (x: number, y: number, item: string) => ({ color: 'green', item, x, y });
const result = (...data: ReturnType<typeof mark>[]): KitResult => ({
  kind: 'mines', engine: 'cspuz', status: 'ok', solutions: '1', answerKind: 'full', elapsedMs: 10,
  raw: { board: { width: 2, height: 2, data } },
});
const hint = (id: string, cellId: string, value: string) => ({
  id, cellId, layer: 'problem' as const, value, position: 'center' as const, color: '#000000', size: 'large' as const,
});

it('does not silently merge two room totals, stale vertex marks or duplicated symbols', () => {
  const problem = createEmptyElements();
  problem.numbers.a = hint('a', slots.cell(0, 0), '2');
  expect(solverKitUrl('stostone', grid, problem)).toContain('stostone/2/2/');
  problem.numbers.b = hint('b', slots.cell(1, 1), '1');
  expect(() => solverKitUrl('stostone', grid, problem)).toThrow(UnsupportedSolverInput);
  for (const pid of ['creek', 'yinyang']) {
    const state = createRuleSession(constraintCatalog.getSchema(pid)!, true).store.getState();
    const input = solverBoard(state);
    const encode = () => solverKitUrl(pid, input.grid, input.problem);
    const first = Object.values(input.problem.symbols)[0];
    input.problem.symbols.another = { ...first, id: 'another' };
    expect(encode).toThrow(UnsupportedSolverInput);
    delete input.problem.symbols.another;
    first.pointType = pid === 'creek' ? 'cell' : 'vertex';
    expect(encode).toThrow(UnsupportedSolverInput);
    first.pointType = pid === 'creek' ? 'vertex' : 'cell';
    first.cellId = 'unknown-99-99';
    expect(encode).toThrow(UnsupportedSolverInput);
  }
});

it('keeps confirmed white dots in an all-white solution and rejects contradictory or example marks', () => {
  const problem = createEmptyElements();
  problem.numbers.a = hint('a', slots.cell(0, 0), '0');
  const solve = (input: KitResult) => solverKitResult('minesweeper', grid, problem, input);
  const dots = [mark(3, 1, 'dot'), mark(1, 3, 'dot'), mark(3, 3, 'dot')];
  const white = result(...dots);
  const answer = solve(white);
  expect(answer.status).toBe('solved');
  const marks = Object.values(answer.answer!.surfaces);
  expect(marks.map(m => m.cellId)).toEqual([slots.cell(0, 1), slots.cell(1, 0), slots.cell(1, 1)]);
  expect(marks.every(m => m.displayMode === 'dot')).toBe(true);
  expect(solve({ ...white, answerKind: 'example', solutions: '2+' })).toEqual({
    success: false, status: 'multiple', solutionCount: 2, time: 10,
  });
  for (const wrong of [mark(1, 1, 'filledCircle'), mark(3, 1, 'filledCircle'), dots[0], mark(5, 1, 'dot')])
    expect(() => solve(result(...dots, wrong))).toThrow(InvalidSolverOutput);
  problem.numbers.a.value = '1';
  const black = mark(3, 1, 'filledCircle');
  expect(solve(result(black, ...dots.slice(1))).status).toBe('solved');
  expect(() => solve(result(black, ...dots))).toThrow(InvalidSolverOutput);
  expect(() => solve(white)).toThrow(InvalidSolverOutput);
});

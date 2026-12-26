import { expect, it, vi } from 'vitest';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { runDataDrivenValidation } from '../constraints/validators';
import { createRuleSession } from '../rule-kit/session';
import { solverRegistry } from '../solver';
import { solveBuiltIn } from '../solver/kernel';
import { builtInSolvers } from '../solver/solverKit';
import { workerBoard } from '../solver/workerBoard';
import { parsePuzzlinkUrl } from '../utils/penpaCompat';

it.each(builtInSolvers)('uses embedded WASM for the %s registry example without a network request', async pid => {
  const schema = constraintCatalog.getSchema(pid)!;
  const state = createRuleSession(schema, true).store.getState();
  const view = workerBoard(state);
  const adapter = solverRegistry.get(pid)!;
  const network = vi.fn(() => { throw new Error('No network'); });
  vi.stubGlobal('fetch', network);
  try {
    const result = view.result(await adapter.solve(view.grid, view.problem));
    expect(result.status, result.error).toBe('solved');
    expect(result.solutionCount).toBe(1);
    const puzzle = { problem: state.puzzle.problem, answer: result.answer! };
    const check = runDataDrivenValidation(puzzle, state.grid, schema, {}, state.topology,
      state.useTopology ? 'topology' : 'grid');
    expect(check, pid).toMatchObject({ complete: true, errors: [] });
    expect(network).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it('distinguishes an exact count from a search limit and rejects an unknown target', async () => {
  const { grid, state } = parsePuzzlinkUrl('https://puzz.link/p?nurikabe/3/3/1j4i')!;
  const adapter = solverRegistry.get('nurikabe')!;
  const limit = solveBuiltIn('nurikabe', grid, state.problem, 1);
  expect(limit.status).toBe('timeout');
  expect(limit.answer).toBeUndefined();
  expect(await adapter.checkUniqueness!(grid, state.problem)).toBe(2);
  const result = await adapter.solve(grid, state.problem);
  expect(result.status).toBe('multiple');
  expect(result.answer).toBeUndefined();
  expect(result.partialAnswer!.surfaces).toMatchObject(limit.partialAnswer!.surfaces);
  Object.values(state.problem.numbers)[0].cellId = 'cell-3-3';
  expect((await adapter.solve(grid, state.problem)).status).toBe('error');
  await expect(adapter.checkUniqueness!(grid, state.problem)).rejects.toThrow();
});

it('rejects incomplete Grid projections and ambiguous clues without substituting an empty board', () => {
  const { grid, state } = parsePuzzlinkUrl('https://puzz.link/p?nurikabe/3/3/1g1i1g1')!;
  const clue = Object.values(state.problem.numbers)[0];
  expect(solveBuiltIn('nurikabe', { ...grid, voidCells: [clue.cellId] }, state.problem).status).toBe('error');
  state.problem.numbers.extra = { ...clue, id: 'extra' };
  expect(solveBuiltIn('nurikabe', grid, state.problem).status).toBe('error');
});


it('rejects misplaced and unsupported givens before solving', () => {
  const { grid, state } = parsePuzzlinkUrl('https://puzz.link/p?nurikabe/3/3/1g1i1g1')!;
  const { problem } = state;
  const clue = Object.values(problem.numbers)[0];
  expect(solveBuiltIn('mashu', grid, problem).status).toBe('error');
  expect(solveBuiltIn('nurikabe', grid, { ...problem, rowClues: { bad: { row: 0, values: [2] } } }).status).toBe('error');
  clue.position = 'corner';
  expect(solveBuiltIn('nurikabe', grid, problem).status).toBe('error');
  clue.position = 'center';
  clue.layer = 'answer';
  expect(solveBuiltIn('nurikabe', grid, problem).status).toBe('error');
});

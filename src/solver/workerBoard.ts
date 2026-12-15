import { sameSolverInput } from '../store/slices/solverSlice';
import type { SolveResult } from './types';
import { createEmptyElements } from '../store/slices/elements/state';
import type { PuzzleStore } from '../store/slices/types';
import type { PuzzleElements } from '../types';
import { projectBoardReferences } from '../utils/referenceModeMigration';

type Board = Pick<PuzzleStore, 'currentSchemaId' | 'grid' | 'puzzle' | 'topology' | 'useTopology'>;

/** puzz.link and both solver workers consume Grid references. Never pass raw
 * Topology keys to those readers or retain a conversion across board edits. */
export function workerBoard(source: Board) {
  const { useTopology, topology } = source;
  const input = { grid: source.grid, topology, useTopology,
    puzzle: { problem: source.puzzle.problem, answer: createEmptyElements() } };
  const { grid, puzzle } = useTopology ? projectBoardReferences(input, false) : input;
  const problem = puzzle.problem;
  const restore = (answer: PuzzleElements) => useTopology
    ? projectBoardReferences({ grid, topology, useTopology: false,
      puzzle: { problem: createEmptyElements(), answer } }, true).puzzle.answer
    : answer;
  return {
    grid, problem,
    matches: (current: Board) => sameSolverInput(source, current),
    result: (result: SolveResult): SolveResult => ({
      ...result,
      ...(result.answer && { answer: restore(result.answer) }),
      ...(result.partialAnswer && { partialAnswer: restore(result.partialAnswer) }),
    }),
  };
}

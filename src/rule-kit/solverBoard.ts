import { gridRooms, needsRoomMap } from '../constraints/helpers/roomPartition';
import type { SolveResult } from '../solver/types';
import { createEmptyElements } from '../store/slices/elements/state';
import type { PuzzleStore } from '../store/slices/types';
import type { PuzzleElements } from '../types';
import { projectBoardReferences } from '../utils/referenceModeMigration';

type Board = Pick<PuzzleStore, 'currentSchemaId' | 'grid' | 'puzzle' | 'topology' | 'useTopology'>;

/** puzz.link and both solver workers consume Grid references. Never pass raw
 * Topology keys to those readers or retain a conversion across board edits. */
export function solverBoard(source: Board) {
  const { useTopology, topology, currentSchemaId } = source;
  const input = { grid: source.grid, topology, useTopology,
    puzzle: { problem: source.puzzle.problem, answer: createEmptyElements() } };
  const { grid, puzzle } = useTopology ? projectBoardReferences(input, false) : input;
  let problem = puzzle.problem;
  if (needsRoomMap(currentSchemaId)) {
    const rooms = gridRooms(grid, puzzle);
    if (!rooms) throw new Error('Unresolved room boundary');
    problem = { ...problem, roomMap: rooms.roomMap };
  }
  const restore = (answer: PuzzleElements) => useTopology
    ? projectBoardReferences({ grid, topology, useTopology: false,
      puzzle: { problem: createEmptyElements(), answer } }, true).puzzle.answer
    : answer;
  return {
    grid, problem,
    matches: (current: Board) => current.currentSchemaId === currentSchemaId &&
      source.grid === current.grid && source.puzzle.problem === current.puzzle.problem &&
      current.useTopology === useTopology && (!useTopology || current.topology === topology),
    result: (result: SolveResult): SolveResult => ({
      ...result,
      ...(result.answer && { answer: restore(result.answer) }),
      ...(result.partialAnswer && { partialAnswer: restore(result.partialAnswer) }),
    }),
  };
}

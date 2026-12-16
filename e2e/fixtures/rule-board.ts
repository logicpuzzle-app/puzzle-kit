import opaque from './slitherlink-opaque-board.json' with { type: 'json' };
import { roomBranches } from './room-branches';

// Keep the fixture's opaque board, including a key shared across kinds.
// The edited puzzle has a single room, unlike the installed example.
export function ruleBoardFile() {
  const { problem, answer } = structuredClone(opaque.state);
  problem.numbers.n0.value = '1';
  const clue = problem.numbers.n0;
  return {
    format: 'puzzle-kit/rule-board', version: 1, mode: 'play',
    constraints: [...roomBranches().records[0].solver.constraints].reverse(),
    branch: { condition: 'adjacent-knight', number: 2 },
    board: {
      ...structuredClone(opaque),
      grid: { ...opaque.grid, gridStyle: 'normal', frameStyle: 'normal' },
      constraintSettings: { ...opaque.constraintSettings, currentSchemaId: null, showConstraintLayer: false },
      state: {
        problem,
        answer: { ...answer, lines: {}, numbers: {
          entry: { ...clue, id: 'entry', cellId: 'cell-0-0', value: '2', color: '#003399' },
        } },
      },
    },
  };
}

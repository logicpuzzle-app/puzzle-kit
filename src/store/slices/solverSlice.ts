/**
 * Solver Mode Slice
 *
 * Manages solver mode state:
 * - Whether solver mode is active
 * - Solver result data (solution answer)
 * - Time taken to solve
 * - Error messages
 * - Solver backend type (solver-kit, cspuz, or an installed rule program)
 */

import type { SliceCreator, PuzzleStore } from './types';
import type { PuzzleElements } from '../../types';
import type { SolveResult, SolverStatus } from '../../solver/types';

/** Solver backend type */
export type SolverBackend = 'solver-kit' | 'cspuz' | 'rule-engine' | 'rule-tapa';

export interface SolverSlice {
  /** Current solver backend */
  solverBackend: SolverBackend;
  isExtendedSolve: boolean;
  /** Whether solver mode is active */
  isSolverMode: boolean;
  /** Whether solver is currently running */
  isSolving: boolean;
  /** Unique only for the lifetime of this request, never serialized. */
  solverRequest: symbol | null;
  /** Solver result - the solution displayed in solver layer */
  solverResult: PuzzleElements | null;
  /** Partial result when solver times out or puzzle is unsolvable */
  partialResult: PuzzleElements | null;
  /** Whether the result is partial (for different rendering style) */
  isPartialResult: boolean;
  /** Solver status code (solved, multiple, timeout, unsolvable, error) */
  solverStatus: SolverStatus | null;
  /** Time taken to solve (ms) */
  solverTime: number | null;
  /** Error message from solver */
  solverError: string | null;
  solverErrorCode: SolveResult['errorCode'] | null;

  /** Set solver backend */
  setSolverBackend: (backend: SolverBackend) => void;
  /** Enter solver mode with a result */
  enterSolverMode: (result: SolveResult) => void;
  /** Exit solver mode */
  exitSolverMode: () => void;
  /** Set solving state */
  setSolving: (solving: boolean, extended?: boolean) => void;
  /** Set solver error */
  setSolverError: (error: string | null) => void;
  /** Cancel solver execution */
  cancelSolver: () => void;
}

const clearSolver = {
  solverRequest: null,
  isExtendedSolve: false,
  isSolverMode: false,
  isSolving: false,
  solverResult: null,
  partialResult: null,
  isPartialResult: false,
  solverStatus: null,
  solverTime: null,
  solverError: null,
  solverErrorCode: null,
};

type Input = Pick<PuzzleStore, 'currentSchemaId' | 'grid' | 'puzzle' | 'useTopology' | 'topology'>;
export function sameSolverInput(before: Input, after: Input): boolean {
  return before.currentSchemaId === after.currentSchemaId && before.grid === after.grid &&
    before.puzzle.problem === after.puzzle.problem && before.useTopology === after.useTopology &&
    (!before.useTopology || before.topology === after.topology);
}

/** Include public imports and history replay. Answer-only changes are safe. */
export function syncSolverInput(state: PuzzleStore, patch: Partial<PuzzleStore>): Partial<PuzzleStore> {
  if (!(state.isSolving || state.isSolverMode || state.solverStatus || state.solverError)) return patch;
  return sameSolverInput(state, { ...state, ...patch }) ? patch : { ...patch, ...clearSolver };
}

export const createSolverSlice: SliceCreator<SolverSlice> = (set) => ({
  solverBackend: 'solver-kit',
  ...clearSolver,

  setSolverBackend: (backend: SolverBackend) =>
    set({ solverBackend: backend }),

  enterSolverMode: (result: SolveResult) => {
    const full = result.success && result.answer;
    const answer = full || result.partialAnswer || null;
    set({
      ...clearSolver,
      isSolverMode: !!answer,
      solverResult: answer,
      isPartialResult: !full && !!answer,
      partialResult: full ? null : answer,
      solverStatus: result.status ?? (full ? 'solved' : 'error'),
      solverTime: result.time ?? null,
      solverError: full ? null : result.error ?? null,
      solverErrorCode: full ? null : result.errorCode ?? null,
    });
  },

  exitSolverMode: () => set(clearSolver),

  setSolving: (solving: boolean, extended = false) =>
    set(solving ? { ...clearSolver, isSolving: true, isExtendedSolve: extended, solverRequest: Symbol('solve') }
      : { isSolving: false, isExtendedSolve: false, solverRequest: null }),

  setSolverError: (error: string | null) =>
    set({ solverError: error, solverErrorCode: null }),

  cancelSolver: () => set(clearSolver),
});

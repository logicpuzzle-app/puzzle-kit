import { IncompleteRoomBoundary, RoomDigitOverflow } from './rooms';
import { createContext, useCallback, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { StoreApi } from 'zustand';
import { usePuzzleStore, usePuzzleStoreApi } from '../store/puzzleStoreContext';
import type { PuzzleStore } from '../store/slices/types';
import { cspuzWorkerManager, CspuzSolverCancelledError, solverWorkerManager, SolverCancelledError } from '../solver';
import type { SolveAttempt } from '../solver/workerManager';
import { puzzleKitHost } from './host';
import { selectRuleSolver } from './bindings';
import { runtimeFamily, type InstalledProgram } from './runtime';
import { solveProgram } from './worker';
import { InvalidSolution } from './programResult';
import { solverBoard } from './solverBoard';

type ActiveProgram = { schemaId: string | null; program: InstalledProgram };
export const RuleSolverContext = createContext<ActiveProgram | null>(null);

function selection(schema: string | null, active: ActiveProgram | null) {
  if (active?.schemaId === null && schema !== null)
    return { provider: undefined, program: undefined, backend: null };
  const provider = puzzleKitHost.catalog.getProvider(schema);
  const program = active && active.schemaId === schema ? active.program : undefined;
  const backend = program && runtimeFamily(program.constraints) === 'tapa' ? 'rule-tapa' as const :
    selectRuleSolver(provider ?? null, puzzleKitHost.solvers, !!program);
  return { backend, provider, program };
}

export function cancelBoardSolve(state: PuzzleStore) {
  // Each request has its own AbortSignal, including queued SDK calls.
  state.cancelSolver();
}

/** The ribbon and compact editor must use identical projection and invalidation. */
export async function runBoardSolve(store: StoreApi<PuzzleStore>, active: ActiveProgram | null,
  panel = false, t?: TFunction, attempt: SolveAttempt = 'standard') {
  const state = store.getState();
  if (state.isSolving) return;
  const { backend, provider, program } = selection(state.currentSchemaId, active);
  if (!backend || (!program && !provider)) return;
  // A timeout is tied to the current input. An edit, dismissal or new
  // request clears it. Recheck here in case the displayed action is stale.
  const extended = attempt === 'extended';
  if (extended && (program || backend !== 'solver-kit' || state.solverBackend !== backend ||
      state.solverStatus !== 'timeout')) return;
  if (panel) state.setPropertiesPanelOpen(true);
  state.setSolverBackend(backend);
  state.setSolving(true, extended);
  const request = store.getState().solverRequest;
  if (!request) return;
  const controller = new AbortController();
  const unsubscribe = store.subscribe(current => {
    if (current.solverRequest !== request) controller.abort();
  });
  try {
    const view = solverBoard(store.getState(), program);
    const result = program
      ? await solveProgram(program, view.grid, view.problem, controller.signal)
      : await (backend === 'solver-kit' ? solverWorkerManager : cspuzWorkerManager)
        .solve(provider!, view.grid, view.problem, controller.signal, attempt);
    const current = store.getState();
    if (current.solverRequest !== request) return;
    if (!view.matches(current)) return current.cancelSolver();
    const localized = t && result.errorCode
      ? { ...result, error: t(`solver.${result.errorCode}`) } : result;
    current.enterSolverMode(view.result(localized));
  } catch (error) {
    const current = store.getState();
    if (current.solverRequest !== request) return;
    if (error instanceof SolverCancelledError || error instanceof CspuzSolverCancelledError) {
      current.cancelSolver();
      return;
    }
    const message = t && error instanceof InvalidSolution ? t('solver.invalidSolution') :
      t && error instanceof IncompleteRoomBoundary ? t('ruleDb.incompleteBorder') :
      t && error instanceof RoomDigitOverflow ? t(error.messageKey, error.values) :
      error instanceof Error ? error.message : String(error);
    current.enterSolverMode({ success: false, status: 'error', error: message });
    return message;
  } finally {
    unsubscribe();
  }
}

export function useBoardSolver(panel = false, onError?: (message: string) => void) {
  const { t } = useTranslation();
  const active = useContext(RuleSolverContext);
  const store = usePuzzleStoreApi();
  const schema = usePuzzleStore(state => state.currentSchemaId);
  const { provider, backend, program } = selection(schema, active);
  const run = useCallback(async (attempt: SolveAttempt) => {
    const message = await runBoardSolve(store, active, panel, t, attempt);
    if (message !== undefined) onError?.(message || t('solver.failed'));
  }, [active, onError, panel, store, t]);
  const handleSolve = useCallback(() => run('standard'), [run]);
  const retry = useCallback(() => run('extended'), [run]);
  const handleCancelSolver = useCallback(() => cancelBoardSolve(store.getState()), [store]);
  return { handleSolve, handleCancelSolver, hasSolver: !!backend, provider,
    handleRetrySolver: backend === 'solver-kit' && !program ? retry : undefined };
}

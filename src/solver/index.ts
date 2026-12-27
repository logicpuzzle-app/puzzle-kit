/**
 * Solver Module
 *
 * Provides puzzle solving functionality via solver-kit and cspuz integration
 */

// Types
export type { SolverAdapter, SolveResult, SolverRegistry } from './types';

// Registry of asynchronous solver-kit adapters
export { solverRegistry } from './registry';

// WebWorker manager (for background solver execution with solver-kit)
export { solverWorkerManager, SolverCancelledError } from './workerManager';

// Compatibility entry point for applications using the previous worker API
export { cspuzWorkerManager, CspuzSolverCancelledError } from './cspuzWorkerManager';

// Adapters (importing this auto-registers all adapters)
import './adapters/index';

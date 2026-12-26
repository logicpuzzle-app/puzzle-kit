/**
 * Solver Module
 *
 * Provides puzzle solving functionality via the built-in Rust and cspuz WebAssembly modules
 */

// Types
export type { SolverAdapter, SolveResult, SolverRegistry } from './types';

// Registry (for synchronous solver access)
export { solverRegistry } from './registry';

// WebWorker manager (for background solver execution with the built-in engine)
export { solverWorkerManager, SolverCancelledError } from './workerManager';

// Cspuz WebWorker manager (for background solver execution with cspuz/enigma_csp)
export { cspuzWorkerManager, CspuzSolverCancelledError } from './cspuzWorkerManager';

// Adapters (importing this auto-registers all adapters)
import './adapters/index';

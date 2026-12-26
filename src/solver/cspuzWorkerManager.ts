import { SolverWorkerManager, SolverCancelledError } from './workerManager';

export class CspuzSolverCancelledError extends SolverCancelledError {
  constructor(message = 'Cspuz solver cancelled') {
    super(message);
    this.name = 'CspuzSolverCancelledError';
  }
}

/** Existing library entry point. The SDK owns the choice of WASM engine. */
export const cspuzWorkerManager = new SolverWorkerManager([
  'nurikabe', 'slither', 'mashu', 'yajilin', 'heyawake', 'lightup', 'ayeheya',
  'akichi', 'lits', 'norinori', 'cbanana', 'nurimisaki', 'simpleloop', 'nanro',
], CspuzSolverCancelledError, 'cspuz-solve-');

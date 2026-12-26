// The backend identifier is part of the stored UI and adapter contract.
// The actual solvers are built into the same Rust module as validation.
export const solverKitAvailable = typeof WebAssembly !== 'undefined';
export const builtInSolvers = ['slither', 'mashu', 'yajilin', 'heyawake', 'nurikabe', 'nurimisaki'] as const;
export type BuiltIn = typeof builtInSolvers[number];

export function hasBuiltInSolver(pid: string): pid is BuiltIn {
  return solverKitAvailable && builtInSolvers.some(id => id === pid);
}

import { solverRegistry } from '../registry';
import { solverWorkerManager } from '../workerManager';

for (const pid of solverWorkerManager.getSupportedTypes()) {
  solverRegistry.register({
    pid,
    solve: (grid, problem) => solverWorkerManager.solve(pid, grid, problem),
  });
}

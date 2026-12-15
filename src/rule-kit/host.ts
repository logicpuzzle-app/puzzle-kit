import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { getCheckFunction } from '../constraints/validators';
import { cspuzWorkerManager, solverWorkerManager } from '../solver';
import type { RuleHost } from './bindings';

export const puzzleKitHost = {
  catalog: constraintCatalog,
  hasCheck: (name: string) => !!getCheckFunction(name),
  solvers: { cspuz: cspuzWorkerManager, solverKit: solverWorkerManager },
} satisfies RuleHost;

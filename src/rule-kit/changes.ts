import type { RuleBinding } from './bindings.js';

export interface RuleKitChange {
  kind: 'fixedShade' | 'arrowVoid' | 'regions' | 'sudokuVoid' | 'outsideSum' | 'solver' | 'register';
  pid: string;
  tool?: string;
  areas: ('editor' | 'player' | 'validation' | 'solver' | 'catalog')[];
}

// These schemas are exported by the project but have no built-in entry in
// ConstraintCatalog. Do not register them or select a solver by similarity.
const unregistered: [string, string | null, string][] = [
  ['rule-0010', 'hitori', 'hitori'],
  ['rule-0017', 'hashiwokakero', 'hashikake'],
  ['rule-0018', 'shikaku', 'shikaku'],
  ['rule-0023', 'fillomino', 'fillomino'],
  ['rule-0026', null, 'tapa'],
  ['rule-0162', 'nonogram', 'nonogram'],
];

const inputDifferences: RuleKitChange[] = [
  { pid: 'nurikabe', tool: 'sea', kind: 'fixedShade', areas: ['editor', 'player', 'validation', 'solver'] },
  { pid: 'yajilin', tool: 'unused', kind: 'arrowVoid', areas: ['editor', 'player', 'validation', 'solver'] },
  { pid: 'sudoku', tool: 'region', kind: 'regions', areas: ['editor', 'validation', 'solver'] },
  { pid: 'sudoku', tool: 'unused', kind: 'sudokuVoid', areas: ['editor', 'player', 'validation', 'solver'] },
  { pid: 'kakuro', tool: 'outside-sum', kind: 'outsideSum', areas: ['editor', 'player', 'validation', 'solver'] },
];

/** Known gaps for reviewed presets. An empty list does not imply that an
 * unmapped genre works. Keep the general backlog of ports separate. */
export function ruleKitChanges(recordId: string, genre: string | null, binding: RuleBinding | null): RuleKitChange[] {
  if (!binding) {
    const pending = unregistered.find(([record, id]) => record === recordId && id === (genre === 'custom' ? null : genre));
    return pending ? [{ kind: 'register', pid: pending[2], areas: ['catalog', 'editor', 'player', 'validation'] }] : [];
  }
  const pid = binding.schema.pid;
  const changes = inputDifferences.filter(change => change.pid === pid)
    .map(change => ({ ...change, areas: [...change.areas] }));
  if (binding.solverChecked && !binding.solver) changes.push({ kind: 'solver', pid, areas: ['solver'] });
  return changes;
}

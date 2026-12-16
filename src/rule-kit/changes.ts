import { expectedMapping, knownClueTools, type RuleBinding } from './bindings.js';
import type { RuleDocument } from './catalog.js';

export interface RuleKitChange {
  kind: 'tool' | 'binding' | 'program' | 'validation' | 'solver' | 'manual';
  /** Only set for a known Kit schema. Never derive a pid from a document key. */
  pid?: string;
  tool?: string;
  checks?: string[];
  areas: ('editor' | 'player' | 'validation' | 'solver' | 'catalog')[];
}

const tools = knownClueTools();
function missingTool(tool: string, pid?: string): RuleKitChange {
  return { kind: 'tool', tool, pid, areas: ['editor', 'player'] };
}

/** Report the current installation. A program can be fully usable in the
 * embedded workspace while still having no equivalent built-in palette.
 * A text-only record provides no evidence of which individual tools it needs. */
export function ruleKitChanges(recordId: string, genre: string | null, binding: RuleBinding | null,
  doc?: RuleDocument, installed = false): RuleKitChange[] {
  if (!binding) {
    const pid = expectedMapping(recordId, genre);
    if (!installed && !doc?.solver && !pid) return doc ? [
      { kind: 'manual', areas: ['catalog', 'validation', 'solver'] },
    ] : [];
    const missing = [...new Set(doc?.editor?.tools)].filter(tool => !tools.has(tool));
    return [
      { kind: installed ? 'program' : 'binding', pid, areas: ['catalog', 'editor', 'player', 'validation'] },
      ...missing.map(tool => missingTool(tool, pid)),
    ];
  }
  const pid = binding.schema.pid;
  const changes = binding.tools.filter(entry => !entry.targets.length).map(entry => missingTool(entry.tool, pid));
  const checks = [...new Set(binding.constraints.flatMap(item => item.missingChecks ?? []))];
  if (checks.length) changes.push({ kind: 'validation', pid, checks, areas: ['validation'] });
  if (binding.solverChecked && !binding.solver) changes.push({ kind: 'solver', pid, areas: ['solver'] });
  return changes;
}

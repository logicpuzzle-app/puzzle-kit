import type { DrawingHint } from '../lib/rule-kit';
import { nativeLayer } from '../rule-kit/nativeProgram';
import type { RuleRow } from './database';

export type CoverageKind = 'layout' | 'inputs' | 'layers' | 'mapping' | DrawingHint['writes'] | 'unspecified';
export interface CoverageItem {
  kind: CoverageKind;
  values: string[];
}

/** A program can appear in several filters, but only once per filter.
 * These are questions for the Kit integration, not executable bindings. */
export function coverageOf(row: RuleRow): CoverageItem[] {
  if (row.changes.some(change => change.kind === 'manual'))
    return [{ kind: row.doc?.record?.drawing?.writes ?? 'unspecified', values: [] }];
  const { program } = row;
  if (!program || !row.changes.some(change => change.kind === 'program')) return [];
  const items: CoverageItem[] = [];
  if (program.editorTopology) items.push({ kind: 'layout', values: [program.editorTopology] });
  const inputs = row.changes.flatMap(change => change.kind === 'tool' && change.tool ? [change.tool] : []);
  if (inputs.length) items.push({ kind: 'inputs', values: inputs });
  const outputs = program.constraints.flatMap(c => c.type === 'output' ? [c.layer] : []);
  if (outputs.length > 1 || outputs.some(layer => !nativeLayer(layer)))
    items.push({ kind: 'layers', values: outputs });
  if (!items.length) items.push({ kind: 'mapping',
    values: program.constraints.flatMap(c => c.type === 'relation' ? [c.operator] : []) });
  return items;
}

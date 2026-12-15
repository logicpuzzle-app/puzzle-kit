import { describe, expect, it } from 'vitest';
import {
  combineRuleRuntimes, joinSets, readRuleRuntime, runtimePathFor, runtimeFamily, workbenchFor,
  type Constraint,
} from '../lib/rule-kit';
import { puzzleKitHost } from '../rule-kit/host';
import { attachRuntime, filters, localPresets } from '../rules/database';

const base: Constraint[] = [{ type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' }];
const shape = (grid: string): Constraint => ({ type: 'rule', rule: { type: 'tapaBoard', grid } });
const cs = [...base, shape('hex')];

function manifest(family: 'engine' | 'tapa', id: string, constraints: Constraint[]) {
  return {
    family, format: 'puzzle-engine/rule-kit', version: 1, examples: 3,
    collection: [{ id, no: 1, author: 'A', category: 'shape' }],
    records: [{
      id, name: 'Sample', source: 'native', ja: ['マスを塗ります。'], en: ['Shade cells.'],
      solver: { genre: id, constraints }, player: { layers: ['shade'] }, editor: { tools: [] },
      examples: { base: 3, variants: 0 },
    }],
  };
}

describe('local constraint providers', () => {
  it('uses the board representation for dispatch, independent of the label and order', () => {
    const first = readRuleRuntime(manifest('engine', 'sample', base), puzzleKitHost);
    const second = readRuleRuntime(manifest('tapa', 'unrelated-label', cs), puzzleKitHost, 'tapa');
    const runtime = combineRuleRuntimes([first, second], puzzleKitHost);
    expect(runtime.index.resolve([...cs].reverse())?.collection?.no).toBe(1);
    expect(runtimePathFor(cs)).toBe('/rule-tapa/kit/index.html');
    expect(runtimeFamily(base)).toBe('engine');
    const view = attachRuntime(localPresets(), runtime);
    expect(view.rows.filter(filters.tapa).map(row => row.id)).toEqual(['unrelated-label']);
    expect(() => joinSets({ name: 'A', constraints: cs }, { name: 'B', constraints: [...base, shape('square')] }))
      .toThrow(/Incompatible/);
  });

  it('rejects crossed manifests, duplicate sets, and a frame for another provider', () => {
    const input = manifest('tapa', 'test', cs);
    expect(() => readRuleRuntime(input, puzzleKitHost)).toThrow(/family/);
    expect(() => readRuleRuntime(manifest('tapa', 'other', base), puzzleKitHost, 'tapa')).toThrow(/provider/);
    const part = readRuleRuntime(input, puzzleKitHost, 'tapa');
    expect(() => combineRuleRuntimes([part, part], puzzleKitHost)).toThrow(/runtime.key/);
    const frame = { contentWindow: { location: { origin: location.origin, pathname: runtimePathFor(cs) },
      ruleKit: { version: 1 } } } as unknown as HTMLIFrameElement;
    expect(workbenchFor(frame, cs).version).toBe(1);
    expect(() => workbenchFor(frame, base)).toThrow();
  });
});

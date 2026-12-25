import { expect, it } from 'vitest';
import pack from '../../e2e/fixtures/shading-set.json';
import previous from '../../e2e/fixtures/saved-relation.json';
import { puzzleKitHost } from '../rule-kit/host';
import { readRuleRuntime } from '../rule-kit/runtime';
import { attachRuntime, importRows } from '../rules/database';
import { coverageOf } from '../rules/ruleCoverage';

function record(tools: string[], layers: string[], topology?: unknown) {
  return {
    ...previous, editor: { tools, profile: { topology } }, player: { layers },
    constraintRefs: undefined, examples: pack.records[0].examples,
    solver: { ...previous.solver, constraints: [
      ...tools.map(tool => ({ type: 'tool', tool })),
      ...layers.map(layer => ({ type: 'output', layer })),
      { type: 'relation', operator: 'test::Profile' },
    ] },
  };
}

function loaded(installed: unknown, file = installed) {
  const runtime = readRuleRuntime({ ...pack, records: [installed] }, puzzleKitHost);
  return attachRuntime({ source: 'file', rows: importRows(file) }, runtime).rows[0];
}

it('counts a layout, unmapped tools and multiple answer layers independently from one installation', () => {
  const row = loaded(record(['special-a', 'special-b'], ['value', 'border'], 'octo'));
  expect(row.binding).toBeNull();
  expect(row.board).toBeUndefined();
  expect(coverageOf(row)).toEqual([
    { kind: 'layout', values: ['octo'] },
    { kind: 'inputs', values: ['special-a', 'special-b'] },
    { kind: 'layers', values: ['value', 'border'] },
  ]);
  expect(coverageOf(loaded(record(['region'], ['triangleShade'])))).toEqual([
    { kind: 'layers', values: ['triangleShade'] },
  ]);
});

it('keeps diagnostic hints out of matching and ignores a profile supplied by an imported file', () => {
  const open = (topology?: unknown) => loaded(record(['region'], ['shade'], topology), {
    ...record(['region'], ['shade'], 'pairs'), name: 'Different name',
  });
  const row = open();
  expect(coverageOf(row)).toEqual([{ kind: 'mapping', values: ['test::Profile'] }]);
  expect(coverageOf(open({ name: 'octo' }))).toEqual(coverageOf(row));
  const known = open('vertex');
  expect(coverageOf(known)).toEqual([{ kind: 'layout', values: ['vertex'] }]);
  expect(known.program?.constraints).toEqual(row.program?.constraints);
  expect(known.board).toBeUndefined();
  expect(coverageOf(importRows(record(['region'], ['shade'], 'octo'))[0])).toEqual([]);
  expect(coverageOf(loaded(pack.records[0]))).toEqual([]);
});

it('groups text-only entries by the stated drawing format without inferring a solver or missing tools', () => {
  const manual = (drawing?: unknown) => importRows({
    id: null, recordId: 'rule-9999', source: 'database', ja: [], en: ['Draw lines.'],
    editor: null, player: null, solver: null,
    record: { id: 'rule-9999', name: 'Lines', source: 'puzsq-rules', schemaVersion: '0.7.0',
      ja: null, en: 'Draw lines.', corpusHash: 'a'.repeat(64), fetchedAt: '2026-01-01T00:00:00Z', drawing },
  })[0];
  expect(coverageOf(manual())).toEqual([{ kind: 'unspecified', values: [] }]);
  const row = manual({ writes: 'lines', targets: ['edge'] });
  expect(coverageOf(row)).toEqual([{ kind: 'lines', values: [] }]);
  expect(row.changes.map(change => change.kind)).toEqual(['manual']);
  expect(row.program).toBeUndefined();
});

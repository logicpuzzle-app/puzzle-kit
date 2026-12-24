import { expect, it } from 'vitest';
import current from '../../e2e/fixtures/shading-set.json';
import previous from '../../e2e/fixtures/saved-relation.json';
import { combineRuleRuntimes, readRuleRuntime } from '../rule-kit/runtime';
import { constraintSetKey, readConstraints, type Constraint } from '../rule-kit/sets';
import { puzzleKitHost } from '../rule-kit/host';
import { attachRuntime, importRows } from '../rules/database';

const legacyOperator = 'example::CountAround';
const [source] = current.records;
const registered = { ...source, legacyOperator };
const old = readConstraints(previous.solver.constraints);
const installed = (row: unknown = registered) => readRuleRuntime({ ...current, records: [row] }, puzzleKitHost);
const open = (data: unknown, runtime = installed()) =>
  attachRuntime({ source: 'file', rows: importRows(data) }, runtime).rows[0];

it('offers the old program while keeping a single entry, example count and current board', () => {
  const pack = installed();
  const runtime = combineRuleRuntimes([pack, installed({ ...previous, examples: source.examples,
    solver: { ...previous.solver, constraints: old.map(c => c.type === 'relation' ? { ...c, operator: 'other' } : c) } })], puzzleKitHost);
  const [canonical] = runtime.programs;
  expect(pack.programs).toHaveLength(1);
  expect(runtime.programs).toHaveLength(2);
  expect(runtime.index.resolve([...old].reverse())).toBe(canonical);
  expect(runtime.index.resolve([...canonical.constraints].reverse())).toBe(canonical);
  const latest = open(source, runtime);
  expect(latest.board?.sample).toEqual(source.boardSample);
  const imported = open({ ...previous, name: 'Renamed', recordId: 'rule-9999',
    boardSample: { h: 1, w: 1, cells: [9] }, examples: { base: 42, variants: 2 } }, runtime);
  expect(imported.doc?.constraintRefs).toEqual(previous.constraintRefs);
  expect(imported.doc?.solver?.constraints).toEqual(old);
  expect(imported.doc?.name).toBe('Renamed');
  expect(imported.doc?.examples).toEqual(source.examples);
  expect(imported.program?.examples).toEqual(source.examples);
  expect(constraintSetKey(imported.program!.constraints)).toEqual(constraintSetKey(old));
  expect(imported.program?.constraints).toBe(canonical.previous?.constraints);
  expect(imported.board).toBeUndefined();
  expect(imported.binding).toBeNull();
  expect(imported.changes.map(c => c.kind)).toEqual(['program']);
  expect(canonical.board?.sample).toEqual(source.boardSample);
});

it('requires an exact set declared by the installation and ignores registration attempts in files', () => {
  expect(open({ ...previous, legacyOperator }, installed(source)).program).toBeUndefined();
  const fake = { ...previous, id: source.id, recordId: source.recordId, name: source.name,
    solver: { genre: source.id, constraints: old.map(c =>
      c.type === 'relation' ? { ...c, operator: legacyOperator.toLowerCase() } : c) } };
  expect(open(fake).program).toBeUndefined();
  const index = installed().index;
  const alternatives: Constraint[][] = [
    old.filter(c => c.type !== 'tool' || c.tool !== 'question'),
    old.map(c => c.type === 'output' ? { ...c, layer: 'line' } : c),
    [...old, { type: 'count', layer: 'shade', min: 1, max: 2 }],
    [...old, { type: 'relation', operator: 'example::Extra' }],
  ];
  for (const other of alternatives) expect(index.resolve(other)).toBeUndefined();
  expect(open({ ...previous, puzzleSpecific: true }).program).toBeUndefined();
});

it('refuses malformed declarations, an active operator and two owners of a previous operator', () => {
  for (const operator of [null, '', 'bad name', legacyOperator + ' ', {}, 12]) {
    expect(() => installed({ ...source, legacyOperator: operator })).toThrow();
  }
  const native = { ...previous, examples: source.examples };
  expect(() => installed({ ...native, legacyOperator })).toThrow(/legacyOperator/);
  expect(() => combineRuleRuntimes([installed(native), installed()], puzzleKitHost)).toThrow(/legacyOperator/);
  const second = { ...registered, id: 'other-rule', recordId: 'rule-9988',
    solver: { ...source.solver, genre: 'other-rule' } };
  const closure = installed(JSON.parse(JSON.stringify(second).replaceAll('neighbor-count', 'side-count')));
  expect(() => combineRuleRuntimes([installed(), closure], puzzleKitHost)).toThrow(/legacyOperator/);
});

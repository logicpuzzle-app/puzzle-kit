import { describe, expect, it } from 'vitest';
import current from '../../e2e/fixtures/shading-set.json';
import previous from '../../e2e/fixtures/saved-relation.json';
import { puzzleKitHost } from '../rule-kit/host';
import { readRuleRuntime } from '../rule-kit/runtime';
import { attachRuntime, importRows } from '../rules/database';

const [definition] = current.records;
const runtime = readRuleRuntime(current, puzzleKitHost);
const open = (record: unknown, pack = runtime) =>
  attachRuntime({ source: 'file', rows: importRows(record) }, pack).rows[0];

function reversed() {
  const copy = structuredClone(definition);
  copy.name = 'Copy';
  copy.recordId = 'rule-9998';
  copy.solver.constraints.reverse();
  return copy;
}

const expected = [
  ['/constraints/5', '/constraints/4'],
  ['/constraints/3', '/constraints/2', '/constraints/1'],
  ['/constraints/3', '/constraints/2', '/constraints/0'],
];

describe('references to an installed constraint set in a file', () => {
  it('matches each complete member and preserves the order used in the document', () => {
    const source = reversed();
    const before = structuredClone(source);
    const row = open(source);
    expect(row.doc?.constraintRefs).toEqual({ ja: expected, en: expected });
    expect(row.doc?.solver?.constraints).toEqual(before.solver.constraints);
    expect(row.program).toBe(runtime.programs[0]);
    expect(source).toEqual(before);
    expect(runtime.programs[0].doc.constraintRefs).toEqual(definition.constraintRefs);
    expect(open(definition).doc?.constraintRefs).toEqual(definition.constraintRefs);
  });

  it('recovers missing pointers and handles member field order, repeated kinds and outputs', () => {
    const copy = reversed();
    copy.solver.constraints = copy.solver.constraints.map(c => Object.fromEntries(Object.entries(c).reverse()) as typeof c);
    const row = open({ ...copy, constraintRefs: undefined });
    expect(row.doc?.constraintRefs).toEqual({ ja: expected, en: expected });
    expect(row.doc?.itemRefs).toEqual(definition.items.map(item => item.refs));
  });

  it('keeps file references for an independently edited translation', () => {
    const copy = reversed();
    copy.en[1] = 'A different description.';
    copy.items[1].en = copy.en[1];
    copy.constraintRefs.en = [['/constraints/4'], ['/constraints/1'], ['/constraints/0']];
    expect(open(copy).doc?.constraintRefs).toEqual({ ja: expected, en: copy.constraintRefs.en });
    expect(open({ ...copy, constraintRefs: undefined }).doc?.constraintRefs).toEqual({ ja: expected });
  });

  it('does not infer an installed set from copied text or a changed rule parameter', () => {
    const changed = JSON.parse(JSON.stringify(reversed()).replaceAll('"eight"', '"orthogonal"'));
    const other = open({ ...changed, constraintRefs: undefined });
    expect(other.program).toBeUndefined();
    expect(other.doc?.constraintRefs).toBeUndefined();
  });

  it('keeps the references of a registered previous relation in its own order', () => {
    const record = { ...definition, legacyOperator: 'example::CountAround' };
    const pack = readRuleRuntime({ ...current, records: [record] }, puzzleKitHost);
    const old = structuredClone(previous);
    old.solver.constraints.reverse();
    const source = old.solver.constraints.findIndex(c => c.type === 'relation');
    const line = ['/constraints/' + source];
    const refs = { ja: old.ja.map(() => line), en: old.en.map(() => line) };
    const row = open({ ...old, constraintRefs: refs }, pack);
    expect(row.program).toBeDefined();
    expect(row.doc?.solver?.constraints).toEqual(old.solver.constraints);
    expect(row.doc?.constraintRefs).toEqual(refs);
  });

  it('still rejects duplicate members and out-of-range pointers before binding', () => {
    const copy = reversed();
    copy.solver.constraints.push(copy.solver.constraints[0]);
    expect(() => open(copy)).toThrow(/duplicate/);
    const stale = reversed();
    stale.constraintRefs.ja[0] = ['/constraints/999'];
    expect(() => open(stale)).toThrow(/constraintRefs/);
  });
});

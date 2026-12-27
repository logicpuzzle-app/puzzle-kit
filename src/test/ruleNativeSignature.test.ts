import { expect, it } from 'vitest';
import unknown from '../../e2e/fixtures/unknown-relation.json';
import { puzzleKitHost } from '../rule-kit/host';
import { readRuleRuntime } from '../rule-kit/runtime';
import { attachRuntime, importRows } from '../rules/database';

const known = {
  ...unknown, name: 'LITS', enName: 'LITS', ja: ['例。'], en: ['Example.'], constraintRefs: undefined,
  solver: { genre: unknown.id, constraints: unknown.solver.constraints.map(c =>
    c.type === 'relation' ? { ...c, operator: 'lits::Lits::Classic' } : c) },
};
const renamed = {
  ...known, id: 'another-key', recordId: undefined, name: 'Copy',
  solver: { genre: 'another-key', constraints: [...known.solver.constraints].reverse() },
};
const install = (doc: object) => readRuleRuntime({
  format: 'puzzle-engine/rule-kit', version: 1, examples: 1,
  records: [{ ...doc, examples: { base: 1, variants: 0 } }],
}, puzzleKitHost);
const open = (data: unknown, pack = install(known)) =>
  attachRuntime({ source: 'file', rows: importRows(data) }, pack).rows[0];

it('compares the full set before choosing a native board, checker or solver', () => {
  const cs = known.solver.constraints;
  const pack = install(known);
  for (const data of [
    unknown,
    { ...known, solver: { ...known.solver, constraints: [...cs, { type: 'shading', rule: { type: 'noSquare' } }] } },
    { ...known, editor: { tools: [] }, solver: { ...known.solver, constraints: cs.filter(c => c.type !== 'tool') } },
    { ...known, player: { layers: ['value'] }, solver: { ...known.solver,
      constraints: cs.map(c => c.type === 'output' ? { ...c, layer: 'value' } : c) } },
    { ...known, puzzleSpecific: true },
  ]) {
    expect(importRows(data)[0].binding).toBeNull();
    const row = open(data, pack);
    expect(row.binding).toBeNull();
    expect(row.program).toBeUndefined();
    expect(row.board).toBeUndefined();
  }
  // A new program in a bundle can supply its own runtime, but the familiar
  // record key alone cannot register a Kit adapter for another operation.
  const other = open(unknown, install(unknown));
  expect(other.program).toBeDefined();
  expect(other.binding).toBeNull();
});

it('keeps renamed and reordered sets equivalent even without an installed bundle', () => {
  const [original] = importRows(known);
  expect(original.binding?.schema.pid).toBe('lits');
  expect(original.binding?.solver).toBe('solver-kit');
  expect(importRows(renamed)[0].binding).toEqual(original.binding);
  expect(open(renamed).binding?.schema.pid).toBe('lits');
  expect(open(known, install(renamed)).binding?.schema.pid).toBe('lits');
});

it('limits the descriptor fallback to old files with a reviewed key and interface', () => {
  const original = { ...known, solver: { genre: known.id } };
  expect(open(original).binding?.schema.pid).toBe('lits');
  expect(open({ ...original, recordId: undefined }).binding).toBeNull();
  expect(open({ ...original, editor: { tools: [] } }).binding).toBeNull();
});

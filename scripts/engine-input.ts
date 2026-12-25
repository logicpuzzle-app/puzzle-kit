import assert from 'node:assert/strict';
import type { InstalledProgram } from '../src/rule-kit/runtime';

type Source = Pick<InstalledProgram, 'examples'> & {
  doc: Pick<InstalledProgram['doc'], 'id' | 'recordId'>;
};

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** Compare with the provider file independently of Kit's example loader.
 * Matching Wasm and CLI results alone cannot detect selection of a different puzzle. */
export function checkEngineInput({ doc, examples }: Source, input: unknown, branches: boolean) {
  const custom = doc.id === 'custom';
  const key = custom ? doc.recordId : doc.id;
  assert(key, 'Missing series identity');
  if (custom) {
    assert(!branches && record(input) && input.recordId === key, 'Wrong source record');
    input = input.data;
  }
  assert(Array.isArray(input) && input.length === (branches ? examples.variants : examples.base),
    'Wrong number of examples');
  const rows: unknown[] = input;
  return (number: number, puzzle: unknown) => {
    // Variants follow the base examples in the catalog. Their provider
    // serials are independent of that order.
    const index = number - (branches ? examples.base : 0) - 1;
    assert(Number.isSafeInteger(number) && index >= 0 && index < rows.length, 'Missing example');
    const row = rows[index];
    assert(record(row) && row.genre === doc.id && (branches || row.n === number), 'Wrong example identity');
    const expected = Object.fromEntries(Object.entries(row).filter(([field]) =>
      !['genre', 'n', 'hash'].includes(field)));
    assert.deepEqual(puzzle, expected, 'Wrong Engine puzzle for ' + key + ' #' + number);
  };
}

import { expect, it } from 'vitest';
import { slots } from '../algorithms/slots';
import { algorithm } from '../algorithms/runtime';

it('executes the embedded WASM, including after growing memory and rejecting a request', () => {
  const components = Array.from({ length: 18000 }, (_, i) =>
    [i - 1, i + 1].filter(j => j >= 0 && j < 18000));
  expect(algorithm<number[][]>({ components })?.[0]).toHaveLength(18000);
  expect(algorithm({ components: [[1], []] })).toBeNull();
  expect(algorithm({ components: [[2], [], [0]] })).toEqual([[0, 2], [1]]);
  expect(algorithm({ unknown: [] })).toBeNull();
  expect(algorithm({ tetromino: [[1, 1], [1, 2], [1, 3], [2, 2]] })).toBe('T');
});
it('keeps slots local, exact, and rejects missing or ambiguous references', () => {
  const cells = slots(['cell-0-0', ' 0 ', 'é', 'e\u0301', ''])!;
  const other = slots([' 0 ', 'cell-0-0'])!;
  expect(slots(['0', '0'])).toBeNull();
  expect(cells.byId.has('0')).toBe(false);
  expect(cells.resolve([2, 3, 4])).toEqual(['é', 'e\u0301', '']);
  expect(cells.resolve([0, 5])).toBeNull();
  expect(cells.resolve([0, 1.5])).toBeNull();
  expect(cells.resolve([0])).toEqual(['cell-0-0']);
  expect(other.resolve([0])).toEqual([' 0 ']);
});

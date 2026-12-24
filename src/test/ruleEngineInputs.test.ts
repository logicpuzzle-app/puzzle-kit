import { expect, it } from 'vitest';
import { checkEngineInput } from '../../scripts/engine-input';

const doc = { id: 'lots' };
const examples = { base: 2, variants: 1 };
const first = { h: 1, w: 2, cells: [0, null], borders: [0] };
const last = { ...first, cells: [null, 0], borders: [1] };
const items = [first, last].map((puzzle, i) => ({ ...puzzle, genre: doc.id, n: i + 1, hash: 'source' }));

it('compares the selected entry before two solvers can agree on another valid board', () => {
  const check = checkEngineInput({ doc, examples }, items, false);
  check(1, first);
  check(2, last);
  for (const wrong of [first, { ...last, cells: first.cells }, { ...last, borders: first.borders },
    { ...last, h: 2 }, { ...last, extra: 0 }, undefined]) {
    expect(() => check(2, wrong)).toThrow(/lots #2/);
  }
  expect(() => check(0, first)).toThrow();
  expect(() => check(1.5, first)).toThrow();
  expect(() => check(3, last)).toThrow();
  expect(() => checkEngineInput({ doc, examples }, items.slice(0, 1), false)).toThrow();
  expect(() => checkEngineInput({ doc, examples }, [...items].reverse(), false)(1, last)).toThrow();
});

it('checks the source record when multiple programs share an Engine ID', () => {
  const doc = { id: 'custom', recordId: 'room-rule' };
  const pack = { recordId: doc.recordId, data: items.map(row => ({ ...row, genre: doc.id })) };
  checkEngineInput({ doc, examples }, pack, false)(2, last);
  expect(() => checkEngineInput({ doc, examples }, { ...pack, recordId: 'other' }, false)).toThrow();
  expect(() => checkEngineInput({ doc, examples }, { ...pack, data: items }, false)(2, last)).toThrow();
  expect(() => checkEngineInput({ doc, examples }, pack, false)(2, first)).toThrow(/room-rule #2/);
});

it('keeps a variant condition and uses catalog order independently of the provider serial', () => {
  const branches = [{ ...items[0], n: 97, variant: 'plus' }];
  const check = checkEngineInput({ doc, examples }, branches, true);
  check(3, { ...first, variant: 'plus' });
  expect(() => check(3, first)).toThrow(/lots #3/);
  expect(() => check(3, { ...first, variant: 'double' })).toThrow(/lots #3/);
  expect(() => check(97, first)).toThrow();
});

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { indexTapaExamples } from './tapa-examples.mjs';

const records = [{ id: 'alpha', examples: { base: 1 } }, { id: 'beta', examples: { base: 2 } }];
const collection = [{ id: 'beta', no: 20, category: 'shape', author: 'A' },
  { id: 'alpha', no: 8, category: 'std', author: 'B' }];
const manifest = { records, collection };
const variants = [{ no: 8, id: 'first', count: 1, cat: 'std', author: 'B' },
  { no: 20, id: 'other', count: 2, cat: 'shape', author: 'A' }];
const data = new Map([['first', Buffer.from('[{}]\n')], ['other', Buffer.from('[{}, {}]\n')]]);
const read = key => data.get(key);

test('the provider numbers and record IDs resolve independent of order and spelling', () => {
  const result = indexTapaExamples(manifest, variants, read);
  assert.deepEqual(result.map(x => x.examplesFile.key), ['other', 'first']);
  for (const item of result) {
    const bytes = read(item.examplesFile.key);
    assert.equal(item.examplesFile.sha256, createHash('sha256').update(bytes).digest('hex'));
  }
  assert.deepEqual(result, indexTapaExamples({ ...manifest, records: [...records].reverse() }, [...variants].reverse(), read));
  assert.equal(collection[0].examplesFile, undefined);
});

test('ambiguous entries, unsafe paths and mismatched collections abort the staged export', () => {
  for (const diff of [{ id: 'first' }, { id: 'variants' }, { id: '../other' }, { no: 8 }, { count: 3 },
    { cat: 'std' }, { author: 'B' }]) {
    assert.throws(() => indexTapaExamples(manifest, [variants[0], { ...variants[1], ...diff }], read), /Unmatched/);
  }
  assert.throws(() => indexTapaExamples(manifest, [variants[0]], read), /collection/);
  assert.throws(() => indexTapaExamples({ collection, records: [records[0], records[0]] }, variants, read), /Unmatched/);
  for (const invalid of [Buffer.from('[]'), Buffer.from('[{}]'), Buffer.from('{"length":2}'),
    Buffer.from([0xff]), Buffer.alloc(2_000_001)]) {
    assert.throws(() => indexTapaExamples(manifest, variants, () => invalid));
  }
});

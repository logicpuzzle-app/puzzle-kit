import assert from 'node:assert/strict';
import test from 'node:test';
import { parseRuleCatalog } from 'puzzle-kit/rule-kit';
import { catalogForHosting, verifyMain } from './hosting.mjs';

const record = { id: 'rule-0123', name: 'Sample', ja: '例題', en: null, source: 'puzsq-rules',
  schemaVersion: '0.7.0', corpusHash: 'a'.repeat(64), fetchedAt: '2026-01-02T03:04:05Z' };
const rule = { id: null, recordId: record.id, source: 'database', record, ja: ['例題'], en: [],
  editor: null, player: null, solver: null };
const prepare = rows => catalogForHosting(rows, parseRuleCatalog);

test('only the approved catalog can be included with the release', () => {
  const result = prepare([rule]);
  assert.deepEqual(JSON.parse(result.data), [rule]);
  assert.equal(result.count, 1);
  assert.equal(result.hash, record.corpusHash);
  assert.equal(result.fetchedAt, record.fetchedAt);
  assert.match(result.sha256, /^[a-f0-9]{64}$/);
  for (const rows of [[], { records: [rule] }, [rule, rule], [{ ...rule, note: 'private' }],
    [{ ...rule, record: { ...record, author: 'private' } }],
    [{ ...rule, record: { ...record, drawing: { writes: 'lines', targets: ['cell'], note: 'private' } } }],
    [rule, { ...rule, recordId: 'rule-0124', record: { ...record, id: 'rule-0124', fetchedAt: '2026-03-04T00:00:00Z' } }],
  ]) assert.throws(() => prepare(rows));
});

test('neither a stale tracking branch nor a changed remote main authorizes a deployment', () => {
  const a = 'e'.repeat(40), b = 'f'.repeat(40);
  const ref = sha => sha + '\trefs/heads/main';
  verifyMain(a, a, ref(a));
  assert.throws(() => verifyMain(a, b, ref(a)));
  assert.throws(() => verifyMain(a, a, ref(b)));
  assert.throws(() => verifyMain(a, a, ''));
  assert.throws(() => verifyMain(b, b, b + '\trefs/heads/develop'));
  assert.throws(() => verifyMain('', '', ref('')));
});

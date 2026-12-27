import { test } from 'node:test';
import assert from 'node:assert/strict';
import './recheck.js';

const report = 'a'.repeat(64);
const ids = ['feature/TEST-01','standard/foo','pack/variant','dedicated/1','__proto__'];
const create = () => globalThis.createQARecheck(report, ids);
const note = '変更前後\n「未確定」が期待どおり\n</a><script>invalid</script>';

test('review states are independent, keyed by the exact case and scoped to this capture', () => {
  const record = create();
  assert.throws(() => globalThis.createQARecheck('', ids));
  assert.throws(() => globalThis.createQARecheck(report, [...ids,ids[0]]));
  assert.deepEqual(record.counts(), { 未実施:5, 合格:0, 要修正:0, 保留:0 });
  record.set(ids[0],'保留',note);
  record.set(ids[1],'合格','');
  record.set(ids[2],'要修正','');
  record.set(ids[3],'未実施','再開');
  record.set(ids[4],'合格','');
  assert.deepEqual(record.counts(), { 未実施:1, 合格:2, 要修正:1, 保留:1 });
  assert.throws(() => { record.get(ids[0]).status = '合格'; });
  const copy = create();
  assert.equal(copy.merge(record.serialize()),5);
  assert.equal(copy.merge(record.serialize()),5);
  assert.equal(copy.serialize(),record.serialize());
  assert.equal(copy.get(ids[0]).note,note);
  assert.equal(copy.get(ids[4]).status,'合格');
  copy.set(ids[0],'未実施','');
  assert.equal(JSON.parse(copy.serialize()).records.length,4);
  assert.throws(() => globalThis.createQARecheck('b'.repeat(64),ids).merge(record.serialize()),/検証版/);
});

test('invalid and conflicting imports never partially apply or erase a local record', () => {
  const current = create();
  current.set(ids[2], '合格', '確認した');
  const prior = current.serialize();
  const a = { id:ids[0], status:'保留', note };
  const patch = create();
  patch.set(a.id, a.status, a.note);
  const change = JSON.parse(patch.serialize());
  for (const invalid of [
    { ...change, report:'c'.repeat(64) }, { ...change, format:'future' },
    { ...change, records:null }, { ...change, records:[a,a] },
    { ...change, records:[a,{ ...a,id:'feature/other' }] },
    { ...change, records:[a,{ ...a,id:ids[2] }] },
    { ...change, records:[a,{ ...a,id:ids[2],status:'合格' }] },
    { ...change, records:[a,{ ...a,id:ids[3],status:'壊れた判定' }] },
    { ...change, records:[a,{ ...a,id:ids[3],note:'a'.repeat(current.limit+1) }] },
    { ...change, records:[a,{ ...a,id:ids[3],note:[] }] },
    { ...change, records:[a,null] }, { ...change, extra:true }, undefined, false, null,
  ]) {
    assert.throws(() => current.merge(JSON.stringify(invalid)));
    assert.equal(current.serialize(),prior);
  }
  assert.throws(() => current.merge('{'));
  assert.throws(() => current.set('other','合格',''));
  assert.equal(current.serialize(),prior);
  assert.equal(current.merge(patch.serialize()),1);
  assert.equal(current.get(a.id).note,note);
  assert.equal(current.get(ids[2]).note,'確認した');
  assert.equal(JSON.parse(current.serialize()).records.length,2);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { firstChecks } from './verdict.ts';

test('a new standard board shows the first success followed by the edited result', () => {
  assert.deepEqual(firstChecks('ja', false), ['正解です！', '不正解']);
  assert.deepEqual(firstChecks('ja', true), ['正解です！', '未確定']);
  assert.deepEqual(firstChecks('en', false), ['Correct!', 'Incorrect']);
  assert.deepEqual(firstChecks('en', true), ['Correct!', 'Undecided']);
});

test('a missing language or changed-board decision cannot select a fallback label', () => {
  assert.throws(() => firstChecks(undefined, false));
  assert.throws(() => firstChecks('ja', undefined));
  assert.throws(() => firstChecks('en', 'false'));
});

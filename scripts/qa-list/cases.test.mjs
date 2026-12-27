import assert from 'node:assert/strict';
import test from 'node:test';
import { siteOrigin, validateFeatures } from './cases.mjs';

const example = { code: 'APP-01', name: 'Fixture', expected: 'Home', actual: 'Home',
  action: 'Open', route: '/', image: 'app-01.png', path: 'features/home/',
  status: '合格', view: { width: 320, height: 640 } };
const next = { ...example, code: 'APP-02', image: 'app-02.png' };
const files = { 'features/home/app-01.png': 'a', 'features/home/app-02.png': 'a' };

test('refuse missing groups, duplicate records and repeated evidence', () => {
  assert.throws(() => validateFeatures([example], files), /Incomplete/);
  assert.throws(() => validateFeatures([example, example], files), /Duplicate/);
  assert.throws(() => validateFeatures([example, next], files), /Repeated/);
  assert.throws(() => validateFeatures([example], {}), /Missing screenshot/);
  assert.throws(() => validateFeatures([{ ...example, actual: '' }], files), /Missing steps/);
  assert.throws(() => validateFeatures([{ ...example, status: 'skipped' }], files), /Unexpected/);
});

test('use only an optional plain HTTPS origin for links to the app', () => {
  assert.equal(siteOrigin(undefined), '');
  assert.equal(siteOrigin('https://example.invalid/'), 'https://example.invalid');
  for (const value of ['file:///example', 'https://user@example.invalid', 'https://example.invalid/route',
    'https://example.invalid/?query', 'https://example.invalid/#anchor']) assert.throws(() => siteOrigin(value));
});

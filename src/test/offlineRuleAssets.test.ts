// @vitest-environment node
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { installedBuild, offlineOrigin, ruleAsset } from '../../e2e/offline-rules';

let parent: string;
let root: string;
const read = (url: string, method = 'GET') => ruleAsset(root, new URL(url, offlineOrigin), method);
function add(file: string) {
  const path = join(root, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, 'test');
  return path;
}

beforeEach(() => {
  parent = realpathSync(mkdtempSync(join(tmpdir(), 'rule-client-')));
  root = join(parent, 'dist');
  add('index.html');
});
afterEach(() => rmSync(parent, { recursive: true, force: true }));

it('serves the correct client, collection and Wasm files with their original types', () => {
  const worker = add('rule-tapa/js/kit/worker.js');
  const wasm = add('rule-tapa/js/wasm/tapagen.wasm');
  const example = add('rule-tapa/data/tapa.json');
  const frame = add('rule-engine/kit/index.html');
  const catalog = add('rule-catalog.json');
  expect(read('/rules/?rule=rule-0026')).toEqual({ path: join(root, 'index.html'), contentType: 'text/html' });
  expect(read('/rule-tapa/js/kit/worker.js')).toEqual({ path: worker, contentType: 'text/javascript' });
  expect(read('/rule-tapa/js/wasm/tapagen.wasm')).toEqual({ path: wasm, contentType: 'application/wasm' });
  expect(read('/rule-tapa/data/tapa.json?v=1')).toEqual({ path: example, contentType: 'application/json' });
  expect(read('/rule-engine/kit/')).toEqual({ path: frame, contentType: 'text/html' });
  expect(read('/rule-catalog.json')).toEqual({ path: catalog, contentType: 'application/json' });
  expect(read('/rule-tapa/data/missing.json')).toBeUndefined();
  expect(() => installedBuild(root)).toThrow('manifest.json');
  for (const file of ['rule-engine/manifest.json', 'rule-tapa/manifest.json', 'rule-engine/js/wasm/kgen.wasm']) add(file);
  expect(installedBuild(root)).toBe(root);
});

it('refuses writes, unrelated files, other origins and links outside the build', () => {
  add('assets/app.js');
  add('assets/app.js.map');
  add('private/data.json');
  const other = join(parent, 'other');
  mkdirSync(other);
  writeFileSync(join(other, 'data.json'), 'test');
  symlinkSync(other, join(root, 'assets', 'linked'), 'junction');
  expect(read('/assets/app.js', 'POST')).toBeUndefined();
  for (const path of ['https://example.invalid/assets/app.js', 'http://puzzle-kit.invalid/assets/app.js',
    '/assets/app.js.map', '/assets/linked/data.json', '/assets/../private/data.json', '/private/data.json',
    '/assets/%2e%2e%2fprivate%2fdata.json', '/rules/unknown', '/api/rules'])
    expect(read(path), path).toBeUndefined();
});

// Inspect exactly what npm would pack. The local app can include optional
// providers and private examples and must never be a library input.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../', import.meta.url));
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const args = ['pack', '--offline', '--dry-run', '--json', '--ignore-scripts'];
const npm = process.env.npm_execpath;
const result = execFileSync(npm ? process.execPath : 'npm', npm ? [npm, ...args] : args,
  { cwd, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
const [preview] = JSON.parse(result);
const paths = new Set(preview.files.map(file => file.path));
const documents = new Set([
  'package.json', 'README.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md',
  'docs/library-usage.md', 'docs/embedded-example.md', 'docs/rule-kit.md', 'docs/licenses/penpa-edit.txt',
]);

for (const file of documents) assert.ok(paths.has(file), 'Missing document: ' + file);
for (const [entry, targets] of Object.entries(pkg.exports)) {
  for (const kind of ['types', 'default']) {
    const target = targets[kind];
    assert.ok(target?.startsWith('./dist-lib/') && paths.has(target.slice(2)),
      'Missing or misplaced ' + kind + ' for ' + entry);
  }
}
assert.ok(paths.has('dist-lib/rule-kit/branchConditions.json'), 'Missing variant conditions');
for (const file of paths) {
  if (documents.has(file)) continue;
  assert.match(file, /^dist-lib\//, 'Unexpected package file: ' + file);
  if (file === 'dist-lib/rule-kit/branchConditions.json') continue;
  const stem = file.replace(/(?:\.js|\.d\.ts(?:\.map)?)$/, '');
  assert.notEqual(stem, file, 'Unexpected library file: ' + file);
  for (const suffix of ['.js', '.d.ts', '.d.ts.map']) {
    assert.ok(paths.has(stem + suffix), 'Incomplete library output: ' + stem);
  }
}
console.log('Package preview passed for ' + paths.size + ' files.');

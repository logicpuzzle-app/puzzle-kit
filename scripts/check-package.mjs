// Test the archive as a consumer. A self-import from the checkout can read
// files omitted by package.json, even when npm pack reports success.
import assert from 'node:assert/strict';
import { checkSolverKit, solverFiles } from './check-solver-sdk.mjs';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../', import.meta.url));
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const documents = new Set([
  ...solverFiles, 'package.json', 'README.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md',
  'docs/library-usage.md', 'docs/embedded-example.md', 'docs/rule-kit.md', 'docs/algorithms.md', 'docs/licenses/penpa-edit.txt',
]);
const ruleData = new Set([
  'dist-lib/rule-kit/branchConditions.json',
  'dist-lib/rule-kit/relationProfiles.json',
  'dist-lib/rule-kit/shared/profiles.json',
]);

function checkContents(paths) {
  for (const file of [...documents, ...ruleData]) assert.ok(paths.has(file), 'Missing package file: ' + file);
  for (const [entry, targets] of Object.entries(pkg.exports)) {
    for (const kind of ['types', 'default']) {
      const target = targets[kind];
      assert.ok(target?.startsWith('./dist-lib/') && paths.has(target.slice(2)),
        'Missing or misplaced ' + kind + ' for ' + entry);
    }
  }
  for (const file of paths) {
    if (documents.has(file) || ruleData.has(file)) continue;
    assert.doesNotMatch(file, /^dist-lib\/solver\/(?:[^/]+\.worker\.|adapters\/(?!index\.))/,
      'Stale solver build. Start with an empty dist-lib directory.');
    assert.match(file, /^dist-lib\//, 'Unexpected package file: ' + file);
    const stem = file.replace(/(?:\.js|\.d\.ts(?:\.map)?)$/, '');
    assert.notEqual(stem, file, 'Unexpected library file: ' + file);
    for (const suffix of ['.js', '.d.ts', '.d.ts.map']) {
      assert.ok(paths.has(stem + suffix), 'Incomplete library output: ' + stem);
    }
  }
}

function checkConsumer(directory, filename) {
  const library = join(directory, 'node_modules', pkg.name);
  mkdirSync(library, { recursive: true });
  execFileSync('tar', ['-xzf', join(directory, filename), '-C', library, '--strip-components=1']);
  checkSolverKit(library);
  const script = 'scripts/check-rule-library.mjs';
  for (const file of [script, 'e2e/fixtures/vertex-turns.json']) {
    const target = join(directory, file);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(cwd, file), target);
  }
  const options = { cwd: directory, stdio: 'inherit' };
  execFileSync(process.execPath, [script], options);
  execFileSync(process.execPath, [
    fileURLToPath(import.meta.resolve('typescript/bin/tsc')),
    '--noEmit', '--strict', '--checkJs', '--allowJs', '--target', 'ES2023', '--module', 'NodeNext',
    '--types', 'node', '--typeRoots', join(cwd, 'node_modules', '@types'), script,
  ], options);
}

const directory = mkdtempSync(join(tmpdir(), 'puzzle-kit-package-'));
try {
  const args = ['pack', '--offline', '--ignore-scripts', '--json', '--pack-destination', directory];
  const npm = process.env.npm_execpath;
  const result = execFileSync(npm ? process.execPath : 'npm', npm ? [npm, ...args] : args,
    { cwd, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  const [archive] = JSON.parse(result);
  const paths = new Set(archive.files.map(file => file.path));
  checkContents(paths);
  checkConsumer(directory, archive.filename);
  console.log('Package checks passed for ' + paths.size + ' files.');
} finally {
  rmSync(directory, { recursive: true, force: true });
}

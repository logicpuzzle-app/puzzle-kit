import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const lock = JSON.parse(readFileSync(new URL('./solver-kit.lock.json', import.meta.url)));
const prefix = 'public/solver-kit/';
export const solverFiles = Object.keys(lock.files).map(name => prefix + name);

export function checkSolverKit(root) {
  const base = join(root, prefix);
  const actual = readdirSync(base, { recursive: true, withFileTypes: true })
    .filter(entry => !entry.isDirectory())
    .map(entry => {
      assert.ok(entry.isFile(), entry.name);
      return join(entry.parentPath, entry.name);
    });
  assert.deepEqual(actual.sort(), solverFiles.map(name => join(root, name)).sort());
  for (const [file, expected] of Object.entries(lock.files)) {
    const hash = createHash('sha256').update(readFileSync(join(base, file))).digest('hex');
    assert.equal(hash, expected, 'Unexpected solver-kit file: ' + file);
  }
  console.log('Checked solver-kit ' + lock.version + ' (' + solverFiles.length + ' files).');
}

checkSolverKit(fileURLToPath(new URL('../', import.meta.url)));

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, loadEnv } from 'vite';
import { parseRuleCatalog } from '../dist-lib/rule-kit/catalog.js';
import { catalogForHosting, verifyMain } from './hosting.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const deploy = args[0] === '--deploy';
if (deploy) args.shift();
if (args.length !== 2) throw Error('Supply trusted local checkouts of puzzle-engine and logicpuzzle-gym');
const [engine, gym] = args.map(dir => resolve(dir));
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
function revision(cwd) {
  if (git(cwd, 'status', '--porcelain')) throw Error('Uncommitted changes in ' + cwd);
  const head = git(cwd, 'rev-parse', 'HEAD');
  if (deploy) verifyMain(head, git(cwd, 'rev-parse', 'origin/main'),
    git(cwd, 'ls-remote', 'origin', 'refs/heads/main'));
  return head;
}
const sources = () => ({ kit: revision(root), engine: revision(engine), gym: revision(gym) });
const commits = sources();
const project = 'puzzle-kit-24d99';
if (deploy) {
  const env = loadEnv('production', root, 'VITE_FIREBASE_');
  if (env.VITE_FIREBASE_PROJECT_ID !== project || !env.VITE_FIREBASE_API_KEY || !env.VITE_FIREBASE_APP_ID)
    throw Error('Check the Firebase web application configuration');
}

const exported = execFileSync(process.execPath, [join(engine, 'scripts/rules.mjs'), '--all', '--db'],
  { cwd: engine, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
const { data, ...catalog } = catalogForHosting(JSON.parse(exported), parseRuleCatalog);
for (const args of [[engine], ['--tapa', join(gym, 'tapa')]]) {
  execFileSync(process.execPath, ['scripts/sync-rule-engine.mjs', ...args], { cwd: root, stdio: 'inherit' });
}

// Copy only tracked web assets and the two fresh provider exports. A local file in
// public/ or the Engine database itself must never become part of the release.
const out = join(root, 'dist');
await build({ root, define: { 'import.meta.env.RULE_KIT_CATALOG': true },
  build: { copyPublicDir: false, outDir: out, emptyOutDir: true, sourcemap: false } });
for (const name of git(root, 'ls-files', '-z', '--', 'public').split('\0').filter(Boolean)) {
  const file = join(root, name);
  if (!fs.lstatSync(file).isFile()) throw Error('Invalid public asset ' + name);
  const dest = join(out, name.slice('public/'.length));
  fs.mkdirSync(dirname(dest), { recursive: true });
  fs.copyFileSync(file, dest);
}
const packs = {};
for (const name of ['rule-engine', 'rule-tapa']) {
  const source = join(root, 'public', name);
  fs.cpSync(source, join(out, name), { recursive: true, filter: path => {
    if (fs.lstatSync(path).isSymbolicLink()) throw Error('Invalid provider asset');
    return true;
  } });
  packs[name] = JSON.parse(fs.readFileSync(join(out, name, 'manifest.json'), 'utf8')).records.length;
}
if (JSON.stringify(sources()) !== JSON.stringify(commits)) throw Error('Sources changed while building');
fs.writeFileSync(join(out, 'rule-catalog.json'), data);
const release = { ...commits, catalog, packs };
fs.writeFileSync(join(out, 'release.json'), JSON.stringify(release, null, 2) + '\n');
console.log('Hosting release', release);

if (deploy) {
  execFileSync('firebase', ['deploy', '--only', 'hosting', '--project', project, '--config', 'firebase.hosting.json',
    '--message', 'Puzzle Kit main ' + commits.kit, '--non-interactive'], { cwd: root, stdio: 'inherit' });
}

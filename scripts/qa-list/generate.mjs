// Generate a detached report from a fresh local build. Keep intermediates for
// investigation. The only directory intended for distribution is "report".
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, realpathSync, renameSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';

const dedicated = process.argv[2] === '--dedicated';
const withPacks = dedicated || process.argv[2] === '--packs';
const [name, ...rest] = process.argv.slice(withPacks ? 3 : 2);
assert(name && !name.startsWith('--') && !rest.length, 'Usage: npm run qa:list -- [--packs|--dedicated] NEW_OUTPUT_DIRECTORY');
const output = resolve(name);
const parent = realpathSync(dirname(output));
const original = realpathSync('public');
assert(parent !== original && !parent.startsWith(original + sep), 'Keep reports outside public/');
for (const pack of ['engine', 'tapa']) {
  assert(existsSync('public/rule-' + pack + '/manifest.json'), 'Install the trusted ' + pack + ' pack first');
}
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const ref = git('rev-parse', 'HEAD');
function checkTree() {
  assert.equal(git('rev-parse', 'HEAD'), ref, 'The checked out revision changed');
  assert.equal(git('status', '--porcelain', '--untracked-files=no'), '', 'Use an unchanged revision');
}
checkTree();
mkdirSync(output, { mode: 0o700 });
const build = join(output, 'app');
const boards = join(output, 'boards');
const large = join(output, 'pc');
const small = join(output, 'phone');
const common = join(output, 'features');
const tmp = join(output, 'candidate');
const env = { ...process.env, KIT_QA_REVISION: ref };
delete env.KIT_QA_PRINT;
delete env.KIT_QA_BOARDS;
delete env.KIT_QA_PACKS;
delete env.KIT_QA_PACK_OUT;
delete env.KIT_QA_PACK_MENU;
delete env.KIT_QA_WORKBENCH_BUILD;
const run = (file, args, extra) =>
  execFileSync(process.execPath, [file, ...args], { env: { ...env, ...extra }, stdio: 'inherit' });

run('scripts/check-solver-sdk.mjs', []);
run('node_modules/vite/bin/vite.js', ['build', '--outDir', build]);
run('node_modules/vitest/vitest.mjs', ['run', '--config', 'scripts/vitest.packs.ts',
  'scripts/verify-solver-presets.ts'], { KIT_QA_BOARDS: boards });
run('scripts/qa-preset-screens.ts', [build, boards, large, 'ja', 'pc']);
run('scripts/qa-preset-screens.ts', [build, boards, small, 'en', 'phone']);
run('scripts/qa-list/features.mjs', [build, boards, common]);
if (withPacks) {
  const packs = join(output, 'packs');
  mkdirSync(packs);
  const verify = (group, extra) => run('node_modules/vitest/vitest.mjs',
    ['run', '--config', 'scripts/vitest.packs.ts', 'scripts/verify-' + group + '.ts'], extra);
  verify('catalog', { KIT_QA_PACK_MENU: join(packs, 'menu.json') });
  for (const group of ['engine', 'tapa', 'branches']) {
    const folder = join(packs, group);
    verify(group, {
      RULE_KIT_ENGINE_CASES: 'sample', RULE_KIT_TAPA_CASES: 'sample',
      RULE_KIT_PACK_REPORT: folder + '.json', KIT_QA_PACK_OUT: folder,
    });
    run('scripts/qa-preset-screens.ts', ['--pack', build, folder, folder + '-pc', 'ja', 'pc']);
  }
  if (dedicated) {
    run('scripts/qa-list/workbench.mjs', [build, join(packs, 'menu.json'), join(packs, 'dedicated')]);
    env.KIT_QA_WORKBENCH_BUILD = build;
  }
  env.KIT_QA_PACKS = packs;
}
run('scripts/qa-list/build.mjs', [boards, large, small, tmp, common]);
run('scripts/qa-list/verify.mjs', [tmp]);
checkTree();
const final = join(output, 'report');
renameSync(tmp, final);
console.log('Open', join(final, 'index.html'));

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

export type RulePack = 'engine' | 'tapa';

// Only qa:check with its own Vite development server uses the source tree.
// A preview, a static deployment or an external server can ship other packs.
export function missingLocalPack(pack: RulePack, env = process.env, root = process.cwd()) {
  if (env.QA_VITE_DEV !== '1' || env.QA_STATIC_DIR || env.QA_EXTERNAL_BASE_URL || env.RULE_KIT_FULL_QA) return false;
  return !existsSync(resolve(root, 'public', 'rule-' + pack, 'manifest.json'));
}

// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { missingLocalPack } from '../../e2e/local-rule-pack';

const dev = { QA_VITE_DEV: '1' };

it('uses the same independent manifest checks as Vite, even for an unreadable catalog', () => {
  const root = mkdtempSync(join(tmpdir(), 'rule-packs-'));
  try {
    const missing = () => (['engine', 'tapa'] as const).filter(key => missingLocalPack(key, dev, root));
    expect(missing()).toEqual(['engine', 'tapa']);
    for (const pack of ['tapa', 'engine']) {
      const dir = join(root, 'public', 'rule-' + pack);
      mkdirSync(dir, { recursive: true });
      // A broken installation must exercise the app's error path, not skip.
      writeFileSync(join(dir, 'manifest.json'), '{');
      expect(missing()).toEqual(pack === 'tapa' ? ['engine'] : []);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('leaves full runs, previews, static assets and external servers to browser detection', () => {
  const absent = join(import.meta.dirname, 'absent-rule-packs');
  for (const env of [{}, { QA_VITE_DEV: '0' }, { ...dev, QA_EXTERNAL_BASE_URL: 'https://example.invalid' },
    { ...dev, QA_STATIC_DIR: 'dist' }, { ...dev, RULE_KIT_FULL_QA: '1' }]) {
    expect(missingLocalPack('engine', env, absent)).toBe(false);
    expect(missingLocalPack('tapa', env, absent)).toBe(false);
  }
});

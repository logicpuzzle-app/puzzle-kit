import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { puzzleKitHost } from '../src/rule-kit/host';
import { readRuleRuntime, type RuntimeFamily } from '../src/rule-kit/runtime';

export const digest = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');

export function loadManifest(family: RuntimeFamily) {
  const variable = 'RULE_KIT_' + family.toUpperCase();
  const dir = resolve(process.env[variable + '_DIR'] ?? 'public/rule-' + family);
  const manifest = readFileSync(join(dir, 'manifest.json'));
  const version = digest(manifest);
  const expected = process.env[variable + '_SHA256'];
  if (expected !== undefined) assert.equal(version, expected, 'Wrong ' + family + ' manifest');
  const data = JSON.parse(manifest.toString());
  const runtime = readRuleRuntime(data, puzzleKitHost, family);
  return { dir, data, version, runtime };
}

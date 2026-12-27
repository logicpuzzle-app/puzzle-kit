import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { puzzleKitHost } from '../src/rule-kit/host';
import { combineRuleRuntimes } from '../src/rule-kit/runtime';
import { attachRuntime, importRows, localPresets, maxBytes, type RuleSnapshot } from '../src/rules/database';
import { installedRows, workbenchInputs } from './qa-pack-menu';
import { catalogSummary } from './catalog-summary';
import { digest, loadManifest } from './pack-input';

function input(): { snapshot: RuleSnapshot; version: string | null } {
  const file = process.env.RULE_KIT_CATALOG_FILE;
  const expected = process.env.RULE_KIT_CATALOG_SHA256;
  if (file === undefined) {
    assert(expected === undefined, 'Set RULE_KIT_CATALOG_FILE to check the catalog digest');
    return { snapshot: localPresets(), version: null };
  }
  const bytes = readFileSync(file);
  assert(bytes.length <= maxBytes, 'Catalog too large');
  const version = digest(bytes);
  if (expected !== undefined) assert.equal(version, expected, 'Wrong catalog snapshot');
  const rows = importRows(JSON.parse(bytes.toString()));
  assert(rows.length && rows.every(row => row.doc?.record), 'Expected a database snapshot');
  return { snapshot: { source: 'engine', rows }, version };
}

it('reports the installed rule menu using local files only', () => {
  const { snapshot, version } = input();
  const engine = loadManifest('engine');
  const tapa = loadManifest('tapa');
  const runtime = combineRuleRuntimes([engine.runtime, tapa.runtime], puzzleKitHost);
  const result = {
    inputs: { engine: engine.version, tapa: tapa.version, catalog: version, sourceRows: snapshot.rows.length },
    ...catalogSummary(attachRuntime(snapshot, runtime)),
  };
  const inventory = process.env.KIT_QA_PACK_MENU;
  if (inventory !== undefined) {
    assert(version === null, 'Only local presets and the installed packs may be listed');
    const installed = attachRuntime(snapshot, runtime);
    const menu = installedRows(installed);
    const dedicated = workbenchInputs(installed);
    writeFileSync(inventory, JSON.stringify({ ...result, rows: menu, dedicated }, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  }
  const report = process.env.RULE_KIT_CATALOG_REPORT;
  if (report !== undefined) writeFileSync(report, JSON.stringify(result, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify(result));
});

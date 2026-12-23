import { defineConfig } from '@playwright/test';
import base from './playwright.config';
import { installedBuild, offlineOrigin, ruleAsset } from './e2e/offline-rules';

if (process.env.QA_EXTERNAL_BASE_URL || process.env.RULE_KIT_REQUIRE_DB)
  throw Error('Offline rule checks cannot use an external server or a connected catalog');
const offlineRuleAssets = installedBuild(process.env.QA_STATIC_DIR ?? 'dist');
if (process.env.RULE_KIT_HOSTING && !ruleAsset(offlineRuleAssets, new URL('/rule-catalog.json', offlineOrigin), 'GET'))
  throw Error('The static catalog checks require rule-catalog.json in the selected build');
process.env.RULE_KIT_FULL_QA = '1';

export default defineConfig({
  ...base,
  testMatch: ['**/rule-*.spec.ts', '**/special-tip.spec.ts'],
  webServer: undefined,
  timeout: 120_000,
  expect: { ...base.expect, timeout: 30_000 },
  metadata: { ...base.metadata, offlineRuleAssets },
  use: { ...base.use, baseURL: offlineOrigin, serviceWorkers: 'block' },
  // WebKit rejects even fulfilled navigations when "offline" is set.
  // The same context routes serve files and block other traffic in every project.
  projects: base.projects?.map(project => ({
    ...project,
    use: { ...project.use, offline: project.use?.defaultBrowserType !== 'webkit' },
  })),
});

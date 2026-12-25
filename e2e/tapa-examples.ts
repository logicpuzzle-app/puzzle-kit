import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { Page, Route } from '@playwright/test';
import { test } from './fixtures';
import { ruleAsset } from './offline-rules';

// route.fetch bypasses the context router. Offline tests must read the
// same static build as the page, including when a worker is installed.
async function original(route: Route) {
  const root = test.info().config.metadata.offlineRuleAssets;
  if (typeof root === 'string') {
    const file = ruleAsset(root, new URL(route.request().url()), 'GET');
    if (!file) throw Error('Missing Tapa fixture source');
    return readFile(file.path, 'utf8');
  }
  const reply = await route.fetch({ maxRedirects: 0 });
  if (!reply.ok() || !reply.headers()['content-type']?.includes('json')) {
    await route.fulfill({ response: reply });
    return;
  }
  return reply.text();
}

export async function installTapaExample(page: Page, key: string, puzzle: unknown) {
  const body = JSON.stringify(Array(100).fill(puzzle));
  const sha256 = createHash('sha256').update(body).digest('hex');
  // Give the synthetic puzzle its own manifest entry. Keep every other
  // collection and the worker from this installation.
  await page.context().route('**/rule-tapa/manifest.json', async route => {
    const text = await original(route);
    if (text === undefined) return;
    const manifest = JSON.parse(text);
    for (const item of manifest.collection) {
      if (item.examplesFile?.key === key) item.examplesFile.sha256 = sha256;
    }
    await route.fulfill({ json: manifest });
  });
  await page.route('**/rule-tapa/data/' + key + '.json', route =>
    route.fulfill({ body, contentType: 'application/json' }));
}

export async function swapFirstExamples(route: Route) {
  const text = await original(route);
  if (text === undefined) return;
  const data = JSON.parse(text);
  [data[0], data[1]] = [data[1], data[0]];
  await route.fulfill({ json: data });
}

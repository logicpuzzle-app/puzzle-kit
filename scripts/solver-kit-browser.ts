import assert from 'node:assert/strict';
import { join } from 'node:path';
import { afterAll, beforeAll } from 'vitest';
import { chromium, type Browser, type Page } from '@playwright/test';
import type { KitResult } from '../src/solver/sdkResult';

// Use the pinned SDK in a real offline browser. Neither suite has access to the pack runtime.
let browser: Browser;
let page: Page;
const errors: string[] = [];
beforeAll(async () => {
  browser = await chromium.launch();
  const context = await browser.newContext({ serviceWorkers: 'block', offline: true });
  const origin = 'https://solver-kit.invalid';
  await context.route('**/*', route => {
    const { origin: host, pathname } = new URL(route.request().url());
    if (host === origin && pathname === '/') {
      return route.fulfill({ contentType: 'text/html', body:
        '<script type="module">import {solve} from "/solver-kit/sdk/v1/index.js"; window.solve = solve;</script>' });
    }
    if (host !== origin || !/^\/solver-kit\/[\w/-]+\.(?:js|wasm)$/.test(pathname)) {
      errors.push('Unexpected request: ' + pathname);
      return route.abort();
    }
    return route.fulfill({ path: join('public', pathname),
      contentType: pathname.endsWith('.wasm') ? 'application/wasm' : 'text/javascript' });
  });
  page = await context.newPage();
  page.on('pageerror', err => errors.push(err.message));
  await page.goto(origin);
  await page.waitForFunction(() => 'solve' in window);
}, 60_000);
afterAll(async () => {
  await browser?.close();
  assert.deepEqual(errors, []);
}, 60_000);

export function viaSDK(url: string, deadline = 30_000) {
  return page.evaluate(async ({ input, timeout }) => {
    const { solve } = window as unknown as {
      solve(text: string, options: { threads: number; signal: AbortSignal }): Promise<KitResult>;
    };
    return solve(input, { threads: 1, signal: AbortSignal.timeout(timeout) });
  }, { input: url, timeout: deadline });
}

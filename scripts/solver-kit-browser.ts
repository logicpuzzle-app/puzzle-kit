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
        `<script type="module">
          import { solve, supportedKind } from '/solver-kit/sdk/v1/index.js';
          import { KIT_KINDS, cspuzKinds } from '/solver-kit/sdk/kinds.js';
          // Numberlink has its own backend, outside both exported collections.
          window.sdkKinds = [...new Set([...KIT_KINDS, ...cspuzKinds.keys(), 'numlin'])];
          window.supportedKind = supportedKind;
          window.solve = solve;
        </script>` });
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

export function sdkKinds(urls: string[]) {
  return page.evaluate(inputs => {
    const sdk = window as unknown as { sdkKinds: string[]; supportedKind(url:string): string | null };
    return { expected: sdk.sdkKinds, actual: inputs.map(url => sdk.supportedKind(url)) };
  }, urls);
}

export async function viaSDK(url: string, deadline = 30_000) {
  const { kind, result } = await page.evaluate(async ({ input, timeout }) => {
    const { solve, supportedKind } = window as unknown as {
      supportedKind(url: string): string | null;
      solve(text: string, options: { threads: number; signal: AbortSignal }): Promise<KitResult>;
    };
    return {
      kind: supportedKind(input),
      result: await solve(input, { threads: 1, signal: AbortSignal.timeout(timeout) }),
    };
  }, { input: url, timeout: deadline });
  if (result.status === 'ok') assert.equal(result.kind, kind, 'Unexpected solver-kit result for ' + url);
  return result;
}

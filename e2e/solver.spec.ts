import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

async function importPuzzle(page: Page, path = 'nurikabe/3/3/1g1i1g1', icon = false) {
  await page.goto('/master');
  if (icon) {
    await page.getByTitle(/Import from Penpa\/puzz.link/).click();
  } else {
    await page.getByRole('button', { name: 'File', exact: true }).click();
    await page.getByText('Import from Penpa/puzz.link', { exact: true }).click();
  }
  await page.getByPlaceholder('https://puzz.link/p?... or https://pzv.jp/p.html?...')
    .fill(`https://puzz.link/p?${path}`);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await page.getByText('Close', { exact: true }).click();
  await page.getByRole('button', { name: 'Problem', exact: true }).click();
}

async function clickSolve(page: Page) {
  // On narrow screens the result panel overlays the toolbar; dismiss it before retrying.
  if ((page.viewportSize()?.width ?? 1280) < 768 && await page.locator('.properties-close').isVisible()) {
    await page.locator('.properties-close').click();
  }
  await page.getByRole('button', { name: 'Solve', exact: true }).click();
}

test('solver: toolbar and menu imports support Nurikabe solving and impossible puzzles', { tag: '@production' }, async ({ page }) => {
  await importPuzzle(page, 'nurikabe/3/3/1g1i1g1', true);
  await clickSolve(page);
  await expect(page.getByText('Solved', { exact: true })).toBeVisible();
  await expect(page.locator('.solver-layer')).toBeVisible();
  await importPuzzle(page, 'nurikabe/2/2/1111');
  await clickSolve(page);
  await expect(page.getByText('No solution exists', { exact: true })).toBeVisible();
  await expect(page.locator('.solver-layer')).toHaveCount(0);
});

test('solver: retries after the first Wasm download fails', { tag: '@production' }, async ({ page, context }) => {
  const requests: string[] = [];
  let unavailable = true;
  await context.route('**/solver-kit/**/*.wasm', async route => {
    requests.push(new URL(route.request().url()).pathname);
    // Simulate a failed primary and fallback WASM on the first request.
    if (unavailable) await route.fulfill({ status: 503 });
    // On retry use the normal asset handler, including the offline build.
    else await route.fallback();
  });
  await importPuzzle(page);
  await clickSolve(page);
  await expect(page.getByText('Failed to solve', { exact: true })).toBeVisible();
  expect(requests).toContain('/solver-kit/pkg/solver_wasm_bg.wasm');
  expect(requests).toContain('/solver-kit/numlin/cspuz_solver_backend.wasm');
  unavailable = false;
  requests.length = 0;
  await clickSolve(page);
  await expect(page.getByText('Solved', { exact: true })).toBeVisible();
  expect(requests).toEqual(['/solver-kit/pkg/solver_wasm_bg.wasm']);
});

test('solver: displays confirmed cells for multiple solutions', { tag: '@production' }, async ({ page }) => {
  // The single-cell island forces two black neighbours; the size-four island has alternatives.
  await importPuzzle(page, 'nurikabe/3/3/1j4i');
  await clickSolve(page);
  await expect(page.getByText('Multiple solutions exist', { exact: true })).toBeVisible();
  await expect(page.locator('.solver-layer')).toBeVisible();
  await expect(page.locator('.solver-layer [fill="#F97316"]').first()).toBeVisible();
});

test('solver: bundled Heyawake respects room walls and loads the SDK on demand', { tag: '@production' }, async ({ page }) => {
  const resources: string[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.hostname === 'puzz.link' || url.pathname.startsWith('/solver-kit/')) resources.push(url.pathname);
  });
  await importPuzzle(page, 'heyawake/2/2/o8010');
  expect(resources).toEqual([]);
  await clickSolve(page);
  await expect(page.getByText('Solved', { exact: true })).toBeVisible();
  const mark = page.locator('.solver-layer rect, .solver-layer polygon');
  await expect(mark).toHaveCount(1);
  expect(resources).toContain('/solver-kit/sdk/v1/index.js');
  expect(resources).toContain('/solver-kit/pkg/solver_wasm_bg.wasm');
  expect(resources.every(url => url.startsWith('/solver-kit/'))).toBe(true);
});

test('solver: cancels loading and solves again with a fresh worker', { tag: '@production' }, async ({ page, context }) => {
  let started!: () => void;
  const requestStarted = new Promise<void>(resolve => { started = resolve; });
  let release!: () => void;
  const released = new Promise<void>(resolve => { release = resolve; });
  await context.route('**/solver-kit/pkg/solver_wasm_bg.wasm', async route => {
    started();
    await released;
    await route.abort();
  }, { times: 1 });
  try {
    await importPuzzle(page);
    await clickSolve(page);
    await requestStarted;
    await page.getByRole('button', { name: 'Cancel', exact: true }).last().click();
    await expect(page.getByRole('button', { name: 'Solve', exact: true })).toBeEnabled();
    await expect(page.locator('.solver-layer')).toHaveCount(0);
    release();
    await clickSolve(page);
    await expect(page.getByText('Solved', { exact: true })).toBeVisible();
  } finally {
    release();
  }
});

test('solver: displays worker startup errors and recovers on retry', { tag: '@production' }, async ({ page, context }) => {
  for (const script of ['/solver-kit/worker.js', '/solver-kit/sdk/cspuz-worker.js']) {
    await context.route('**' + script, route =>
      route.fulfill({ contentType: 'text/javascript', body: 'throw new Error("QA worker startup failure");' }),
    { times: 1 });
  }
  await importPuzzle(page);
  await clickSolve(page);
  await expect(page.getByText('Failed to solve', { exact: true })).toBeVisible();
  await expect(page.getByText(/Could not run the solver/)).toBeVisible();
  await clickSolve(page);
  await expect(page.getByText('Solved', { exact: true })).toBeVisible();
});

test('solver: solves Slitherlink and displays the complete loop', { tag: '@production' }, async ({ page }) => {
  await importPuzzle(page, 'slither/5/5/cbcbcddad');
  await clickSolve(page);
  await expect(page.getByText('Solved', { exact: true })).toBeVisible();
  await expect(page.locator('.solver-layer line')).toHaveCount(30);
});

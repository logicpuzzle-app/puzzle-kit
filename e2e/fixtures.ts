import { test as base, expect } from '@playwright/test';

// Check for uncaught exceptions and keep the editor's analytics offline during QA.
export const test = base.extend<{ runtimeErrors: string[] }>({
  runtimeErrors: [async ({ page, context, baseURL }, use) => {
    await context.route('**/*', route => {
      const local = new URL(route.request().url()).origin === new URL(baseURL!).origin;
      return local ? route.continue() : route.abort();
    });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.stack ?? error.message));
    await use(errors);
    expect(errors, 'Uncaught browser exceptions').toEqual([]);
  }, { auto: true }],
});

export { expect };

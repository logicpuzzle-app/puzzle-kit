import { defineConfig } from 'vitest/config';

// Only the opt-in command loads executable files from the installed pack.
export default defineConfig({
  test: {
    include: ['scripts/verify-shared-inputs.ts', 'scripts/verify-tapa.ts', 'scripts/verify-engine.ts', 'scripts/verify-branches.ts',
      'scripts/verify-catalog.ts', 'scripts/verify-violations.ts', 'scripts/verify-relation-feedback.ts', 'scripts/verify-solver-kit.ts',
      'scripts/verify-solver-presets.ts'],
    environment: 'jsdom',
    disableConsoleIntercept: true,
    testTimeout: 600_000,
    maxWorkers: 1,
  },
});

import { defineConfig } from 'vitest/config';

/** Runs only the M4.9 seed check (not in CI). See scripts/m49-seed-check.check.ts. */
export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['scripts/m49-seed-check.check.ts'],
  },
});

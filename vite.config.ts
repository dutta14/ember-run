/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { configDefaults } from 'vitest/config';
import solid from 'vite-plugin-solid';

/**
 * Production builds never emit a fixture: Vite emits a glob's `?url` files before the dead `import.meta.env.DEV`
 * branch around them is removed, so every `content/fixtures` or `assets/fixtures` import becomes an empty module here.
 */
const noFixtures = {
  name: 'ember-run:no-fixtures',
  apply: 'build' as const,
  enforce: 'pre' as const,
  load: (id: string) => (/\/(content|assets)\/fixtures\//.test(id) ? (id.includes('?url') ? 'export default ""' : 'null') : undefined),
};

export default defineConfig({
  base: './',
  plugins: [noFixtures, solid()],
  test: {
    environment: 'jsdom',
    globals: true,
    exclude: [...configDefaults.exclude, 'e2e/**'],
    setupFiles: ['./src/test-setup.ts'],
    // `vitest --changed` (the pre-push hook) follows imports; these files reach every test another way.
    forceRerunTriggers: [...configDefaults.forceRerunTriggers, '**/src/test-setup.ts', '**/tsconfig*.json', '**/package-lock.json'],
    server: { deps: { inline: [/solid-js/] } },
  },
  resolve: { conditions: ['development', 'browser'] },
});

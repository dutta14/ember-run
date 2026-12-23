import { defineConfig, devices } from '@playwright/test';

// Node global, declared here so the e2e tsconfig needs no @types/node.
declare const process: { platform: string; env: Record<string, string | undefined> };

if (process.env.GITHUB_ACTIONS !== 'true' || process.env.RUNNER_ENVIRONMENT !== 'github-hosted') {
  throw new Error('Playwright E2E runs only on GitHub-hosted CI. Use npm run typecheck:e2e locally.');
}

const PORT = 4324;
const glArgs = process.platform === 'darwin' ? ['--use-angle=metal'] : [];

export default defineConfig({
  testDir: 'e2e',
  // GPU-heavy real-time runs: keep parallelism low so frame pacing (and so the sim) stays realistic.
  workers: 2,
  fullyParallel: true,
  // One retry only to tell a flaky test from a consistent failure in the report: a test that needs it fails
  // the run (failOnFlakyTests). Tests set up and read state on exact sim steps (`__ember.onStep`), never on
  // whichever frame a Node-side read happens to land.
  retries: 1,
  failOnFlakyTests: true,
  timeout: 180_000,
  expect: {
    timeout: 15_000,
  },
  // `line` prints each failure as it happens, so a job cut off by its time limit still shows why tests failed.
  reporter: [['line'], ['github']],
  use: {
    baseURL: `http://localhost:${PORT}/`,
    viewport: { width: 1280, height: 720 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 720 },
        deviceScaleFactor: 1,
        launchOptions: { args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', '--disable-gpu-vsync', ...glArgs] },
      },
    },
  ],
  webServer: {
    command: `npx vite --config e2e/vite.e2e.config.ts --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});

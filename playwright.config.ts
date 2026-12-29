import { defineConfig, devices } from '@playwright/test';

// Node global, declared here so the e2e tsconfig needs no @types/node.
declare const process: { platform: string; env: Record<string, string | undefined> };

if (process.env.GITHUB_ACTIONS !== 'true' || process.env.RUNNER_ENVIRONMENT !== 'github-hosted') {
  throw new Error('Playwright E2E runs only on GitHub-hosted CI. Use npm run typecheck:e2e locally.');
}

const PORT = 4324;
// The Character Studio's own dev server (S1): `npm run studio`, fixed port.
const STUDIO_PORT = 5180;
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
  // `list` prints each failure as it happens (so a job cut off by its time limit still shows why) and every test's
  // duration, so a test creeping toward its timeout shows up in the log before it flakes.
  reporter: [['list'], ['github']],
  use: {
    baseURL: `http://localhost:${PORT}/`,
    viewport: { width: 1280, height: 720 },
    // Off: public CI never uploads traces or screenshots (docs/README.md "Definition of done"), and recording them
    // (a screenshot per action for the trace) costs real frames on software WebGL, which is what made slow tests flaky.
    trace: 'off',
    screenshot: 'off',
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: 'studio.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 720 },
        // Half-resolution drawing: CSS layout, breakpoints and every viewport are unchanged, but CI's software WebGL
        // fills a quarter of the pixels, so frames (and every Playwright action that waits on them) are ~4× cheaper.
        // No tier feature depends on resolution; the DPR-cap test opens its own 2× context.
        deviceScaleFactor: 0.5,
        launchOptions: { args: ['--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', '--disable-gpu-vsync', ...glArgs] },
      },
    },
    {
      name: 'studio',
      testMatch: 'studio.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: `http://localhost:${STUDIO_PORT}/`,
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 0.5,
        launchOptions: { args: ['--enable-unsafe-swiftshader', '--disable-gpu-vsync', ...glArgs] },
      },
    },
  ],
  webServer: [
    {
      command: `npx vite --config e2e/vite.e2e.config.ts --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}/`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'npm run studio',
      url: `http://localhost:${STUDIO_PORT}/`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});

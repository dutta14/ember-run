import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config';

/**
 * Dev server for the E2E suite: no HMR and no file watching, so an edit elsewhere in the repo
 * can't full-reload a page mid-test (that wipes `window.__ember`). Restart the run to pick up edits.
 */
export default mergeConfig(
  base,
  defineConfig({
    server: { hmr: false, watch: null },
  }),
);

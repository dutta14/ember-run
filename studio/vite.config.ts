import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { defineConfig, type Plugin, type ViteDevServer } from 'vite';
import solid from 'vite-plugin-solid';
import { saveMiddleware } from './saveServer';

const repo = fileURLToPath(new URL('..', import.meta.url));
const studio = fileURLToPath(new URL('.', import.meta.url));
const saveModule = fileURLToPath(new URL('../src/studio-api/save.node.ts', import.meta.url));
const configDir = fileURLToPath(new URL('../src/config/', import.meta.url));
// Its own dep-optimiser cache: sharing node_modules/.vite with another Vite server re-optimises under it (S1 decision 24).
const cacheDir = fileURLToPath(new URL('../node_modules/.vite-studio', import.meta.url));

type SaveModule = typeof import('../src/studio-api/save.node');

/** The save endpoints (`saveServer.ts`), with the writer loaded fresh per request so an edit to it needs no restart. */
function saveEndpoints(): Plugin {
  return {
    name: 'ember-run-studio:save',
    configureServer(server: ViteDevServer) {
      // After a write, drop every environment's cached transform of the written files, so a reload (and the writer's
      // next `locate`) reads what is on disk now, whenever the file watcher gets round to it.
      const refresh = (paths: string[]): void => {
        for (const rel of paths) {
          const abs = join(repo, rel);
          for (const env of Object.values(server.environments)) {
            for (const m of env.moduleGraph.getModulesByFile(abs) ?? []) env.moduleGraph.invalidateModule(m);
          }
        }
      };
      server.middlewares.use(saveMiddleware(async () => (await server.ssrLoadModule(saveModule)) as SaveModule, repo, refresh));
    },
    // A save rewrites `src/config/`; the page already holds those values live, so the change must not reload it
    // (S0 decision 11(4)). Vite still refreshes the modules (the watcher invalidates them first); only the update is
    // dropped. Ignoring the folder in the watcher instead left stale modules: a reload showed the old values and the
    // next save conflicted (S1 decision 26).
    hotUpdate({ file }) {
      if (file.startsWith(configDir)) return [];
    },
  };
}

/**
 * The Character Studio (S1): its own Vite root and port, never part of the game build. Saves write `src/config/`,
 * which must not hot-reload the page (S0 decision 11(4)): the studio already holds those values live.
 */
export default defineConfig({
  root: studio,
  base: './',
  plugins: [solid(), saveEndpoints()],
  cacheDir,
  server: {
    host: 'localhost',
    port: 5180,
    strictPort: true,
    fs: { allow: [repo] },
  },
  build: { outDir: 'dist', emptyOutDir: true },
  resolve: { conditions: ['development', 'browser'] },
});

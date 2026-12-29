import { fileURLToPath } from 'node:url';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin, type ViteDevServer } from 'vite';
import solid from 'vite-plugin-solid';
import type { SaveRequest } from '../src/studio-api/saveTypes';

const repo = fileURLToPath(new URL('..', import.meta.url));
const studio = fileURLToPath(new URL('.', import.meta.url));
const saveModule = fileURLToPath(new URL('../src/studio-api/save.node.ts', import.meta.url));

type SaveModule = typeof import('../src/studio-api/save.node');

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (c: string) => (body += c));
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function isRequest(x: unknown): x is SaveRequest {
  if (!x || typeof x !== 'object' || !Array.isArray((x as SaveRequest).changes)) return false;
  return (x as SaveRequest).changes.every((c) => typeof c?.key === 'string' && Number.isFinite(c.from) && Number.isFinite(c.to));
}

/**
 * The save endpoints (S1 architecture §5): `POST /save/preview` (dry run) and `POST /save`, both through
 * `src/studio-api/save.node.ts`, loaded fresh per request so an edit to it applies without a restart.
 */
function saveEndpoints(): Plugin {
  return {
    name: 'ember-run-studio:save',
    configureServer(server: ViteDevServer) {
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
        const url = req.url?.split('?')[0];
        if (req.method !== 'POST' || (url !== '/save/preview' && url !== '/save')) return next();
        res.setHeader('content-type', 'application/json');
        // Only the studio page may write: a page on another site can send a "simple" cross-site POST (text/plain, no
        // preflight), so require JSON (which forces a preflight) and refuse a foreign Origin.
        const origin = req.headers.origin;
        if (origin !== undefined && origin !== `http://${req.headers.host ?? ''}`) {
          res.statusCode = 403;
          res.end(JSON.stringify({ error: 'forbidden' }));
          return;
        }
        if (!req.headers['content-type']?.startsWith('application/json')) {
          res.statusCode = 415;
          res.end(JSON.stringify({ error: 'expected application/json' }));
          return;
        }
        try {
          const body: unknown = JSON.parse(await readBody(req));
          if (!isRequest(body)) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'bad request' }));
            return;
          }
          const mod = (await server.ssrLoadModule(saveModule)) as SaveModule;
          const out = url === '/save' ? mod.save(body, { root: repo }) : mod.previewSave(body, { root: repo });
          res.end(JSON.stringify(out));
        } catch (e) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }));
        }
      });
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
  server: {
    port: 5180,
    strictPort: true,
    fs: { allow: [repo] },
    watch: { ignored: ['**/src/config/**'] },
  },
  build: { outDir: 'dist', emptyOutDir: true },
  resolve: { conditions: ['development', 'browser'] },
});

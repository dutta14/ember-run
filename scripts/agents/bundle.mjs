import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** `src/agents` as a module: bundled for Node with Vite's SSR build (decision 9), as `scripts/m95-sim-perf.mjs` does. */
export async function loadAgents() {
  // One folder per process, so parallel batches (or a runner and its Node agent) never share a half-written bundle.
  const outDir = path.join(root, 'node_modules/.cache/agents', String(process.pid));
  mkdirSync(outDir, { recursive: true });
  try {
    await build({
      configFile: false,
      root,
      publicDir: false,
      logLevel: 'error',
      build: { ssr: path.join(root, 'src/agents/index.ts'), outDir, emptyOutDir: true, minify: false },
    });
    writeFileSync(path.join(outDir, 'package.json'), '{"type":"module"}');
    return await import(pathToFileURL(path.join(outDir, 'index.js')).href);
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
}

import { parseManifest, type Manifest } from './manifest.ts';
import { validateEntry } from './schema.ts';

/**
 * Every shipped visual entry, for the 3D renderer: `content/` but `audio/` (decision 12; sounds load through
 * `audioManifest.ts`, so this module and its files stay out of the main chunk). `withFixtures` (dev and test builds only) adds
 * `content/fixtures/`. Vite emits every file a glob matches, so the globs name exactly what may ship (architecture §5):
 * fixtures only in the DEV branch, which the production build eliminates, and `?url&no-inline` so no model is inlined
 * as base64. Only dev builds re-validate the entries, so the schema stays out of the production download.
 */
export function loadVisualManifest(withFixtures = import.meta.env.DEV): Manifest {
  const files = import.meta.glob<unknown>(['/content/**/*.json', '!/content/fixtures/**', '!/content/audio/**'], { eager: true, import: 'default' });
  const glbs = import.meta.glob<string>('/assets/{species,trees,props,refuges,scenery}/**/*.glb', { eager: true, query: '?url&no-inline', import: 'default' });
  const check = import.meta.env.DEV ? validateEntry : null;
  if (import.meta.env.DEV && withFixtures) {
    const devFiles = import.meta.glob<unknown>('/content/fixtures/**/*.json', { eager: true, import: 'default' });
    const devGlbs = import.meta.glob<string>('/assets/fixtures/**/*.glb', { eager: true, query: '?url&no-inline', import: 'default' });
    return parseManifest({ ...files, ...devFiles }, { ...glbs, ...devGlbs }, check);
  }
  return parseManifest(files, glbs, check);
}

import type { Manifest } from './manifest.ts';
import type { ContentEntry } from './schema.ts';

/**
 * Every shipped audio entry (`content/audio/`, sorted by path as Vite emits them), for the sound resolver both renderers
 * share (decision 12): its own module, so no visual entry reaches the 2D path. The files are trusted as committed:
 * `assets:check` and `manifest.test.ts` validate them, so the 2D path carries neither the schema nor the contract
 * tables (decision 44). Audio is procedural only (contract §15), so there are no files to resolve.
 */
export function loadAudioManifest(): Manifest {
  const files = import.meta.glob<ContentEntry>('/content/audio/*.json', { eager: true, import: 'default' });
  return { entries: Object.values(files), errors: [], urls: new Map() };
}

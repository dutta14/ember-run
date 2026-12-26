import { loadAudioManifest } from '../content/audioManifest';
import type { Manifest } from '../content/manifest';
import { ContentRegistry } from '../content/registry';
import { SOUNDS, type SoundDef, type SoundId } from './soundBank';

/** Audio entries are `sfx-<SoundId>` (contract v1.1, decision 6). */
const PREFIX = 'sfx-';

interface SoundTable {
  /** Each effect's recipe, by `SoundId`; an id with no entry has none. */
  readonly recipes: ReadonlyMap<SoundId, SoundDef>;
  /** Load problems: the manifest's, then one line per entry that names no recipe. */
  readonly errors: readonly string[];
}

const isSoundId = (name: string): name is SoundId => Object.hasOwn(SOUNDS, name);

/**
 * The one sound resolver (architecture §3.6): reads the audio entries through the registry and maps each `sfx-<id>` to
 * the sound bank's recipe. An entry naming no recipe is left out with one error line; it never throws.
 */
export function resolveSounds(manifest: Manifest): SoundTable {
  const registry = new ContentRegistry(manifest);
  const recipes = new Map<SoundId, SoundDef>();
  const errors = [...registry.errors];
  for (const id of registry.ids('audio')) {
    const name = id.slice(PREFIX.length);
    if (id.startsWith(PREFIX) && isSoundId(name)) recipes.set(name, SOUNDS[name]);
    // pm-spec §4: `<json>: sound "<id>" names no recipe`. The schema makes an entry's id its file name.
    else errors.push(`content/audio/${id}.json: sound "${id}" names no recipe`);
  }
  return { recipes, errors };
}

const SHIPPED = resolveSounds(loadAudioManifest());

/** The recipe live playback and the offline render play for `id`; undefined when no audio entry registers it. */
export function sound(id: SoundId): SoundDef | undefined {
  return SHIPPED.recipes.get(id);
}

/** The shipped audio entries' load problems; the 3D content loader reports them with its own (`content.errors`). */
export function soundErrors(): readonly string[] {
  return SHIPPED.errors;
}

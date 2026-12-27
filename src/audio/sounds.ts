import { loadAudioManifest } from '../content/audioManifest';
import type { Manifest } from '../content/manifest';
import { ContentRegistry } from '../content/registry';
import { SOUNDS, type SoundDef, type SoundId } from './soundBank';

/** Audio entries are `sfx-<sound-id>`: the `SoundId` in kebab case, since content ids are `[a-z0-9_-]` (contract v1.1). */
export const soundEntryId = (id: SoundId): string => `sfx-${id.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;

/** Entry id → the recipe it plays, built once from the sound bank. */
const BY_ENTRY: ReadonlyMap<string, SoundId> = new Map((Object.keys(SOUNDS) as SoundId[]).map((id) => [soundEntryId(id), id]));

interface SoundTable {
  /** Each effect's recipe, by `SoundId`; an id with no entry has none. */
  readonly recipes: ReadonlyMap<SoundId, SoundDef>;
  /** Load problems: the manifest's, then one line per entry that names no recipe. */
  readonly errors: readonly string[];
}

/**
 * The one sound resolver (architecture §3.6): reads the audio entries through the registry and maps each `sfx-<sound-id>` to
 * the sound bank's recipe. An entry naming no recipe is left out with one error line; it never throws.
 */
export function resolveSounds(manifest: Manifest): SoundTable {
  const registry = new ContentRegistry(manifest);
  const recipes = new Map<SoundId, SoundDef>();
  const errors = [...registry.errors];
  for (const id of registry.ids('audio')) {
    const name = BY_ENTRY.get(id);
    if (name !== undefined) recipes.set(name, SOUNDS[name]);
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

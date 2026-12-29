import { ANIMALS, changedKeys, markSaved, savedValueOf, setValue as writeValue, tunables, valueOf, type Animal } from './registry';
import { Stage, type StageOptions } from './stage';

/**
 * The studio's one door into the game (S1 architecture §2): the browser app imports this module and nothing else from
 * `src/`. The save writer (`save.node.ts`) runs in the dev server, never here.
 */

export { ANIMALS, PARTS, SECTIONS, placementOf, savedValueOf, tunables, valueOf, changedKeys } from './registry';
export type { Animal, Part, Placement, Section, Tunable } from './registry';
export { STATE_IDS, isAvailable, states } from './states';
export type { StateId, StateInfo } from './states';
export { LIGHT_IDS, TIERS, lights } from './lights';
export type { LightId, LightInfo, Tier } from './lights';
export { Stage, defaultOrbit } from './stage';
export type { Orbit, StageOptions } from './stage';
export type { SaveChange, SaveConflict, SaveFile, SavePreview, SaveRequest, SaveResult } from './saveTypes';

const stages = new Set<Stage>();

export function animals(): readonly Animal[] {
  return ANIMALS;
}

/** A stage on `canvas`; it rebuilds itself when `setValue` changes a value it reads at construction. */
export async function createStage(canvas: HTMLCanvasElement, o: StageOptions = {}): Promise<Stage> {
  const s = await Stage.create(canvas, o);
  stages.add(s);
  return s;
}

export function disposeStage(s: Stage): void {
  stages.delete(s);
  s.dispose();
}

/** Writes the live value (what the stages draw) and rebuilds the live stages; nothing is saved. */
export function setValue(key: string, v: number): Promise<void> {
  writeValue(key, v);
  return Promise.all([...stages].filter((s) => s.mode === 'live').map((s) => s.invalidate())).then(() => undefined);
}

/** The keys changed since the last save, with the live value of each: what a save would write. */
export function pendingChanges(): { key: string; from: number; to: number }[] {
  return changedKeys().map((key) => ({ key, from: savedValueOf(key), to: valueOf(key) }));
}

/** After a save: the written values are now the saved ones, and the saved stages redraw them. */
export function saved(values: Readonly<Record<string, number>>): Promise<void> {
  markSaved(values);
  return Promise.all([...stages].filter((s) => s.mode === 'saved').map((s) => s.invalidate())).then(() => undefined);
}

/** Every value any animal shows, once (for the whole-studio search and the save summary). */
export function allTunables(): ReturnType<typeof tunables> {
  const seen = new Set<string>();
  return ANIMALS.flatMap((a) => tunables(a)).filter((t) => (seen.has(t.key) ? false : (seen.add(t.key), true)));
}

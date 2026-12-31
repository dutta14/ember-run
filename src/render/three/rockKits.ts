import type { Tier } from '../../content/contract';
import type { RockFormation } from '../shared/rockShelter';
import type { ContentLoader } from './content/loader';
import { ContentSlot } from './content/slot';
import type { ContentHandle, ModelContent, RockKitPlacer } from './content/types';

/** The content id each rock formation's kit is (M9.982 architecture §2). */
export const ROCK_KIT_IDS: Readonly<Record<RockFormation, string>> = { pile: 'refuge-rock-pile', knoll: 'refuge-rock-knoll' };

/** A loaded rock kit handle. */
export type RockKitHandle = ContentHandle & ModelContent & { readonly rockKit: RockKitPlacer };

const FORMATIONS = Object.keys(ROCK_KIT_IDS) as RockFormation[];

/**
 * The refuge rock kits (M9.982 decision 10): one slot per formation, loaded the first time the world holds a rock of
 * that formation, at the display's tier. A kit the manifest lacks (or a debug swap's fixture, `loader.source`) is never
 * requested; while one is missing, loading or failed, `ready` is null and the code-built stand-in draws (decision 10). A tier change
 * keeps the loaded kit drawing until the new one lands; `onSwap` then drops the rocks built from the old one before
 * it is released.
 */
export class RockKits {
  private readonly slots: Partial<Record<RockFormation, ContentSlot>> = {};
  private readonly wrong = new Set<RockFormation>();

  constructor(
    private readonly loader: ContentLoader,
    onSwap: (formation: RockFormation, prev: ContentHandle | null) => void,
  ) {
    for (const f of FORMATIONS) {
      const id = loader.source(ROCK_KIT_IDS[f]);
      if (loader.registry.get(id)) this.slots[f] = new ContentSlot(loader, id, (_next, prev) => onSwap(f, prev));
    }
  }

  /** Load (or move to) `formation`'s kit at `tier`; a no-op once asked for that tier, or with no kit. */
  request(formation: RockFormation, tier: Tier): void {
    this.slots[formation]?.request(tier);
  }

  /** `formation`'s loaded kit, or null while it's missing, loading, failed or not a rock kit. */
  ready(formation: RockFormation): RockKitHandle | null {
    const h = this.slots[formation]?.current;
    if (!h) return null;
    if (h.form === 'model' && h.rockKit) return h as RockKitHandle;
    if (!this.wrong.has(formation)) {
      this.wrong.add(formation);
      this.loader.note(`${h.id}: the ${formation} rock accepts a refuge rock kit (contract 2 "parts"), got a ${h.form}`);
    }
    return null;
  }

  /** `kit` loaded but couldn't build a `formation` rock: one loader line per kit and tier (pm-spec 25, QA R2 row 9). */
  refused(formation: RockFormation, kit: ContentHandle): void {
    // Named as the loader's own lines name a tier ("High"); `loader.ts` imports this module, so not its map.
    const tier = kit.tier.charAt(0).toUpperCase() + kit.tier.slice(1);
    this.loader.note(`${kit.id} ${tier}: the kit can't build a ${formation} rock; the stand-in draws it`);
  }

  dispose(): void {
    for (const f of FORMATIONS) this.slots[f]?.dispose();
  }
}

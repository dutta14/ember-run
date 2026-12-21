import { createRefuge, type Refuge } from './refuges';
import type { RefugeDef, Terrain } from './terrain';

/**
 * Every refuge in the run, looked up by id (A9), never by array position. Terrain refuges keep
 * their generation ids (0, 1, …); runtime refuges (meadows) take ids from `RUNTIME_ID_BASE` up.
 * Iteration is in x0 order, so "leftmost sheltering" and "next ahead" scans stay simple.
 */
/** A9: ids at and above this are runtime refuges (any kind), after every terrain id. */
export const RUNTIME_ID_BASE = 100000;

export class RefugeRegistry implements Iterable<Refuge> {
  private readonly byId = new Map<number, Refuge>();
  private readonly list: Refuge[] = [];
  private synced = 0;
  private nextId: number = RUNTIME_ID_BASE;

  get(id: number): Refuge | undefined {
    return this.byId.get(id);
  }

  /** All refuges, sorted by x0 (read-only view; don't hold it across steps). */
  all(): readonly Refuge[] {
    return this.list;
  }

  get size(): number {
    return this.list.length;
  }

  [Symbol.iterator](): Iterator<Refuge> {
    return this.list[Symbol.iterator]();
  }

  /** The next runtime id (what `add` will accept for a runtime def). */
  peekRuntimeId(): number {
    return this.nextId;
  }

  add(def: RefugeDef): Refuge {
    if (this.byId.has(def.id)) throw new Error(`duplicate refuge id ${def.id}`);
    if (def.id >= RUNTIME_ID_BASE) this.nextId = Math.max(this.nextId, def.id + 1);
    const r = createRefuge(def);
    this.byId.set(def.id, r);
    let i = this.list.length;
    while (i > 0 && (this.list[i - 1]?.def.x0 ?? -Infinity) > def.x0) i--;
    this.list.splice(i, 0, r);
    return r;
  }

  /** Drop a refuge (an idle meadow retiring, PM AC33). Returns whether it existed. */
  remove(id: number): boolean {
    const r = this.byId.get(id);
    if (!r) return false;
    this.byId.delete(id);
    this.list.splice(this.list.indexOf(r), 1);
    return true;
  }

  /** Pull newly generated terrain refuges in. */
  sync(terrain: Terrain): void {
    while (this.synced < terrain.refuges.length) {
      const def = terrain.refuges[this.synced++];
      if (def) this.add(def);
    }
  }

  /** Refuge whose span holds column `col`, or null. */
  atCol(col: number): Refuge | null {
    for (const r of this.list) {
      if (col >= r.def.x0 && col < r.def.x1) return r;
      if (r.def.x0 > col) break;
    }
    return null;
  }
}

/** Read-only id lookup (what renderers need to place sheltered animals). */
export type RefugeLookup = Pick<RefugeRegistry, 'get'>;

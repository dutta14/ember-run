import { Group, Mesh, type MeshLambertMaterial, type Object3D } from 'three';
import type { RefugeDef, RefugeDefOf } from '../../sim/terrain';
import type { HandleOf } from './content/kit';
import { onScreen } from './content/onScreen';
import type { ContentInstance } from './content/types';
import { tierOfCaps, type Frame } from './frame';
import { applyMood } from './look';
import type { LookMood } from './look/types';
import type { FogUniforms } from './materials';
import { fitRock } from './refugeKinds/rockFit';
import { rockMaterial } from './refugeKinds/rockMaterial';
import { REFUGE_GROUND_3D } from '../../config/look/three/refuges';
import { RENDER3D } from '../../config/look/camera';
import type { QualityTier } from '../types';
import type { BaseHeightSource } from './terrain';

interface Placed {
  readonly node: Object3D;
  readonly inst: ContentInstance;
}

/**
 * The rock refuge's outcrop: one copy of the `refuge-rock` content per rock refuge, placed when it comes into view
 * and dropped when far behind. The procedural rock is built for each refuge into a mesh carrying this layer's
 * material; an authored rock (a `?swap=` fixture today) is fitted to it (`fitRock`) and draws its own look.
 */
export class RefugeGround {
  readonly group = new Group();
  /**
   * The rock material with its shader detail (High, Medium), decision 67; the plain one (Low) is made on first use, so
   * construction keeps the material order render parity pins.
   */
  private readonly mat: MeshLambertMaterial;
  private plain: MeshLambertMaterial | null = null;
  private readonly placed = new Map<number, Placed>();
  private readonly mood: LookMood = { n: 0, s: 0, soak: 0, bgL: null, dt: 0 };
  private nShown = 0;
  /** The tier the procedural rocks are built at (from `f.caps`); a change rebuilds them (M9.98, D13). */
  private detail: QualityTier = 'high';
  /** The actors' base scale the rocks are built for (decision 66); a change rebuilds them. */
  private actorBase: number = RENDER3D.ACTOR_SCALE;
  private ground: BaseHeightSource | null = null;
  /** The base height: an outcrop is built once, often before its columns are generated (`heightAt` would clamp there). */
  private readonly footAt = (x: number): number => this.ground?.baseHeight(x) ?? 0;
  private readonly tally = (p: Placed): void => {
    if (onScreen(p.node)) this.nShown++;
  };

  constructor(
    private readonly fog: FogUniforms,
    private rock: HandleOf<'model'>,
  ) {
    this.mat = rockMaterial(fog, true);
    this.group.name = 'refuge-ground';
  }

  update(f: Frame | null, defs: Iterable<RefugeDef>, left: number, right: number, actorBase = this.actorBase): void {
    if (f) {
      const tier = tierOfCaps(f.caps);
      if ((tier !== this.detail || actorBase !== this.actorBase) && this.rock.kind === 'procedural') this.reset();
      this.detail = tier;
      this.actorBase = actorBase;
      this.ground = f.world.terrain;
    }
    const keep = new Set<number>();
    for (const d of defs) {
      if (d.kind !== 'rock' || d.x1 < left - REFUGE_GROUND_3D.BEHIND || d.x0 > right + REFUGE_GROUND_3D.AHEAD) continue;
      keep.add(d.id);
      if (!this.placed.has(d.id)) this.placed.set(d.id, this.place(d));
    }
    for (const [id, p] of this.placed) {
      if (keep.has(id)) continue;
      this.group.remove(p.node);
      p.inst.dispose();
      this.placed.delete(id);
    }
    if (!f || this.rock.kind === 'procedural') return;
    this.mood.n = f.n;
    this.mood.s = f.title ? 0 : f.weather.smoke;
    this.mood.dt = f.dt;
    applyMood(this.rock.look, this.mood);
  }

  /** Rocks placed now (debug `content.drawn`). */
  get count(): number {
    return this.placed.size;
  }

  /** Placed rocks the renderer reaches with a visible mesh (no allocation: it runs every play frame). */
  get shown(): number {
    this.nShown = 0;
    this.placed.forEach(this.tally);
    return this.nShown;
  }

  /** An authored rock's tier swap: every copy is dropped and the next update places the new tier's. */
  redraw(h: HandleOf<'model'>): void {
    this.reset();
    this.rock = h;
  }

  reset(): void {
    this.update(null, [], 0, 0);
  }

  dispose(): void {
    this.reset();
    this.mat.dispose();
    this.plain?.dispose();
  }

  private place(d: RefugeDefOf<'rock'>): Placed {
    const procedural = this.rock.kind === 'procedural';
    const mat = this.detail === 'low' ? (this.plain ??= rockMaterial(this.fog, false)) : this.mat;
    const node = procedural ? new Mesh(undefined, mat) : new Group();
    const inst = this.rock.instantiate(node, { def: d, detail: this.detail, actorBase: this.actorBase, footAt: this.footAt });
    if (!procedural) fitRock(node, d);
    node.traverse((o) => {
      if (o instanceof Mesh && !o.userData.noShadow) o.castShadow = o.receiveShadow = true;
    });
    this.group.add(node);
    return { node, inst };
  }
}

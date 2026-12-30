import { Group, InstancedMesh, Mesh, type MeshLambertMaterial, type Object3D, type Texture } from 'three';
import type { RefugeDef, RefugeDefOf } from '../../sim/terrain';
import type { HandleOf } from './content/kit';
import type { ContentLoader } from './content/loader';
import { onScreen } from './content/onScreen';
import type { ContentHandle, ContentInstance, RockPlacement } from './content/types';
import { tierOfCaps, type Frame } from './frame';
import { applyMood } from './look';
import type { LookMood } from './look/types';
import type { FogUniforms } from './materials';
import { fitRock } from './refugeKinds/rockFit';
import { rockMaterial } from './refugeKinds/rockMaterial';
import { REFUGE_GROUND_3D, ROCK_KIT_3D } from '../../config/look/three/refuges';
import { RENDER3D } from '../../config/look/camera';
import type { RockFact, RockKitFact } from '../diagnostics';
import type { QualityTier } from '../types';
import type { BaseHeightSource } from './terrain';
import { rockFormation, type RockFormation } from '../shared/rockShelter';
import { RockKits } from './rockKits';

const tex = (t: Texture | null): { px: number; space: string } | null => {
  const img = t?.image as { width?: number } | undefined;
  return t ? { px: img?.width ?? 0, space: t.colorSpace } : null;
};

/** A kit rock's pieces as drawn (debug `content.rocks`, decision 46). */
function kitFact(tier: string, node: Object3D): RockKitFact {
  let m: MeshLambertMaterial | null = null;
  let uv = true;
  let tangent = true;
  let pieceDraws = 0;
  node.traverse((o) => {
    if (!(o instanceof InstancedMesh) || !o.name.startsWith('rock-')) return;
    pieceDraws++;
    m ??= o.material as MeshLambertMaterial;
    uv &&= !!o.geometry.getAttribute('uv');
    tangent &&= !!o.geometry.getAttribute('tangent');
  });
  const lit = m as MeshLambertMaterial | null;
  const n = lit?.normalMap ?? null;
  return {
    tier,
    map: tex(lit?.map ?? null),
    normalMap: n && lit ? { ...(tex(n) as { px: number; space: string }), scale: [lit.normalScale.x, lit.normalScale.y] } : null,
    uv: pieceDraws > 0 && uv,
    tangent: pieceDraws > 0 && tangent,
    pieceDraws,
  };
}

interface Placed {
  readonly node: Object3D;
  readonly inst: ContentInstance;
  readonly formation: RockFormation;
  /** The rock kit it was built from (M9.982), or null for the `refuge-rock` content (procedural or a swap). */
  readonly kit: ContentHandle | null;
  /** A kit rock's mouth sockets (world x). */
  readonly mouth: readonly [number, number] | null;
}


/**
 * The rock refuge's outcrop: one copy per rock refuge, placed when it comes into view and dropped when far behind.
 * With its formation's rock kit loaded (M9.982, `RockKits`), a rock is assembled from the kit's pieces; otherwise it is
 * the `refuge-rock` content: the procedural rock, built for each refuge into a mesh carrying this layer's material, or
 * an authored rock (a `?swap=` fixture) fitted to it (`fitRock`) with its own look. A rock keeps the look it was placed
 * with until it leaves (decision 10), a tier or scale rebuild, or its kit's tier swap; one placed while its kit loaded takes
 * the kit when it arrives if the rock is still out of sight (decision 40).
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

  private readonly kits: RockKits | null;

  /** `loader`: where the rock kits load from (none: every rock is the `refuge-rock` content). */
  constructor(
    private readonly fog: FogUniforms,
    private rock: HandleOf<'model'>,
    loader?: ContentLoader,
  ) {
    this.mat = rockMaterial(fog, true);
    this.group.name = 'refuge-ground';
    this.kits = loader ? new RockKits(loader, (_f, prev) => this.dropBuiltFrom(prev)) : null;
  }

  update(f: Frame | null, defs: Iterable<RefugeDef>, left: number, right: number, actorBase = this.actorBase): void {
    if (f) {
      const tier = tierOfCaps(f.caps);
      if ((tier !== this.detail || actorBase !== this.actorBase) && (this.rock.kind === 'procedural' || this.kits)) this.reset();
      this.detail = tier;
      this.actorBase = actorBase;
      this.ground = f.world.terrain;
    }
    const keep = new Set<number>();
    for (const d of defs) {
      if (d.kind !== 'rock' || d.x1 < left - REFUGE_GROUND_3D.BEHIND) continue;
      // Every rock the world holds ahead asks for its kit, so it has loaded by the time the rock is placed.
      if (f) this.kits?.request(rockFormation(d), this.detail);
      if (d.x0 > right + REFUGE_GROUND_3D.AHEAD) continue;
      keep.add(d.id);
      const p = this.placed.get(d.id);
      if (!p) this.placed.set(d.id, this.place(d));
      // Placed while its kit loaded and still out of sight (wings and all): it takes the kit now, unseen (decision 40).
      else if (!p.kit && d.x0 - ROCK_KIT_3D.OVERHANG_M > right && this.kits?.ready(rockFormation(d))) {
        this.drop(d.id, p);
        this.placed.set(d.id, this.place(d));
      }
    }
    for (const [id, p] of this.placed) if (!keep.has(id)) this.drop(id, p);
    if (!f) return;
    const pile = this.kits?.ready('pile');
    const knoll = this.kits?.ready('knoll');
    const authored = this.rock.kind !== 'procedural';
    if (!authored && !pile && !knoll) return;
    this.mood.n = f.n;
    this.mood.s = f.title ? 0 : f.weather.smoke;
    this.mood.dt = f.dt;
    if (authored) applyMood(this.rock.look, this.mood);
    if (pile) applyMood(pile.look, this.mood);
    if (knoll) applyMood(knoll.look, this.mood);
  }

  /** Every placed rock: its formation, look and mouth sockets (debug `content.rocks`, pm-spec 26). */
  facts(): RockFact[] {
    return [...this.placed].map(([id, p]) => ({
      id,
      formation: p.formation,
      look: p.kit ? 'kit' : 'procedural',
      sockets: p.mouth ? [p.mouth[0], p.mouth[1]] : null,
      ...(p.kit ? { kit: kitFact(p.kit.tier, p.node) } : {}),
    }));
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
    this.kits?.dispose();
    this.mat.dispose();
    this.plain?.dispose();
  }

  private drop(id: number, p: Placed): void {
    this.group.remove(p.node);
    p.inst.dispose();
    this.placed.delete(id);
  }

  /** A kit moved to another tier: the rocks built from the old one go now (it is released next); the next update rebuilds them. */
  private dropBuiltFrom(prev: ContentHandle | null): void {
    for (const [id, p] of this.placed) if (p.kit && p.kit === prev) this.drop(id, p);
  }

  private place(d: RefugeDefOf<'rock'>): Placed {
    const at: RockPlacement = { def: d, detail: this.detail, actorBase: this.actorBase, footAt: this.footAt };
    const formation = rockFormation(d);
    const kit = this.kits?.ready(formation) ?? null;
    if (kit) {
      const node = new Group();
      const inst = kit.rockKit.place(node, at);
      if (inst) return this.seat({ node, inst, formation, kit, mouth: inst.mouth });
    }
    const procedural = this.rock.kind === 'procedural';
    const mat = this.detail === 'low' ? (this.plain ??= rockMaterial(this.fog, false)) : this.mat;
    const node = procedural ? new Mesh(undefined, mat) : new Group();
    const inst = this.rock.instantiate(node, at);
    if (!procedural) fitRock(node, d);
    return this.seat({ node, inst, formation, kit: null, mouth: null });
  }

  private seat(p: Placed): Placed {
    p.node.traverse((o) => {
      if (o instanceof Mesh && !o.userData.noShadow) o.castShadow = o.receiveShadow = true;
    });
    this.group.add(p.node);
    return p;
  }
}

import { Box3, Group, InstancedMesh, Mesh, type MeshLambertMaterial, type Object3D, type Texture } from 'three';
import type { RefugeDef, RefugeDefOf } from '../../sim/terrain';
import type { ContentLoader } from './content/loader';
import { onScreen } from './content/onScreen';
import type { ContentHandle, ContentInstance, RockKitPlacer, RockPlacement } from './content/types';
import { tierOfCaps, type Frame } from './frame';
import { applyMood } from './look';
import type { LookMood } from './look/types';
import type { FogUniforms } from './materials';
import { rockStandIn } from './refugeKinds/rockStandIn';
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
  let core: string | null = null;
  node.traverse((o) => {
    if (!(o instanceof InstancedMesh) || !o.name.startsWith('rock-')) return;
    pieceDraws++;
    if (o.name.startsWith('rock-core_')) core = o.name.slice(5);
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
    core,
    top: +new Box3().setFromObject(node).max.y.toFixed(2),
  };
}

interface Placed {
  readonly node: Object3D;
  readonly inst: ContentInstance;
  readonly formation: RockFormation;
  /** The rock kit it was built from (M9.982), or null for the code-built stand-in (decision 10). */
  readonly kit: ContentHandle | null;
  /** A loaded kit that couldn't build this rock (QA R2 row 8): the rock keeps its stand-in until that kit is replaced. */
  readonly refused: ContentHandle | null;
  /** The rock's mouth sockets (world x). */
  readonly mouth: readonly [number, number];
}


/**
 * The rock refuge's outcrop: one copy per rock refuge, placed when it comes into view and dropped when far behind.
 * With its formation's rock kit loaded (M9.982, `RockKits`), a rock is assembled from the kit's pieces; while the kit is
 * missing, loading or failed it is the code-built stand-in (decision 10, `rockStandIn`): the same assembly from plain
 * boxes, with the full dressing. A rock keeps the look it was placed with until it leaves, a tier or scale rebuild, or
 * its kit's tier swap; one placed while its kit loaded takes the kit when it arrives if the rock is still out of sight
 * (decision 40).
 */
export class RefugeGround {
  readonly group = new Group();
  /** Each formation's stand-in, made on first use. */
  private readonly standIns: Partial<Record<RockFormation, RockKitPlacer & { dispose(): void }>> = {};
  private readonly placed = new Map<number, Placed>();
  private readonly mood: LookMood = { n: 0, s: 0, soak: 0, bgL: null, dt: 0 };
  private nShown = 0;
  /** The tier the rocks are built at (from `f.caps`); a change rebuilds them (M9.98, D13). */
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

  /** `loader`: where the rock kits load from (none: every rock is the stand-in). */
  constructor(
    private readonly fog: FogUniforms,
    loader?: ContentLoader,
  ) {
    this.group.name = 'refuge-ground';
    this.kits = loader ? new RockKits(loader, (_f, prev) => this.dropBuiltFrom(prev)) : null;
  }

  update(f: Frame | null, defs: Iterable<RefugeDef>, left: number, right: number, actorBase = this.actorBase): void {
    if (f) {
      const tier = tierOfCaps(f.caps);
      if (tier !== this.detail || actorBase !== this.actorBase) this.reset();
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
      else if (!p.kit && d.x0 - ROCK_KIT_3D.OVERHANG_M > right) {
        const kit = this.kits?.ready(rockFormation(d));
        if (kit && kit !== p.refused) {
          this.drop(d.id, p);
          this.placed.set(d.id, this.place(d));
        }
      }
    }
    for (const [id, p] of this.placed) if (!keep.has(id)) this.drop(id, p);
    if (!f) return;
    const pile = this.kits?.ready('pile');
    const knoll = this.kits?.ready('knoll');
    if (!pile && !knoll) return;
    this.mood.n = f.n;
    this.mood.s = f.title ? 0 : f.weather.smoke;
    this.mood.dt = f.dt;
    if (pile) applyMood(pile.look, this.mood);
    if (knoll) applyMood(knoll.look, this.mood);
  }

  /** Each formation's ready kit tier, or null (debug `content.rockKits`, decision 60). */
  kitFacts(): Record<RockFormation, string | null> {
    return { pile: this.kits?.ready('pile')?.tier ?? null, knoll: this.kits?.ready('knoll')?.tier ?? null };
  }

  /** Every placed rock: its formation, look and mouth sockets (debug `content.rocks`, pm-spec 26). */
  facts(): RockFact[] {
    return [...this.placed].map(([id, p]) => ({
      id,
      formation: p.formation,
      look: p.kit ? 'kit' : 'stand-in',
      sockets: [p.mouth[0], p.mouth[1]],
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

  reset(): void {
    this.update(null, [], 0, 0);
  }

  dispose(): void {
    this.reset();
    this.kits?.dispose();
    for (const s of Object.values(this.standIns)) s.dispose();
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
      if (inst) return this.seat({ node, inst, formation, kit, refused: null, mouth: inst.mouth });
      this.kits?.refused(formation, kit);
    }
    const node = new Group();
    const inst = (this.standIns[formation] ??= rockStandIn({ fog: this.fog }, formation)).place(node, at);
    // The stand-in's boxes are sized to build every plannable rock (`rockStandIn.test.ts`).
    if (!inst) throw new Error(`the ${formation} stand-in can't build rock ${d.id}`);
    return this.seat({ node, inst, formation, kit: null, refused: kit, mouth: inst.mouth });
  }

  private seat(p: Placed): Placed {
    p.node.traverse((o) => {
      if (o instanceof Mesh && !o.userData.noShadow) o.castShadow = o.receiveShadow = true;
    });
    this.group.add(p.node);
    return p;
  }
}

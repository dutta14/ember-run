import { Color, Group, Vector4, type Mesh, type MeshLambertMaterial, type Object3D, type Vector3 } from 'three';
import type { Drift } from '../../../sim/embers';
import type { LeaverFact, ShelterFact } from '../../diagnostics';
import type { Rabbit } from '../../../sim/followers';
import type { RefugeLookup } from '../../../sim/refugeRegistry';
import { mapSpecies, SPECIES, SPECIES_ORDER, type Species } from '../../../sim/species';
import { ActorFx, MAX_FX } from '../actorsFx';
import { LegacyHalo } from '../actorsHalo';
import { ActorWater } from '../actorsWater';
import { Batch } from '../batch';
import { ofForm } from '../content/kit';
import type { ContentLoader } from '../content/loader';
import { rootUse } from '../content/onScreen';
import { ContentTiers } from '../content/tiers';
import type { ContentHandle } from '../content/types';
import type { Frame } from '../frame';
import { applyMood, createActorLook, lookSnapshot, uniformSnapshot, type ActorLook, type Ember } from '../look';
import type { ActorUniforms, FogUniforms } from '../materials';
import { FOLLOWER_RIG } from '../species/followerRig';
import { FOLLOWER_MOTION, type FollowerId } from '../species/motion';
import { restPose } from '../species/types';
import { RIDE_SEATS } from '../species/owlMotion';
import { SpeciesInstances } from '../species/instances';
import { drawnUse, SkinnedFollowers, type DrawnOf, type FollowerDraw } from './followerDraw';
import { FollowerMotion } from './followers';
import { FoxActor } from './fox';
import { MAX_RABBITS, uniformsOf, type ActorInput, type ActorParts } from './parts';
import { pushBackdrops } from './backdrops';
import { Riders } from './riders';
import { PARTS_3D, ACTORS_VIEW_3D } from '../../../config/look/actors/stage';
import { MATERIALS_3D } from '../../../config/look/three/scene';

/**
 * Every actor's view (architecture §3.5): the fox (`FoxActor`), the followers (`FollowerMotion` over one `FollowerDraw`
 * per species), riders and swoops (`Riders`), and the shared effect batches, water and looks. Built after the critical
 * content is preloaded, from the handles each id draws, in the pre-M9 allocation and `group.add` order (render parity).
 */
export class ActorsView {
  readonly group = new Group();
  readonly uniforms: ActorUniforms;
  readonly rabbitUniforms: ActorUniforms = uniformsOf({ uEmber: { value: new Vector4() }, uEmberCol: { value: new Color() } });
  readonly glows: Batch;
  readonly shadows: Batch;
  readonly rings: Batch;
  /** R5b local backdrops: one soft dark camera-facing sprite per exposed actor (+1 draw, 0 in calm). */
  readonly backdrops: Batch;
  /** LegacyHalo: only built while `?halo=1` (null otherwise); see actorsHalo.ts. */
  readonly halo: LegacyHalo | null;
  /** M4.5 A1: sensed background luminance per actor key (ContrastSensor), set by the renderer; null → fallback curve. */
  sensedBgL: ReadonlyMap<string, number> | null = null;
  readonly fox: FoxActor;
  /** Each follower family's look (a `model` handle's own; an authored tier swap replaces it). */
  readonly looks: Record<Species, ActorLook>;
  /** One draw per species (instanced batch, or skinned copies for a `model` handle). */
  readonly species: Readonly<Record<Species, FollowerDraw>>;
  private readonly parentLook: ActorLook;
  private readonly extras: readonly FollowerDraw[];
  private readonly water: ActorWater;
  private readonly fxs: ActorFx;
  private readonly parts: ActorParts;
  /** The four effect batches, in begin/end order. */
  private readonly batches: readonly Batch[];
  private readonly followers: FollowerMotion;
  /** Each drawn content id's tier, and an authored entry's tier swap (M9 decision 31). */
  readonly tiers: ContentTiers;
  /** Every follower id's draw (species and parent owl), for `drawnOf`. */
  private readonly draws = new Map<string, FollowerDraw>();
  private time = 0;
  /** Smoothed fire nearness of the most exposed drawn follower (drives the follower look and halo). */
  private rabbitN = 0;
  /** Puts the looks and uniforms back as built (P19). */
  private readonly restore: () => void;

  constructor(fog: FogUniforms, time: { value: number }, haloOn: boolean, loader: ContentLoader, ember: Ember) {
    this.uniforms = uniformsOf(ember);
    // ── LegacyHalo (delete with actorsHalo.ts) ──
    const halo = (this.halo = haloOn ? new LegacyHalo() : null);
    const foxHandle = ofForm(loader.claim('fox'), 'model');
    this.fox = new FoxActor(loader.registry, foxHandle, halo?.fox ?? null, this.uniforms);
    // Every follower family is a skinned model (M9.985): its handle owns its look.
    const sp = mapSpecies((k) => ofForm(loader.claim(k), 'model'));
    const parentHandles: [FollowerId, ContentHandle][] = [];
    this.looks = mapSpecies((k) => sp[k].look);
    this.parentLook = createActorLook(fog, FOLLOWER_MOTION['parent-owl'].look ?? MATERIALS_3D.DEFAULT_LOOK_SPEC, this.rabbitUniforms, 'parent', false);
    this.group.add(this.fox.root);
    // Carried animals ride in their species' own draw (no extra draws), with its line and halo.
    const skinned = mapSpecies((k) => {
      const h = sp[k];
      const cap = MAX_RABBITS + (SPECIES[k].carried ? RIDE_SEATS.length : 0);
      return new SkinnedFollowers(h, FOLLOWER_MOTION[k], cap, this.group, loader.registry.get(h.id)?.heightM ?? 1, FOLLOWER_RIG[k], halo?.animal ?? null);
    });
    this.species = skinned;
    const parentMat: MeshLambertMaterial = this.parentLook.lit;
    parentMat.alphaHash = true;
    const parents = mapSpecies((k) => {
      const id = FOLLOWER_MOTION[k].parent;
      if (!id) return null;
      const h = loader.claim(id);
      parentHandles.push([id, h]);
      if (h.form !== 'batch') return null;
      const draw = new SpeciesInstances(h.parts, { lit: parentMat, outline: null, halo: null }, 4);
      this.draws.set(id, draw);
      return draw;
    });
    for (const k of SPECIES_ORDER) this.draws.set(k, this.species[k]);
    this.extras = SPECIES_ORDER.map((k) => parents[k]).filter((s): s is SpeciesInstances => s !== null);
    for (const set of [...SPECIES_ORDER.map((k) => this.species[k]), ...this.extras]) for (const m of set.meshes) this.group.add(m);

    this.glows = new Batch({ cap: 160, facing: 'sph', shape: 'soft', additive: true, fog, time, renderOrder: 30 });
    this.shadows = new Batch({ cap: 2 * (MAX_RABBITS + 4), facing: 'flat', shape: 'soft', additive: false, fog, time, renderOrder: 1 });
    this.rings = new Batch({ cap: MAX_FX, facing: 'flat', shape: 'ring', additive: true, fog, time, renderOrder: 29 });
    this.backdrops = new Batch({ cap: MAX_RABBITS + 4, facing: 'sph', shape: 'soft', additive: false, fog, time, renderOrder: 2 });
    this.batches = [this.glows, this.shadows, this.rings, this.backdrops];
    this.group.add(this.glows.mesh, this.shadows.mesh, this.rings.mesh, this.backdrops.mesh);
    this.fxs = new ActorFx(this.glows, this.rings, this.shadows);
    this.water = new ActorWater(MAX_RABBITS + 1, this.fxs);
    const foxLook = this.fox.look;
    this.water.clipMaterials([foxLook.lit, foxLook.contour, halo?.fox ?? null, halo?.animal ?? null, ...SPECIES_ORDER.flatMap((k) => [this.looks[k].lit, this.looks[k].contour])]);
    this.group.add(this.water.mesh);
    const parts = (this.parts = { glows: this.glows, shadows: this.shadows, rings: this.rings, water: this.water, fxs: this.fxs });
    const limbPose = restPose();
    const riders = new Riders(this.fox, this.species, parents, parts, limbPose);
    this.followers = new FollowerMotion(this.species, this.extras, parentMat, this.looks, parts, riders, limbPose);
    // An authored entry's tier swap: the consumer moves to the new handle, whose look the water clips too.
    const clip = (look: ActorLook): void => this.water.clipMaterials([look.lit, look.contour]);
    const tiers = (this.tiers = new ContentTiers(loader));
    tiers.add('fox', foxHandle, {
      rebuild: (h) => {
        this.fox.retarget(h);
        clip(h.look);
      },
      ...rootUse(this.fox.root),
    });
    for (const k of SPECIES_ORDER) {
      const draw = skinned[k];
      tiers.add(k, sp[k], {
        ...drawnUse(draw),
        rebuild: (h) => {
          draw.retarget(h);
          clip((this.looks[k] = h.look));
        },
      });
    }
    for (const [id, h] of parentHandles) tiers.add(id, h, drawnUse(this.draws.get(id)));
    const looks = new Set([this.fox.look, ...SPECIES_ORDER.map((k) => this.looks[k]), this.parentLook]);
    const restores = [...[...looks].map(lookSnapshot), uniformSnapshot(this.uniforms), uniformSnapshot(this.rabbitUniforms)];
    this.restore = () => {
      for (const r of restores) r();
    };
  }

  get foxRoot(): Object3D {
    return this.fox.root;
  }

  get foxLook(): ActorLook {
    return this.fox.look;
  }

  /** World-space feet and ear tip of the fox (for the foxPx measurement). */
  get foxFeet(): Vector3 {
    return this.fox.feet;
  }

  get foxTop(): Vector3 {
    return this.fox.top;
  }

  /** Drawn followers this frame as [x, feetY, z, topY] quads (debug contrast probe). */
  get rabbitPts(): readonly number[] {
    return this.followers.pts;
  }

  /** Species of each `rabbitPts` quad (R5b backdrop and the perimeter probe). */
  get rabbitKinds(): readonly Species[] {
    return this.followers.kinds;
  }

  /** M9.98 diagnostics: each rock's sheltered followers and how many are drawn inside its mouth. */
  shelters(): ShelterFact[] {
    return this.followers.states.rock.facts();
  }

  /** M9.99: some saved animal of refuge `refugeId` is still walking off (the inset lingers on it). */
  leaving(refugeId: number): boolean {
    return this.followers.leavers.leaving(refugeId);
  }

  /** M9.99: every saved animal walking off (`diagnostics({ leavers: true })`). */
  leavers(): LeaverFact[] {
    return this.followers.leavers.facts();
  }

  /** Copies of content id `id` drawn this frame, its missing frames, and each skinned follower copy (debug `content.drawn`). */
  drawnOf(id: string): DrawnOf {
    const d = this.tiers.drawnOf(id);
    return { instances: d?.instances ?? 0, missingFrames: d?.missingFrames ?? 0, copies: this.draws.get(id)?.copies?.(), tier: this.tiers.tierOf(id) };
  }

  /** Every mesh content id `id` draws through its follower draw (each skinned copy's meshes; studio stage). */
  drawMeshes(id: string): readonly Mesh[] {
    return this.draws.get(id)?.meshes ?? [];
  }

  /** Back to the state the view was built in, so replaying the same inputs draws the same frames (P19, decision 26). */
  reset(): void {
    this.followers.reset();
    this.fxs.clear();
    this.fox.reset();
    this.water.reset();
    this.restore();
    this.time = 0;
    this.rabbitN = 0;
  }

  recruitRing(x: number, y: number): void {
    this.fxs.add('ring', x, y + ACTORS_VIEW_3D.recruitRing.addY, ACTORS_VIEW_3D.recruitRing.addZ, ACTORS_VIEW_3D.recruitRing.addLife);
  }

  dropRing(x: number, y: number): void {
    this.fxs.add('drop', x, y + ACTORS_VIEW_3D.dropRing.addY, PARTS_3D.FOX_Z, ACTORS_VIEW_3D.dropRing.addLife);
  }

  refugeBanked(id: number): void {
    this.followers.states.bankedAt.set(id, this.time);
  }

  update(f: Frame, input: ActorInput, rabbits: readonly Rabbit[], refuges: RefugeLookup, drifts: readonly Drift[]): void {
    this.time = f.time;
    const dt = f.dt;
    this.halo?.setFox(f.n, f.weather.smoke);
    for (const b of this.batches) b.begin();
    this.water.begin(f.world.terrain, f.world.fox.x);
    this.fox.update(f, input, dt, this.parts);
    this.followers.update(f, rabbits, refuges, input.scale, dt, input.base);
    this.water.end(dt);
    // Rabbits can be in the fire while the fox is far ahead (a failing refuge): their line and halo follow the
    // nearest drawn rabbit's own fire gap (smoothed like f.n), never less than the fox's.
    this.rabbitN += (Math.max(f.n, this.followers.nearRaw) - this.rabbitN) * (1 - Math.exp(-dt / PARTS_3D.RABBIT_NEAR_TAU));
    if (f.title) this.rabbitN = 0;
    this.halo?.setAnimals(this.rabbitN, f.weather.smoke);
    // M4.5 A1: the look follows the same smoothed nearness and smoke as the world grade (spec §2.2).
    const s = f.title ? 0 : f.weather.smoke;
    const bg = f.title ? null : this.sensedBgL;
    const foxLook = this.fox.look;
    applyMood(foxLook, { n: f.n, s, soak: this.uniforms.uSoak.value, bgL: bg?.get(foxLook.key) ?? null, dt });
    foxLook.uniforms.uErFeet.value.set(this.fox.feet.y, this.fox.root.scale.x);
    for (const k of SPECIES_ORDER) applyMood(this.looks[k], { n: this.rabbitN, s, soak: this.water.soakBy[k], bgL: bg?.get(k) ?? null, dt });
    applyMood(this.parentLook, { n: this.rabbitN, s, soak: 0, bgL: null, dt });
    this.pushBackdrops();
    this.fxs.drifts(f, drifts, input.scale, this.time);
    this.fxs.update(dt);
    for (const b of this.batches) b.end();
  }

  /** Debug perimeter probe: the fox root and every follower family's meshes (not the parent owls). */
  probeTargets(): { fox: Object3D; followers: Object3D[] } {
    return { fox: this.fox.root, followers: SPECIES_ORDER.flatMap((k) => this.species[k].meshes) };
  }

  private pushBackdrops(): void {
    pushBackdrops(this.backdrops, this.fox, this.followers, this.looks);
  }

  /** The view's own looks, halo, water and meshes, then its content claims (the handles' shared resources go with the loader). */
  dispose(): void {
    this.parentLook.dispose();
    this.halo?.dispose();
    this.water.dispose();
    this.backdrops.dispose();
    for (const k of SPECIES_ORDER) this.species[k].dispose();
    for (const set of this.extras) set.dispose();
    this.glows.dispose();
    this.shadows.dispose();
    this.rings.dispose();
    this.fox.dispose();
    this.tiers.dispose();
  }
}

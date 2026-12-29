import { Container } from 'pixi.js';
import type { Drift } from '../../../sim/embers';
import type { Rabbit } from '../../../sim/followers';
import type { RefugeLookup } from '../../../sim/refugeRegistry';
import type { Refuge } from '../../../sim/refuges';
import type { Terrain } from '../../../sim/terrain';
import type { Camera } from '../camera';
import type { FoxPose } from '../foxPose';
import type { ViewFlags } from '../terrainView';
import type { Textures } from '../textures';
import { Drifts } from './drifts';
import { Followers } from './followers';
import { Fox } from './fox';
import { ActorFx } from './fx';
import { RefugeMarkers } from './refugeMarkers';
import { PALETTE } from '../../../config/look/palette';

/**
 * Fox, rabbits, embers, drifts, refuge beacons and markers, plus small one-shot effects.
 * A hub: it owns the parts, their layer order and the animation clock. The parts hold every rule.
 */
export class ActorsView {
  readonly view = new Container();
  private readonly fx = new ActorFx();
  private readonly markers: RefugeMarkers;
  private readonly drifts: Drifts;
  private readonly fox: Fox;
  private readonly followers: Followers;
  private time = 0;
  /** The refuge water's colour this frame, for the water lapping over huddled animals. */
  private waterColor: number = PALETTE.FIXED.soak;

  constructor(tex: Textures, glowLayer: Container) {
    // Each part adds its glows to the shared layer: this order is their draw order.
    this.markers = new RefugeMarkers(tex, glowLayer, this.fx);
    this.drifts = new Drifts(tex, glowLayer);
    this.fox = new Fox(tex, glowLayer, this.fx);
    this.followers = new Followers(this.fx, this.markers.bankedAt);
    this.view.addChild(this.markers.g, this.fox.back, this.fox.tail.g, this.followers.g, this.followers.waterOver, this.fox.g, this.drifts.g, this.fx.g, this.markers.badgeLayer);
  }

  reset(): void {
    this.fox.reset();
    this.followers.reset();
    this.markers.reset();
    this.fx.reset();
  }

  /** M3 2D juice (cheap subset): landing dust/ash puffs and the ember-pickup flash. */
  landDust(x: number, y: number, ash: boolean): void {
    this.fx.landDust(x, y, ash);
  }

  emberFlash(x: number, y: number): void {
    this.fx.emberFlash(x, y);
  }

  recruitRing(x: number, y: number): void {
    this.fx.recruitRing(x, y);
  }

  dropRing(x: number, y: number): void {
    this.fx.dropRing(x, y);
  }

  refugeBanked(id: number, def?: Refuge['def']): void {
    this.markers.banked(id, this.time);
    if (def) this.fx.bankedSparkles(id, def);
  }

  refugeFailed(id: number): void {
    this.markers.failed(id, this.time);
  }

  /** Advances animation time and clears the per-frame effects canvas; call before drawRefuges/drawFx. */
  beginFrame(dt: number): void {
    this.time += dt;
    this.fx.beginFrame();
  }

  drawRefuges(cam: Camera, refuges: readonly Refuge[], _terrain: Terrain, water: number, flags: ViewFlags, edgeMarker = true): void {
    this.waterColor = water;
    this.markers.draw(cam, refuges, this.time, flags, edgeMarker);
  }

  drawRabbits(cam: Camera, list: readonly Rabbit[], refuges: RefugeLookup, terrain: Terrain, simTime: number, alpha: number, n: number, dt: number, flags: ViewFlags, foxX: number | null = null): void {
    this.followers.draw(cam, list, refuges, terrain, simTime, alpha, n, this.time, dt, flags, this.waterColor, foxX);
  }

  drawDrifts(cam: Camera, drifts: readonly Drift[], simTime: number, flags: ViewFlags): void {
    this.drifts.draw(cam, drifts, simTime, this.time, flags);
  }

  drawFox(cam: Camera, pose: FoxPose, n: number, dt: number, flags: ViewFlags, carried: { life: number } | null): void {
    this.fox.draw(cam, pose, n, this.time, dt, flags, carried);
  }

  drawFx(cam: Camera, dt: number, flags: ViewFlags): void {
    this.fx.draw(cam, dt, flags);
  }
}

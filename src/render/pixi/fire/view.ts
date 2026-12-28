import { Container } from 'pixi.js';
import type { FireGrid } from '../../../sim/fire';
import type { Terrain } from '../../../sim/terrain';
import type { Camera } from '../camera';
import type { ViewFlags } from '../terrainView';
import type { Textures } from '../textures';
import { SpotArcs } from './arcs';
import { CrownFlares } from './crownFlares';
import { Emitters, SpawnRates } from './emitters';
import { FrontGlow } from './front';
import { Glows } from './glows';
import { Plume } from './plume';

export interface FireViewOptions {
  onCrownFlare(x: number): void;
  /** Particle-cap multiplier (the picture-in-picture inset uses a smaller budget). */
  budget?: number;
  /** Draw the towering smoke plume and screen-edge glows (main view only). */
  spectacle?: boolean;
}

/**
 * Flames, sparks, smoke, glow clusters, spot-fire arcs and the screen-space front glow.
 * A hub: it owns the layers and the parts, and orders them. The parts hold every rule.
 */
export class FireView {
  /** Sky-depth layers drawn behind the terrain: the smoke plume and the back flame wall. */
  readonly plumeLayer = new Container();
  readonly wallLayer = new Container();
  readonly glowLayer = new Container();
  readonly flameLayer = new Container();
  readonly smokeLayer = new Container();
  readonly frontGlow = new Container();

  private readonly rates = new SpawnRates();
  private readonly flares: CrownFlares;
  private readonly plume: Plume;
  private readonly emitters: Emitters;
  private readonly arcs: SpotArcs;
  private readonly glows: Glows;
  private readonly front: FrontGlow;
  private time = 0;

  constructor(tex: Textures, opts: FireViewOptions) {
    this.flameLayer.blendMode = 'add';
    this.glowLayer.blendMode = 'add';
    this.frontGlow.blendMode = 'add';
    this.wallLayer.blendMode = 'add';
    const spectacle = opts.spectacle ?? true;
    this.flares = new CrownFlares(opts.onCrownFlare);
    this.plume = new Plume(tex, this.plumeLayer, spectacle);
    this.emitters = new Emitters(tex, { flame: this.flameLayer, wall: this.wallLayer, smoke: this.smokeLayer }, this.rates, this.flares, opts.budget ?? 1);
    // Child order within a layer is draw order: arcs over sparks, glow slots over landing flashes.
    this.arcs = new SpotArcs(tex, { flame: this.flameLayer, glow: this.glowLayer }, this.rates, this.emitters.sparks);
    this.glows = new Glows(tex, this.glowLayer, this.flares);
    this.front = new FrontGlow(tex, this.frontGlow, spectacle);
  }

  /** Total live particles (debug overlay / budget checks). */
  get particleCount(): number {
    return this.emitters.alive + this.arcs.alive;
  }

  reset(): void {
    this.emitters.reset();
    this.arcs.reset();
    this.plume.reset();
    this.flares.reset();
    this.rates.clear();
    this.glows.reset();
  }

  spotArc(fromX: number, fromY: number, toX: number, toY: number): void {
    this.arcs.spotArc(fromX, fromY, toX, toY);
  }

  update(cam: Camera, fire: FireGrid | null, terrain: Terrain, wind: number, n: number, dt: number, flags: ViewFlags): void {
    this.time += dt;
    this.rates.trim();
    if (fire && dt > 0) {
      const lo = Math.max(fire.activeMin, Math.floor(cam.left - 12));
      const hi = Math.min(fire.activeMax, Math.ceil(cam.right + 4));
      this.flares.update(fire, lo, hi, this.time);
      this.emitters.emit(cam, fire, terrain, lo, hi, wind, dt, flags);
    }
    this.emitters.step(cam, dt, flags);
    this.arcs.step(cam, terrain, dt, flags);
    this.arcs.stepFlashes(cam, dt, flags);
    this.glows.draw(cam, fire, terrain, this.time, dt, flags);
    this.plume.draw(cam, fire, terrain, wind, this.time, dt, flags);
    this.front.draw(cam, fire, terrain, n, this.time, flags);
  }
}

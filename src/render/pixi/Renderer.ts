import { Application, Container, DisplacementFilter, Graphics, Rectangle, Sprite } from 'pixi.js';
import { BIOME_PRESENTATION, mixPresentation, type BiomePresentation } from '../../biomes/presentation';
import { BiomeSampler } from '../../biomes/sampler';
import { PINE_ONLY } from '../../biomes/schedule';
import { FEEL } from '../../config/ui';
import { FIRE_FX, FRAMING, RENDER } from '../../config/view';
import type { FeelCue } from '../../game/feel';
import type { FireGrid } from '../../sim/fire';
import type { Rabbit } from '../../sim/followers';
import type { Terrain } from '../../sim/terrain';
import type { GameEvent } from '../../sim/types';
import type { World } from '../../sim/world';
import { ActorsView } from './actors/view';
import { Camera } from './camera';
import { poseFromSim, type FoxPose } from './foxPose';
import { FireView } from './fire/view';
import { smoothDamp, targetFraming, type Framing, type FramingInput, type Spring } from '../shared/framing';
import { RefugeInset } from './inset';
import { atmosphere, nearnessFromGap, type Atmosphere } from '../shared/palette';
import { Parallax } from './parallax';
import { SmokeVeil } from './smokeVeil';
import { applyWeather, createWeatherVisual } from '../shared/weather';
import { createTextures, type Textures } from './textures';
import { TerrainView, type ViewFlags } from './terrainView';
import type { GameRenderer, RenderMode, RendererDebugInfo } from '../types';


const TITLE_FOX_X = 14;
const TITLE_RABBIT_X = 19;
const LEAVE_S = 0.6;

/** Owns the Pixi application and every view. The game loop calls `render` once per frame. */
export class Renderer implements GameRenderer {
  readonly kind = '2d' as const;
  private readonly cam = new Camera();
  private readonly tex: Textures;
  private readonly sky: Sprite;
  private readonly parallax = new Parallax();
  private readonly hazeBack = new Graphics();
  private readonly terrain = new TerrainView();
  private readonly fire: FireView;
  private readonly actors: ActorsView;
  private readonly playfield = new Container();
  /** M4 A10/A11: led sway wind and eased smoke (shared with 3D), and the forward smoke veil. */
  private readonly weatherVis = createWeatherVisual();
  private readonly smokeVeil = new SmokeVeil();
  private readonly inset: RefugeInset;
  private readonly shimmerSprite: Sprite;
  private readonly shimmer: DisplacementFilter;
  private readonly shimmerArea = new Rectangle();
  private shimmerT = 0;
  private readonly zoomS: Spring = { value: FRAMING.ZOOM_CALM, vel: 0 };
  private readonly anchorS: Spring = { value: RENDER.FOX_ANCHOR, vel: 0 };
  private readonly wideS: Spring = { value: 0, vel: 0 };
  private readonly framing: Framing = { zoom: 1, anchor: 0, wide: 0 };
  private readonly framingIn: FramingInput = { viewW: 1, basePpm: 1, foxX: 0, calmAnchor: 0, calmZoom: 1, frontX: null, spotX: null, focusX: null };
  private spotX = 0;
  private spotUntil = -1;
  private focusX = 0;
  private focusUntil = -1;
  /** M3 2D cheap juice: near-miss vignette pulse. */
  private nearT0 = -99;
  private nearPeak = 0;
  private world: World | null = null;
  private touch = false;
  private readonly hazeFront = new Container();
  private readonly hazeLow: Sprite;
  private readonly vignette: Sprite;
  private readonly atm: Atmosphere;
  private readonly flags: ViewFlags = { reducedMotion: false, reducedFlash: false };
  private readonly pose: FoxPose = { x: 0, y: 0, vx: 0, vy: 0, grounded: true, dashing: false, soakT: 0, inWater: false, leaveT: -1, facing: 1, slope: 0 };
  private readonly titleRabbit: Rabbit[] = [
    { id: 9999, kind: 'rabbit', x: TITLE_RABBIT_X, y: 0, prevX: TITLE_RABBIT_X, prevY: 0, vx: 0, state: 'idle', delaySteps: 0, refugeId: -1, scareT: 0, lineFullNotified: false, stateT: 0 } as Rabbit,
  ];
  private n = 0;
  private lastN = -1;
  /** Presentation sampler over `world.biomes` (rebuilt only for a new schedule) and the look it gave last frame (§4.3). */
  private biomes = new BiomeSampler(PINE_ONLY, BIOME_PRESENTATION, mixPresentation);
  private look: BiomePresentation = this.biomes.def(0);
  private lastT = -1;
  private titleDrift = 0;
  private lastHeat = 0;
  private wasDashing = false;
  private leaveT = -1;
  private leaveX = 0;
  private leaveY = 0;
  private lastSeed = -1;
  private lastMode: RenderMode = 'title';
  private lastW = 0;
  private time = 0;
  private lastH = 0;

  private constructor(private readonly app: Application) {
    this.tex = createTextures();
    this.atm = atmosphere(0, this.look.ATMOS);
    this.sky = new Sprite(this.tex.sky);
    this.fire = new FireView(this.tex, {
      onCrownFlare: (x) => {
        if (this.lastMode === 'play' && Math.abs(x - this.pose.x) < 20) this.cam.addTrauma(0.5);
      },
    });
    this.actors = new ActorsView(this.tex, this.fire.glowLayer);
    this.inset = new RefugeInset(this.tex);
    this.shimmerSprite = new Sprite(this.tex.shimmer);
    this.shimmerSprite.renderable = false;
    this.shimmer = new DisplacementFilter({ sprite: this.shimmerSprite, scale: 0 });
    this.playfield.addChild(this.terrain.view, this.smokeVeil.view, this.fire.glowLayer, this.actors.view, this.fire.flameLayer);
    this.hazeLow = new Sprite(this.tex.vRamp);
    this.vignette = new Sprite(this.tex.vignette);
    this.hazeFront.addChild(this.hazeLow, this.vignette);
    this.vignette.tint = 0xffffff;
    app.stage.addChild(
      this.sky,
      ...this.parallax.layers,
      this.fire.plumeLayer,
      this.hazeBack,
      this.fire.wallLayer,
      this.playfield,
      this.fire.smokeLayer,
      this.fire.frontGlow,
      this.hazeFront,
      this.shimmerSprite,
      this.inset.view,
    );
  }

  static async create(host: HTMLElement): Promise<Renderer> {
    const app = new Application();
    await app.init({
      resizeTo: host,
      antialias: true,
      backgroundAlpha: 0,
      resolution: Math.min(window.devicePixelRatio || 1, RENDER.MAX_DPR),
      autoDensity: true,
      preference: 'webgl',
      autoStart: false,
      sharedTicker: false,
    });
    app.ticker.stop();
    const canvas = app.canvas;
    canvas.setAttribute('aria-hidden', 'true');
    canvas.classList.add('stage-canvas');
    host.appendChild(canvas);
    return new Renderer(app);
  }

  get canvas(): HTMLCanvasElement {
    return this.app.canvas;
  }

  setFlags(flags: ViewFlags): void {
    this.flags.reducedMotion = flags.reducedMotion;
    this.flags.reducedFlash = flags.reducedFlash;
  }

  /** Touch controls shown: the inset moves clear of the Brake button. */
  setTouchLayout(touch: boolean): void {
    this.touch = touch;
  }

  /** Called when a new World becomes current (title or restart). */
  resetRun(world: World): void {
    this.world = world;
    this.nearT0 = -99;
    this.fire.reset();
    this.actors.reset();
    this.inset.reset();
    this.spotUntil = this.focusUntil = -1;
    this.leaveT = -1;
    this.lastHeat = 0;
    this.wasDashing = false;
    this.n = 0;
    this.lastN = -1;
    if (world.seed !== this.lastSeed) {
      this.lastSeed = world.seed;
      this.parallax.setSeed(world.seed);
    }
    this.syncSize();
    this.zoomS.value = this.cam.calmZoom;
    this.anchorS.value = this.cam.calmAnchor;
    this.wideS.value = 0;
    this.zoomS.vel = this.anchorS.vel = this.wideS.vel = 0;
    this.cam.setFraming(this.cam.calmZoom, this.cam.calmAnchor, 0);
    this.cam.snap(world.fox.x, Camera.targetY(world.terrain, world.fox.x));
  }

  onEvent(e: GameEvent, world: World): void {
    switch (e.type) {
      case 'followerJoined': {
        const r = world.followers.rabbits.find((x) => x.id === e.id);
        if (r) this.actors.recruitRing(r.x, r.y);
        break;
      }
      case 'emberDropped':
        this.actors.dropRing(e.x, world.terrain.heightAt(e.x));
        break;
      case 'refugeBanked':
        this.actors.refugeBanked(e.refugeId, world.refuges.get(e.refugeId)?.def);
        this.inset.onResolved(e.refugeId, world, true);
        break;
      case 'refugeFailed':
        this.actors.refugeFailed(e.refugeId);
        this.inset.onResolved(e.refugeId, world, false);
        break;
      case 'sheltered': {
        const d = world.refuges.get(e.refugeId)?.def;
        if (d && e.n === 1) {
          this.focusX = (d.x0 + d.x1 + 1) / 2;
          this.focusUntil = this.time + FRAMING.SHELTER_HOLD_S;
        }
        break;
      }
      case 'spotFire': {
        const fromTree = world.terrain.treeAtCol(Math.floor(e.fromX));
        const fy = world.terrain.heightAt(e.fromX) + (fromTree ? fromTree.height * 0.8 : 4);
        this.fire.spotArc(e.fromX, fy, e.toX, world.terrain.heightAt(e.toX));
        this.spotX = e.toX;
        this.spotUntil = this.time + FRAMING.SPOT_HOLD_S;
        break;
      }
      default:
        break;
    }
  }

  /** M3 feel cues, cheap 2D subset: dust, ember flash, near-miss vignette, story-beat framing. */
  cue(c: FeelCue): void {
    const world = this.world;
    if (!world) return;
    const t = world.terrain;
    const p = this.pose;
    switch (c.type) {
      case 'land':
        if (c.surface !== 'water') this.actors.landDust(p.x, t.heightAt(p.x), c.surface === 'ash');
        break;
      case 'emberPicked':
        this.actors.emberFlash(p.x, p.y + 0.8 * this.cam.actorScale);
        break;
      case 'nearMiss':
        this.nearT0 = this.time;
        this.nearPeak = Math.min(1, c.strength);
        break;
      case 'fireStopped':
        this.focusX = c.x0 + 1;
        this.focusUntil = this.time + 4;
        break;
      case 'sparksJumped':
        this.spotX = c.toX;
        this.spotUntil = this.time + FRAMING.SPOT_HOLD_S * 1.5;
        break;
      case 'rabbitsEscaping': {
        const d = world.refuges.get(c.refugeId)?.def;
        if (d) {
          this.focusX = (d.x0 + d.x1 + 1) / 2;
          this.focusUntil = this.time + 3.5;
        }
        break;
      }
      default:
        break;
    }
  }

  private syncSize(): void {
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    if (w !== this.lastW || h !== this.lastH) {
      this.lastW = w;
      this.lastH = h;
      this.cam.resize(w, h);
    }
  }

  render(world: World, mode: RenderMode, alpha: number, frameDt: number): void {
    this.world = world;
    this.syncSize();
    const cam = this.cam;
    // Already capped by the loop (RENDER.MAX_ANIM_DT; lifted with ?catchup=1 so presentation keeps pace with the sim).
    const dt = frameDt;
    const animDt = mode === 'paused' ? 0 : dt;
    this.lastMode = mode;
    this.time += animDt;
    const terrain = world.terrain;
    const pose = this.pose;
    const title = mode === 'title';

    // ── actor pose & camera ──
    if (title) {
      pose.x = TITLE_FOX_X;
      pose.y = terrain.heightAt(TITLE_FOX_X);
      pose.vx = pose.vy = 0;
      pose.grounded = true;
      pose.dashing = false;
      pose.soakT = 0;
      pose.inWater = false;
      pose.leaveT = -1;
      pose.slope = terrain.slopeAt(TITLE_FOX_X);
      this.titleDrift += this.flags.reducedMotion ? 0 : animDt * 0.6;
      cam.setFraming(cam.calmZoom, cam.calmAnchor, 0);
      // Wide screens: the fox sits right of the title column; narrow: at the normal anchor.
      const foxScreen = cam.w >= 768 ? cam.w * 0.68 : cam.anchorPx;
      cam.x = TITLE_FOX_X - (foxScreen - cam.anchorPx) / cam.ppm;
      cam.y = Camera.targetY(terrain, TITLE_FOX_X);
      cam.trauma = 0;
    } else {
      poseFromSim(world.fox, alpha, terrain, pose);
      if (world.over) {
        if (this.leaveT < 0) {
          this.leaveT = 0;
          this.leaveX = pose.x;
          this.leaveY = pose.y;
        }
        this.leaveT = Math.min(LEAVE_S, this.leaveT + animDt);
        const t = this.leaveT;
        pose.x = this.leaveX + 6 * t;
        pose.y = this.leaveY + 7 * t - 4 * t * t;
        pose.vx = 6;
        pose.vy = 7 - 8 * t;
        pose.grounded = false;
        pose.leaveT = t / LEAVE_S;
      } else {
        pose.leaveT = -1;
        if (animDt > 0) {
          this.updateFraming(world, pose.x, animDt);
          cam.follow(pose.x, pose.y, pose.vx, terrain, animDt);
        }
        if (world.fox.heat >= 0.85 && this.lastHeat < 0.85) cam.addTrauma(0.35);
        if (pose.dashing && !this.wasDashing) cam.addTrauma(0.1);
      }
      this.lastHeat = world.fox.heat;
      this.wasDashing = pose.dashing;
    }
    cam.updateShake(animDt, !this.flags.reducedMotion && mode === 'play' && !world.over);

    // ── atmosphere ──
    const nRaw = title ? 0 : nearnessFromGap(world.fox.x - (world.fire.burningCount > 0 ? world.fire.frontX + 1 : world.director.lastFrontX), RENDER.NEARNESS_RANGE);
    this.n += (nRaw - this.n) * (1 - Math.exp(-animDt / RENDER.NEARNESS_TAU));
    if (title) this.n = 0;
    const n = this.n;
    if (this.biomes.schedule !== world.biomes) this.biomes = new BiomeSampler(world.biomes, BIOME_PRESENTATION, mixPresentation);
    const look = this.biomes.at(world.fox.x);
    // A new biome or a moving blend repaints like a nearness change (the mix scratch is the same object across a blend).
    const t = this.biomes.blend.t;
    if (Math.abs(n - this.lastN) > 0.002 || look !== this.look || Math.abs(t - this.lastT) > 0.002) {
      this.look = look;
      this.lastT = t;
      atmosphere(n, look.ATMOS, this.atm);
      this.tex.paintSky(this.atm.skyTop, this.atm.skyMid, this.atm.skyHorizon);
      this.lastN = n;
    }
    const atm = this.atm;
    const w = cam.w;
    const h = cam.h;
    this.sky.width = w;
    this.sky.height = h;
    this.parallax.update(cam.x + this.titleDrift, cam.y, w, h, cam.uiScale, cam.basePpm, atm.layers, this.flags.reducedMotion);
    this.hazeBack.clear().rect(0, 0, w, h).fill({ color: atm.haze, alpha: atm.hazeBackAlpha });

    // ── playfield ──
    const fire = title ? null : world.fire;
    const wv = this.weatherVis;
    if (title) Object.assign(wv, createWeatherVisual());
    else applyWeather(wv, world.weather, world.director.wind, world.smoke.veil, animDt, this.flags.reducedFlash);
    this.terrain.draw(cam, terrain, world.refuges, fire, atm, look.GROUND.litter[0], this.time, wv.windVis, this.flags);
    this.fire.update(cam, fire, terrain, title ? 0 : world.wind, n, animDt, this.flags);
    this.smokeVeil.draw(cam, pose.x, wv.smoke);

    this.updateShimmer(fire, terrain, animDt);

    this.actors.beginFrame(animDt);
    this.actors.drawRefuges(cam, world.refuges.all(), terrain, atm.water, this.flags, !title);
    if (title) {
      const r = this.titleRabbit[0];
      if (r) {
        r.y = r.prevY = terrain.heightAt(TITLE_RABBIT_X);
      }
      this.actors.drawRabbits(cam, this.titleRabbit, world.refuges, terrain, 0, 1, 0, animDt, this.flags);
      this.actors.drawDrifts(cam, [], 0, this.flags);
      this.actors.drawFox(cam, pose, 0, animDt, this.flags, null);
    } else {
      this.actors.drawRabbits(cam, world.followers.rabbits, world.refuges, terrain, world.time, alpha, n, animDt, this.flags, world.fox.x);
      this.actors.drawDrifts(cam, world.embers.drifts, world.time, this.flags);
      this.actors.drawFox(cam, pose, n, animDt, this.flags, world.embers.carried);
    }
    this.actors.drawFx(cam, animDt, this.flags);

    // ── screen-space haze ──
    this.hazeLow.tint = atm.haze;
    this.hazeLow.x = 0;
    this.hazeLow.y = 0;
    this.hazeLow.width = w;
    this.hazeLow.height = h;
    this.hazeLow.alpha = atm.hazeFrontAlpha;
    // Vignette centred at 60% x / 50% y; oversize so edges stay covered.
    const vs = Math.max(w, h) * 1.5;
    this.vignette.width = vs;
    this.vignette.height = vs;
    this.vignette.x = w * 0.6 - vs * 0.6;
    this.vignette.y = h * 0.5 - vs * 0.5;
    const na = this.time - this.nearT0;
    const peak = this.flags.reducedFlash ? FEEL.VIGNETTE_PEAK_RF : FEEL.VIGNETTE_PEAK;
    const near = na < 0 || na > 0.7 ? 0 : peak * this.nearPeak * (na < 0.08 ? na / 0.08 : 1 - (na - 0.08) / 0.62);
    this.vignette.alpha = Math.min(1, atm.vignetteAlpha + near);

    this.inset.update(world, cam, atm, look.GROUND.litter[0], this.touch, alpha, animDt, this.flags, !title && !world.over, this.weatherVis.windVis);

    this.app.render();
  }

  /** Eased zoom/anchor: calm running is close; the fire front, spot fires and refuge moments pull back. */
  private updateFraming(world: World, foxX: number, dt: number): void {
    const cam = this.cam;
    const i = this.framingIn;
    i.viewW = cam.w;
    i.basePpm = cam.basePpm;
    i.foxX = foxX;
    i.calmAnchor = cam.calmAnchor;
    i.calmZoom = cam.calmZoom;
    i.frontX = world.fire.burningCount > 0 ? world.fire.frontX + 1 : null;
    i.spotX = this.time < this.spotUntil ? this.spotX : null;
    i.focusX = this.time < this.focusUntil ? this.focusX : null;
    const f = targetFraming(i, this.framing);
    const st = this.flags.reducedMotion ? FRAMING.SMOOTH_S_REDUCED : FRAMING.SMOOTH_S;
    smoothDamp(this.zoomS, f.zoom, st, dt);
    smoothDamp(this.anchorS, f.anchor, st, dt);
    smoothDamp(this.wideS, f.wide, st, dt);
    cam.setFraming(this.zoomS.value, this.anchorS.value, this.wideS.value);
  }

  /**
   * Heat shimmer: a displacement map sprite laid over the band around the fire front.
   * The map is neutral at its edges (clamped), so nothing outside the band moves;
   * the filter area is the whole screen so nothing is clipped. Off under reduced motion.
   */
  private updateShimmer(fire: FireGrid | null, terrain: Terrain, dt: number): void {
    const cam = this.cam;
    const on = fire !== null && fire.burningCount > 0 && !this.flags.reducedMotion;
    const x0 = on && fire ? cam.sx(fire.frontX + 1 - FIRE_FX.SHIMMER_BEHIND) : 0;
    const x1 = on && fire ? cam.sx(fire.frontX + 1 + FIRE_FX.SHIMMER_AHEAD) : 0;
    if (!on || !fire || x1 < 0 || x0 > cam.w) {
      this.playfield.filters = null;
      return;
    }
    const gy = cam.sy(terrain.heightAt(fire.frontX));
    const top = gy - 16 * cam.ppm;
    this.shimmerT += dt;
    const t = this.shimmerT;
    const sp = this.shimmerSprite;
    sp.x = x0;
    sp.y = top - Math.sin(t * 1.7) * 6;
    sp.width = x1 - x0;
    sp.height = gy + 2 * cam.ppm - top;
    const k = FIRE_FX.SHIMMER_PX * cam.uiScale;
    this.shimmer.scale.x = k * 0.6 * Math.sin(t * 6.1);
    this.shimmer.scale.y = k * (0.55 + 0.45 * Math.sin(t * 4.3 + 1));
    const a = this.shimmerArea;
    a.x = 0;
    a.y = 0;
    a.width = cam.w;
    a.height = cam.h;
    this.playfield.filterArea = a;
    // `filters` is undefined until first set (a 2D view created mid-run, fire already on screen).
    if (!this.playfield.filters?.length) this.playfield.filters = [this.shimmer];
  }

  /** Debug-overlay helper. */
  get nearness(): number {
    return this.n;
  }

  /** Debug helpers (?debug=1). */
  get debugInfo(): RendererDebugInfo {
    return { kind: '2d', zoom: this.cam.zoom, inset: this.inset.showing, particles: this.fire.particleCount };
  }

  /** M5: the 2D view exposes no typed diagnostics beyond its kind. */
  diagnostics(): { kind: '2d' } {
    return { kind: '2d' };
  }

  destroy(): void {
    this.inset.destroy();
    this.parallax.destroy();
    this.tex.destroy();
    this.app.destroy(true, { children: true });
  }
}

import { Application, Container, Graphics, Sprite } from 'pixi.js';
import { RENDER } from '../config';
import type { Rabbit } from '../sim/followers';
import type { GameEvent } from '../sim/types';
import type { World } from '../sim/world';
import { ActorsView, type FoxPose } from './actorsView';
import { Camera } from './camera';
import { FireView } from './fireView';
import { atmosphere, nearnessFromGap, type Atmosphere } from './palette';
import { Parallax } from './parallax';
import { createTextures, type Textures } from './textures';
import { TerrainView, type ViewFlags } from './terrainView';

export type RenderMode = 'title' | 'play' | 'paused' | 'over';

const TITLE_FOX_X = 14;
const TITLE_RABBIT_X = 19;
const LEAVE_S = 0.6;

/** Owns the Pixi application and every view. The game loop calls `render` once per frame. */
export class Renderer {
  private readonly cam = new Camera();
  private readonly tex: Textures;
  private readonly sky: Sprite;
  private readonly parallax = new Parallax();
  private readonly hazeBack = new Graphics();
  private readonly terrain = new TerrainView();
  private readonly fire: FireView;
  private readonly actors: ActorsView;
  private readonly hazeFront = new Container();
  private readonly hazeLow: Sprite;
  private readonly vignette: Sprite;
  private readonly atm: Atmosphere;
  private readonly flags: ViewFlags = { reducedMotion: false, reducedFlash: false };
  private readonly pose: FoxPose = { x: 0, y: 0, vx: 0, vy: 0, grounded: true, dashing: false, soakT: 0, inWater: false, leaveT: -1, facing: 1, slope: 0 };
  private readonly titleRabbit: Rabbit[] = [
    { id: 9999, x: TITLE_RABBIT_X, y: 0, prevX: TITLE_RABBIT_X, prevY: 0, vx: 0, state: 'idle', delaySteps: 0, refugeId: -1, scareT: 0, lineFullNotified: false, stateT: 0 } as Rabbit,
  ];
  private n = 0;
  private lastN = -1;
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
    this.atm = atmosphere(0);
    this.sky = new Sprite(this.tex.sky);
    this.fire = new FireView(this.tex, {
      onCrownFlare: (x) => {
        if (this.lastMode === 'play' && Math.abs(x - this.pose.x) < 20) this.cam.addTrauma(0.5);
      },
    });
    this.actors = new ActorsView(this.tex, this.fire.glowLayer);
    this.hazeLow = new Sprite(this.tex.vRamp);
    this.vignette = new Sprite(this.tex.vignette);
    this.hazeFront.addChild(this.hazeLow, this.vignette);
    this.vignette.tint = 0xffffff;
    app.stage.addChild(
      this.sky,
      ...this.parallax.layers,
      this.hazeBack,
      this.terrain.view,
      this.fire.glowLayer,
      this.actors.view,
      this.fire.flameLayer,
      this.fire.smokeLayer,
      this.fire.frontGlow,
      this.hazeFront,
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

  /** Called when a new World becomes current (title or restart). */
  resetRun(world: World): void {
    this.fire.reset();
    this.actors.reset();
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
        this.actors.refugeBanked(e.refugeId);
        break;
      case 'refugeFailed':
        this.actors.refugeFailed(e.refugeId);
        break;
      case 'spotFire': {
        const fromTree = world.terrain.treeAtCol(Math.floor(e.fromX));
        const fy = world.terrain.heightAt(e.fromX) + (fromTree ? fromTree.height * 0.8 : 4);
        this.fire.spotArc(e.fromX, fy, e.toX, world.terrain.heightAt(e.toX));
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
    this.syncSize();
    const cam = this.cam;
    const dt = Math.min(0.1, frameDt);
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
      // Wide screens: the fox sits right of the title column; narrow: at the normal anchor.
      const foxScreen = cam.w >= 768 ? cam.w * 0.68 : cam.anchorPx;
      cam.x = TITLE_FOX_X - (foxScreen - cam.anchorPx) / cam.ppm;
      cam.y = Camera.targetY(terrain, TITLE_FOX_X);
      cam.trauma = 0;
    } else {
      ActorsView.pose(world.fox, alpha, terrain, pose);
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
        if (animDt > 0) cam.follow(pose.x, pose.y, pose.vx, terrain, animDt);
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
    if (Math.abs(n - this.lastN) > 0.002) {
      atmosphere(n, this.atm);
      this.tex.paintSky(this.atm.skyTop, this.atm.skyMid, this.atm.skyHorizon);
      this.lastN = n;
    }
    const atm = this.atm;
    const w = cam.w;
    const h = cam.h;
    this.sky.width = w;
    this.sky.height = h;
    this.parallax.update(cam.x + this.titleDrift, cam.y, w, h, cam.uiScale, cam.ppm, atm.layers, this.flags.reducedMotion);
    this.hazeBack.clear().rect(0, 0, w, h).fill({ color: atm.haze, alpha: atm.hazeBackAlpha });

    // ── playfield ──
    const fire = title ? null : world.fire;
    this.terrain.draw(cam, terrain, fire, atm, this.time, title ? 1 : world.director.wind, this.flags);
    this.fire.update(cam, fire, terrain, title ? 0 : world.director.wind, n, animDt, this.flags);

    this.actors.beginFrame();
    this.actors.drawRefuges(cam, world.refuges, terrain, this.flags);
    if (title) {
      const r = this.titleRabbit[0];
      if (r) {
        r.y = r.prevY = terrain.heightAt(TITLE_RABBIT_X);
      }
      this.actors.drawRabbits(cam, this.titleRabbit, 0, 1, 0, animDt, this.flags);
      this.actors.drawDrifts(cam, [], 0, this.flags);
      this.actors.drawFox(cam, pose, 0, animDt, this.flags, null);
    } else {
      this.actors.drawRabbits(cam, world.followers.rabbits, world.time, alpha, n, animDt, this.flags);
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
    this.vignette.alpha = atm.vignetteAlpha;

    this.app.render();
  }

  /** Debug-overlay helper. */
  get nearness(): number {
    return this.n;
  }

  destroy(): void {
    this.parallax.destroy();
    this.tex.destroy();
    this.app.destroy(true, { children: true });
  }
}

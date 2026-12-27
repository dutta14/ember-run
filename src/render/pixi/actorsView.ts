import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { FOLLOWER, OWLET, REFUGE } from '../../config/animals';
import { RENDER } from '../../config/view';
import { t } from '../../copy';
import type { Drift } from '../../sim/embers';
import type { Rabbit } from '../../sim/followers';
import type { FoxState } from '../../sim/fox';
import { valueNoise1D } from '../../sim/noise';
import { REFUGE_RULES } from '../../sim/refugeKinds';
import { drawOf } from './refugeKinds';
import type { RefugeLookup } from '../../sim/refugeRegistry';
import { refugeDanger, type Refuge } from '../../sim/refuges';
import { hash01 } from '../../kernel/rng';
import type { Terrain } from '../../sim/terrain';
import type { Camera } from './camera';
import { FIXED, lerp3, mix, smoothstep } from '../shared/palette';
import type { Textures } from './textures';
import { SPECIES } from '../../sim/species';
import { parentOwl, SPECIES_PAINTERS, type DrawPose } from './speciesDraw';
import type { ViewFlags } from './terrainView';

const TAIL_N = 8;
/** Pre-call lean before the beak opens (s), as the 3D owlet's CALL_OPEN_S. */
const CALL_OPEN_S = 0.15;
const TAIL_LEN = 0.55;
const TRAIL_N = 14;
const MAX_BADGES = 6;
const MAX_DRIFT_GLOWS = 8;
const MAX_FX = 32;
/** Seconds for a rabbit's hop from the bank into its huddle slot. */
const HOP_IN_S = 0.6;
/** Banked rabbits cheer for this long. */
const CHEER_S = 2.4;
/** Scattering rabbits run off for this long, fading at the end. */
const SCATTER_S = 2.4;
/** Huddle spacing in rabbit-scale units (≈ 0.6 m at the main view's scale). */
const SLOT_DX = 0.3;

export interface FoxPose {
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  dashing: boolean;
  soakT: number;
  inWater: boolean;
  /** 0..1 progress of the run-over leap-out, or −1. */
  leaveT: number;
  /** Emphasis for walk-back. */
  facing: 1 | -1;
  slope: number;
}

interface Fx {
  active: boolean;
  kind: 'ring' | 'drop' | 'droplet' | 'sparkle' | 'splash' | 'bloom' | 'dust' | 'ashDust' | 'flash';
  x: number;
  y: number;
  t: number;
  life: number;
}

interface Badge {
  root: Container;
  g: Graphics;
  pill: Graphics;
  text: Text;
  shown: string;
}

/** Fox, rabbits, embers, drifts, refuge beacons and markers, plus small one-shot effects. */
export class ActorsView {
  readonly view = new Container();
  private readonly back = new Graphics();
  private readonly tail = new Graphics();
  private readonly rabbits = new Graphics();
  /** Water drawn over the lower half of huddled rabbits so they read as "in" the stream. */
  private readonly waterOver = new Graphics();
  private readonly refugeG = new Graphics();
  private readonly fox = new Graphics();
  private readonly fxG = new Graphics();
  private readonly drifts = new Graphics();
  private readonly badgeLayer = new Container();
  private readonly badges: Badge[] = [];
  private readonly beacons: Sprite[] = [];
  private readonly blooms: Sprite[] = [];
  private readonly edgeGlow: Sprite;
  private readonly driftGlows: Sprite[] = [];
  private readonly emberGlow: Sprite;

  private readonly tailX = new Float32Array(TAIL_N);
  private readonly tailY = new Float32Array(TAIL_N);
  private readonly trailX = new Float32Array(TRAIL_N);
  private readonly trailY = new Float32Array(TRAIL_N);
  private trailHead = 0;
  private trailCount = 0;
  private trailClock = 0;
  private trailAlpha = 0;
  private tailInit = false;
  private time = 0;
  private runPhase = 0;
  private drawFacing = 1;
  private flipT = 1;
  private readonly hop = new Map<number, number>();
  private readonly fx: Fx[] = [];
  private dropletClock = 0;
  private readonly bankedAt = new Map<number, number>();
  private readonly failedAt = new Map<number, number>();
  /** Last drawn position per rabbit, so hop-ins and scatters start where the rabbit was. */
  private readonly lastX = new Map<number, number>();
  private readonly lastY = new Map<number, number>();
  private readonly hopFromX = new Map<number, number>();
  private readonly hopFromY = new Map<number, number>();
  private readonly splashed = new Set<number>();
  private readonly slotCount = new Map<number, number>();
  private readonly slotTotal = new Map<number, number>();
  private waterColor: number = FIXED.soak;

  constructor(
    tex: Textures,
    private readonly glowLayer: Container,
  ) {
    this.view.addChild(this.refugeG, this.back, this.tail, this.rabbits, this.waterOver, this.fox, this.drifts, this.fxG, this.badgeLayer);
    for (let i = 0; i < MAX_FX; i++) this.fx.push({ active: false, kind: 'ring', x: 0, y: 0, t: 0, life: 1 });
    for (let i = 0; i < MAX_BADGES; i++) {
      const root = new Container();
      const pill = new Graphics();
      const g = new Graphics();
      const text = new Text({
        text: '',
        style: { fontFamily: 'Manrope, system-ui, sans-serif', fontWeight: '700', fontSize: 12, fill: FIXED.plateInk },
      });
      text.anchor.set(0, 0.5);
      root.addChild(pill, g, text);
      root.visible = false;
      this.badgeLayer.addChild(root);
      this.badges.push({ root, g, pill, text, shown: '' });
      const b = new Sprite(tex.beam);
      b.tint = FIXED.coolRing;
      b.visible = false;
      glowLayer.addChild(b);
      this.beacons.push(b);
      const bl = new Sprite(tex.softDisc);
      bl.anchor.set(0.5);
      bl.tint = FIXED.coolRing;
      bl.visible = false;
      glowLayer.addChild(bl);
      this.blooms.push(bl);
    }
    this.edgeGlow = new Sprite(tex.softDisc);
    this.edgeGlow.anchor.set(0.5);
    this.edgeGlow.tint = FIXED.coolRing;
    this.edgeGlow.visible = false;
    glowLayer.addChild(this.edgeGlow);
    for (let i = 0; i < MAX_DRIFT_GLOWS; i++) {
      const s = new Sprite(tex.softDisc);
      s.anchor.set(0.5);
      s.tint = FIXED.driftGlow;
      s.visible = false;
      glowLayer.addChild(s);
      this.driftGlows.push(s);
    }
    this.emberGlow = new Sprite(tex.softDisc);
    this.emberGlow.anchor.set(0.5);
    this.emberGlow.visible = false;
    glowLayer.addChild(this.emberGlow);
  }

  reset(): void {
    this.tailInit = false;
    this.trailCount = 0;
    this.hop.clear();
    this.bankedAt.clear();
    this.failedAt.clear();
    this.lastX.clear();
    this.lastY.clear();
    this.hopFromX.clear();
    this.hopFromY.clear();
    this.splashed.clear();
    for (const f of this.fx) f.active = false;
  }

  private addFx(kind: Fx['kind'], x: number, y: number, life: number): void {
    for (const f of this.fx) {
      if (f.active) continue;
      f.active = true;
      f.kind = kind;
      f.x = x;
      f.y = y;
      f.t = 0;
      f.life = life;
      return;
    }
  }

  /** M3 2D juice (cheap subset): landing dust/ash puffs and the ember-pickup flash. */
  landDust(x: number, y: number, ash: boolean): void {
    this.addFx(ash ? 'ashDust' : 'dust', x, y + 0.05, 0.5);
  }

  emberFlash(x: number, y: number): void {
    this.addFx('flash', x, y, 0.3);
  }

  recruitRing(x: number, y: number): void {
    this.addFx('ring', x, y + 0.15, 0.35);
  }

  dropRing(x: number, y: number): void {
    this.addFx('drop', x, y + 0.05, 0.3);
  }

  refugeBanked(id: number, def?: Refuge['def']): void {
    this.bankedAt.set(id, this.time);
    if (!def) return;
    for (let k = 0; k < 8; k++) this.addFx('sparkle', def.x0 + ((k + 0.5) / 8) * (def.x1 - def.x0 + 1), def.waterY + 0.6 + hash01(k, id) * 1.6, 0.9 + 0.5 * hash01(id, k));
  }

  refugeFailed(id: number): void {
    this.failedAt.set(id, this.time);
  }

  // ───────────────────────────── fox ─────────────────────────────

  private updateTail(pose: FoxPose, S: number, dt: number): void {
    const f = this.drawFacing;
    const rootX = pose.x + -0.32 * S * f;
    const rootY = pose.y + 0.45 * S;
    const seg = (TAIL_LEN * S) / (TAIL_N - 1);
    if (!this.tailInit) {
      for (let i = 0; i < TAIL_N; i++) {
        this.tailX[i] = rootX - i * seg * f;
        this.tailY[i] = rootY + i * 0.02;
      }
      this.tailInit = true;
    }
    this.tailX[0] = rootX;
    this.tailY[0] = rootY;
    const k = 1 - Math.pow(1 - 0.35, dt * 60);
    const speed = Math.min(1, Math.abs(pose.vx) / 6);
    const droop = 0.05 * S * (1 - speed);
    const sway = 0.02 * Math.sin(this.time * 2.2);
    for (let i = 1; i < TAIL_N; i++) {
      const px = this.tailX[i - 1] ?? rootX;
      const py = this.tailY[i - 1] ?? rootY;
      const tx = px - seg * f;
      const ty = py + 0.03 * S * speed - droop + sway * i * 0.3;
      let x = this.tailX[i] ?? tx;
      let y = this.tailY[i] ?? ty;
      x += (tx - x) * k;
      y += (ty - y) * k;
      const dx = x - px;
      const dy = y - py;
      const d = Math.hypot(dx, dy) || 1;
      if (d > seg * 1.3) {
        x = px + (dx / d) * seg * 1.3;
        y = py + (dy / d) * seg * 1.3;
      }
      this.tailX[i] = x;
      this.tailY[i] = y;
    }
  }

  private drawTail(cam: Camera, S: number, alpha: number): void {
    const g = this.tail;
    const left: number[] = [];
    const right: number[] = [];
    const tipLeft: number[] = [];
    const tipRight: number[] = [];
    for (let i = 0; i < TAIL_N; i++) {
      const x = this.tailX[i] ?? 0;
      const y = this.tailY[i] ?? 0;
      const nx0 = (this.tailX[Math.min(TAIL_N - 1, i + 1)] ?? x) - (this.tailX[Math.max(0, i - 1)] ?? x);
      const ny0 = (this.tailY[Math.min(TAIL_N - 1, i + 1)] ?? y) - (this.tailY[Math.max(0, i - 1)] ?? y);
      const len = Math.hypot(nx0, ny0) || 1;
      const u = i / (TAIL_N - 1);
      // Bushy: widest a third of the way along, tapering to the tip.
      const w = ((0.16 + 0.1 * Math.sin(Math.PI * Math.min(1, u * 1.4)) - 0.12 * u) * S) / 2;
      const nx = (-ny0 / len) * w;
      const ny = (nx0 / len) * w;
      const sxL = cam.sx(x + nx);
      const syL = cam.sy(y + ny);
      const sxR = cam.sx(x - nx);
      const syR = cam.sy(y - ny);
      left.push(sxL, syL);
      right.unshift(sxR, syR);
      if (u >= 0.7) {
        tipLeft.push(sxL, syL);
        tipRight.unshift(sxR, syR);
      }
    }
    const tipX = cam.sx(this.tailX[TAIL_N - 1] ?? 0);
    const tipY = cam.sy(this.tailY[TAIL_N - 1] ?? 0);
    const pts = [...left, tipX, tipY];
    for (let i = 0; i < right.length; i += 2) pts.push(right[i] ?? 0, right[i + 1] ?? 0);
    g.poly(pts).fill({ color: FIXED.fox, alpha });
    const tip = [...tipLeft, tipX, tipY];
    for (let i = 0; i < tipRight.length; i += 2) tip.push(tipRight[i] ?? 0, tipRight[i + 1] ?? 0);
    g.poly(tip).fill({ color: FIXED.foxTailTip, alpha });
  }

  private drawTrail(cam: Camera, S: number, pose: FoxPose, dt: number, flags: ViewFlags): void {
    this.trailClock += dt;
    while (this.trailClock >= 0.016) {
      this.trailClock -= 0.016;
      this.trailX[this.trailHead] = this.tailX[TAIL_N - 1] ?? pose.x;
      this.trailY[this.trailHead] = this.tailY[TAIL_N - 1] ?? pose.y;
      this.trailHead = (this.trailHead + 1) % TRAIL_N;
      this.trailCount = Math.min(TRAIL_N, this.trailCount + 1);
    }
    const want = !flags.reducedMotion && Math.abs(pose.vx) > 5 && pose.leaveT < 0 ? 1 : 0;
    this.trailAlpha += (want - this.trailAlpha) * Math.min(1, dt / 0.15);
    if (this.trailAlpha < 0.02 || this.trailCount < 3) return;
    const g = this.tail;
    for (let k = 0; k < this.trailCount - 1; k++) {
      const i0 = (this.trailHead - 1 - k + TRAIL_N * 2) % TRAIL_N;
      const i1 = (this.trailHead - 2 - k + TRAIL_N * 2) % TRAIL_N;
      const u = k / (TRAIL_N - 1);
      g.moveTo(cam.sx(this.trailX[i0] ?? 0), cam.sy(this.trailY[i0] ?? 0))
        .lineTo(cam.sx(this.trailX[i1] ?? 0), cam.sy(this.trailY[i1] ?? 0))
        .stroke({ width: Math.max(1, 0.1 * S * cam.ppm * (1 - u)), color: FIXED.foxTailTip, alpha: 0.35 * (1 - u) * this.trailAlpha, cap: 'round' });
    }
  }

  /** Body silhouette in fox-local metres → screen. */
  private foxBody(g: Graphics, cam: Camera, pose: FoxPose, S: number, rot: number, sxScale: number, syScale: number, ox: number): { lx: (mx: number, my: number) => number; ly: (mx: number, my: number) => number } {
    const f = this.drawFacing * this.flipScale();
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const lx = (mx: number, my: number): number => {
      const x = mx * sxScale * S;
      const y = my * syScale * S;
      return cam.sx(pose.x + ox + (x * cos - y * sin) * f);
    };
    const ly = (mx: number, my: number): number => {
      const x = mx * sxScale * S;
      const y = my * syScale * S;
      return cam.sy(pose.y + x * sin + y * cos);
    };
    void g;
    return { lx, ly };
  }

  private flipScale(): number {
    if (this.flipT >= 1) return 1;
    // 1 → 0.8 → −1 squash read: shrink then flip
    return this.flipT < 0.4 ? 1 - 0.5 * (this.flipT / 0.4) : 0.8;
  }

  private ellipse(g: Graphics, L: { lx: (a: number, b: number) => number; ly: (a: number, b: number) => number }, cx: number, cy: number, rx: number, ry: number): void {
    const pts: number[] = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const x = cx + Math.cos(a) * rx;
      const y = cy + Math.sin(a) * ry;
      pts.push(L.lx(x, y), L.ly(x, y));
    }
    g.poly(pts);
  }

  private drawFoxShape(g: Graphics, cam: Camera, pose: FoxPose, S: number, rot: number, alpha: number, legA: number, legB: number, sxS: number, syS: number, bob: number, n: number, ox = 0, silhouetteOnly: number | null = null): void {
    const L = this.foxBody(g, cam, pose, S, rot, sxS, syS, ox);
    const ppmS = cam.ppm * S;
    if (silhouetteOnly !== null) {
      this.ellipse(g, L, -0.02, 0.42 + bob, 0.31, 0.15);
      this.ellipse(g, L, 0.34, 0.55 + bob, 0.15, 0.15);
      g.fill({ color: silhouetteOnly, alpha });
      return;
    }
    // Legs: hips at y 0.30, swing ±35°.
    const leg = (hx: number, ang: number): void => {
      const len = 0.24;
      const x2 = hx + Math.sin(ang) * len;
      const y2 = 0.3 + bob - Math.cos(ang) * len;
      g.moveTo(L.lx(hx, 0.3 + bob), L.ly(hx, 0.3 + bob)).lineTo(L.lx(x2, y2), L.ly(x2, y2));
    };
    leg(-0.22, legA);
    leg(-0.14, -legA);
    leg(0.12, legB);
    leg(0.2, -legB);
    g.stroke({ width: Math.max(1.5, 0.05 * ppmS), color: FIXED.foxDark, alpha, cap: 'round' });
    // Rim light from the fire side.
    if (n > 0.02) {
      const R = this.foxBody(g, cam, pose, S, rot, sxS, syS, ox - 0.03 * S * this.drawFacing);
      this.ellipse(g, R, -0.02, 0.44 + bob, 0.33, 0.16);
      this.ellipse(g, R, 0.34, 0.56 + bob, 0.16, 0.16);
      g.fill({ color: FIXED.rim, alpha: 0.6 * n * alpha });
    }
    // Body, head, snout, ears
    this.ellipse(g, L, -0.02, 0.42 + bob, 0.31, 0.15);
    this.ellipse(g, L, 0.34, 0.55 + bob, 0.15, 0.15);
    g.poly([L.lx(0.44, 0.6 + bob), L.ly(0.44, 0.6 + bob), L.lx(0.56, 0.5 + bob), L.ly(0.56, 0.5 + bob), L.lx(0.42, 0.47 + bob), L.ly(0.42, 0.47 + bob)]);
    g.poly([L.lx(0.24, 0.66 + bob), L.ly(0.24, 0.66 + bob), L.lx(0.34, 0.68 + bob), L.ly(0.34, 0.68 + bob), L.lx(0.28, 0.82 + bob), L.ly(0.28, 0.82 + bob)]);
    g.poly([L.lx(0.34, 0.67 + bob), L.ly(0.34, 0.67 + bob), L.lx(0.43, 0.65 + bob), L.ly(0.43, 0.65 + bob), L.lx(0.39, 0.8 + bob), L.ly(0.39, 0.8 + bob)]);
    g.fill({ color: FIXED.fox, alpha });
    const outlineA = smoothstep(0.3, 0.7, n) * 0.6;
    if (pose.soakT > 0) {
      this.ellipse(g, L, -0.02, 0.42 + bob, 0.31, 0.15);
      this.ellipse(g, L, 0.34, 0.55 + bob, 0.15, 0.15);
      g.stroke({ width: 1.5, color: FIXED.soak, alpha: 0.9 * Math.min(1, pose.soakT / 3) * alpha });
    } else if (outlineA > 0.01) {
      this.ellipse(g, L, -0.02, 0.42 + bob, 0.31, 0.15);
      this.ellipse(g, L, 0.34, 0.55 + bob, 0.15, 0.15);
      g.stroke({ width: 1.5, color: FIXED.ink, alpha: outlineA * alpha });
    }
    // Ear tips, chest, muzzle tip, nose, eye
    g.poly([L.lx(0.26, 0.76 + bob), L.ly(0.26, 0.76 + bob), L.lx(0.3, 0.765 + bob), L.ly(0.3, 0.765 + bob), L.lx(0.28, 0.82 + bob), L.ly(0.28, 0.82 + bob)]);
    g.poly([L.lx(0.37, 0.745 + bob), L.ly(0.37, 0.745 + bob), L.lx(0.41, 0.74 + bob), L.ly(0.41, 0.74 + bob), L.lx(0.39, 0.8 + bob), L.ly(0.39, 0.8 + bob)]);
    g.fill({ color: FIXED.foxDark, alpha });
    this.ellipse(g, L, 0.2, 0.38 + bob, 0.11, 0.1);
    g.poly([L.lx(0.5, 0.53 + bob), L.ly(0.5, 0.53 + bob), L.lx(0.56, 0.5 + bob), L.ly(0.56, 0.5 + bob), L.lx(0.49, 0.48 + bob), L.ly(0.49, 0.48 + bob)]);
    g.fill({ color: FIXED.foxCream, alpha });
    g.circle(L.lx(0.56, 0.5 + bob), L.ly(0.56, 0.5 + bob), Math.max(1.2, 0.025 * ppmS)).fill({ color: FIXED.ink, alpha });
    g.circle(L.lx(0.4, 0.58 + bob), L.ly(0.4, 0.58 + bob), Math.max(1.2, 0.022 * ppmS)).fill({ color: FIXED.ink, alpha });
  }

  drawFox(cam: Camera, pose: FoxPose, n: number, dt: number, flags: ViewFlags, carried: { life: number } | null): void {
    const S = cam.actorScale;
    const g = this.fox;
    g.clear();
    this.tail.clear();
    this.back.clear();
    // Facing with a short squash on flip.
    const want = pose.vx < -0.5 ? -1 : pose.vx > 0.5 ? 1 : this.drawFacing;
    if (want !== this.drawFacing) {
      this.drawFacing = want;
      this.flipT = flags.reducedMotion ? 1 : 0;
    }
    this.flipT = Math.min(1, this.flipT + dt / 0.12);

    let alpha = 1;
    const p = pose;
    if (p.leaveT >= 0) alpha = 1 - p.leaveT;
    let rot: number;
    let legA = 0;
    let legB = 0;
    let bob = 0;
    if (p.grounded) {
      const speed = Math.abs(p.vx);
      this.runPhase += dt * 2 * Math.PI * ((1.6 * speed) / 2);
      if (speed > 0.3) {
        const sw = Math.sin(this.runPhase) * ((35 * Math.PI) / 180) * Math.min(1, speed / 3);
        legA = sw;
        legB = -sw;
        bob = 0.03 * Math.abs(Math.sin(this.runPhase));
      }
      rot = Math.atan(p.slope) * 0.8 * this.drawFacing;
    } else {
      legA = (-30 * Math.PI) / 180;
      legB = (40 * Math.PI) / 180;
      rot = Math.max(-0.35, Math.min(0.35, Math.atan2(p.vy, Math.abs(p.vx) + 0.001) * 0.4));
    }
    if (p.inWater) bob -= 0.12;
    const sxS = p.dashing ? 1.15 : 1;
    const syS = p.dashing ? 0.9 : 1;

    this.updateTail(p, S, dt);
    this.drawTrail(cam, S, p, dt, flags);
    // Dash afterimages
    if (p.dashing && !flags.reducedMotion) {
      const alphas = [0.25, 0.15, 0.08];
      for (let i = 0; i < 3; i++) {
        this.drawFoxShape(this.back, cam, p, S, rot, (alphas[i] ?? 0) * alpha, 0, 0, sxS, syS, bob, 0, -(i + 1) * 0.25 * this.drawFacing, FIXED.fox);
      }
    }
    this.drawTail(cam, S, alpha);
    this.drawFoxShape(g, cam, p, S, rot, alpha, legA, legB, sxS, syS, bob, n);

    // Soaked droplets
    if (p.soakT > 0 && !flags.reducedMotion) {
      this.dropletClock += dt;
      if (this.dropletClock > 1 / 3) {
        this.dropletClock = 0;
        this.addFx('droplet', p.x + (Math.random() - 0.3) * 0.5 * S, p.y + 0.5 * S, 0.5);
      }
    }

    // Carried ember at the snout tip
    const eg = this.emberGlow;
    if (carried && alpha > 0) {
      const L = this.foxBody(g, cam, p, S, rot, sxS, syS, 0);
      const ex = L.lx(0.56, 0.52 + bob);
      const ey = L.ly(0.56, 0.52 + bob);
      const fading = carried.life <= 3;
      let flick = 1;
      if (!flags.reducedFlash) flick = fading ? 1 + 0.35 * Math.sin(this.time * 12 * Math.PI) : 0.85 + 0.15 * valueNoise1D(this.time * 6, 5);
      const glowR = (fading ? 0.2 : 0.35) * S * cam.ppm;
      eg.visible = true;
      eg.x = ex;
      eg.y = ey;
      eg.width = eg.height = glowR * 2.6;
      eg.tint = fading ? FIXED.emberFade : FIXED.emberGlow;
      eg.alpha = Math.max(0, Math.min(1, (flags.reducedFlash && fading ? 0.5 : 0.8) * flick)) * alpha;
      g.circle(ex, ey, Math.max(2, 0.05 * S * cam.ppm)).fill({ color: FIXED.emberCore, alpha: Math.min(1, flick) * alpha });
    } else {
      eg.visible = false;
    }
  }

  // ───────────────────────────── rabbits ─────────────────────────────

  /** World position of huddle slot `k` of `total` in a refuge (two staggered rows). */
  private slot(d: Refuge['def'], k: number, total: number, S: number, out: { x: number; y: number; row: number }): void {
    const cols = Math.ceil(total / 2);
    const row = k % 2;
    const i = k >> 1;
    const cx = (d.x0 + d.x1 + 1) / 2 - 0.4;
    const dx = SLOT_DX * S;
    out.x = cx + (i - (cols - 1) / 2) * dx + (row === 1 ? dx / 2 : 0);
    out.y = d.waterY - 0.2 + row * 0.1;
    out.row = row;
  }

  private readonly slotPos = { x: 0, y: 0, row: 0 };
  private readonly pose: DrawPose = { x: 0, y: 0, S: 1, f: 1, ear: 0, a: 1, outlineA: 0, sq: 1, phase: 0, fold: 0, call: 0 };

  private setPose(x: number, y: number, S: number, f: number, ear: number, a: number, outlineA: number, sq: number, phase: number, fold: number): void {
    const p = this.pose;
    p.x = x;
    p.y = y;
    p.S = S;
    p.f = f;
    p.ear = ear;
    p.a = a;
    p.outlineA = outlineA;
    p.sq = sq;
    p.phase = phase;
    p.fold = fold;
    p.call = 0;
  }

  /**
   * A calling animal (spec O6): two half-arcs rising every 1.2 s (static in reduced motion). Returns the
   * beak opening 0..1. Sim-timed so the beak opens on the audio call (feel.ts, every OWLET.CALL_EVERY_S).
   */
  private callArcs(g: Graphics, cam: Camera, x: number, y: number, simTime: number, flags: ViewFlags): number {
    const cx = cam.sx(x);
    const cy = cam.sy(y);
    if (flags.reducedMotion) {
      g.arc(cx, cy, 0.5 * cam.ppm, Math.PI * 1.15, Math.PI * 1.85).stroke({ width: 2, color: FIXED.sweep, alpha: 0.55 });
      return 0;
    }
    const age = (simTime + CALL_OPEN_S) % 1.2;
    for (let i = 0; i < 2; i++) {
      const k = (age - CALL_OPEN_S - 0.15 * i) / 0.9;
      if (k < 0 || k >= 1) continue;
      const e = 1 - (1 - k) * (1 - k) * (1 - k);
      const r = (0.25 + 0.85 * e) * cam.ppm;
      g.arc(cx, cy, r, Math.PI * 1.15, Math.PI * 1.85).stroke({ width: 2, color: FIXED.sweep, alpha: 0.7 * (1 - k) });
    }
    const o = (age - CALL_OPEN_S) / 0.3;
    return o > 0 && o < 1 ? Math.sin(o * Math.PI) : 0;
  }

  drawRabbits(cam: Camera, list: readonly Rabbit[], refuges: RefugeLookup, terrain: Terrain, simTime: number, alpha: number, n: number, dt: number, flags: ViewFlags, foxX: number | null = null): void {
    const g = this.rabbits;
    g.clear();
    const wo = this.waterOver;
    wo.clear();
    const S = cam.actorScale * RENDER.RABBIT_SCALE;
    const outlineA = 0.45 + smoothstep(0.3, 0.7, n) * 0.35;
    const left = cam.left - 3;
    const right = cam.right + 3;
    const calm = flags.reducedMotion ? 0.4 : 1;
    // Huddle slots: count sheltered/banked rabbits per refuge first.
    this.slotTotal.clear();
    this.slotCount.clear();
    for (const r of list) {
      if (r.state === 'sheltered' || r.state === 'banked' || r.state === 'escaping') this.slotTotal.set(r.refugeId, (this.slotTotal.get(r.refugeId) ?? 0) + 1);
    }
    let carriedIdx = -1;
    for (const r of list) {
      let x = r.prevX + (r.x - r.prevX) * alpha;
      let y = r.prevY + (r.y - r.prevY) * alpha;
      let a = 1;
      let facing = 1;
      let hopY = 0;
      let earTilt = 0;
      let sq = 1;
      let inWater = false;
      let settled = false;
      let fold: number;
      let beak = 0;
      const st = r.state;
      if (st === 'carried') {
        // A3: riding in the fox's saddle (the sim keeps a carried owlet at the fox's position).
        carriedIdx++;
        if (x < left || x > right) continue;
        // Upright on the fox's shoulders, clear above its back line (spec O2).
        this.setPose(x + (0.1 - 0.16 * carriedIdx) * S, y + 0.5 * S, S * (1.15 - 0.1 * carriedIdx), 1, 0, 1, outlineA, 1, 0, 0);
        SPECIES_PAINTERS[r.kind](g, cam, this.pose);
        this.lastX.set(r.id, x);
        this.lastY.set(r.id, y);
        continue;
      }
      if (st === 'fetched') {
        // A2: the parent owl drops in, and both rise away and fade (neutral).
        const t = simTime - r.stateT;
        if (t > OWLET.SWOOP_S) continue;
        const ox = this.lastX.get(r.id) ?? x;
        const oy = this.lastY.get(r.id) ?? y;
        const k = t / OWLET.SWOOP_S;
        const rise = flags.reducedMotion ? 0 : Math.max(0, k - 0.4) * 6;
        const fade = k < 0.7 ? 1 : (1 - k) / 0.3;
        // Reduced motion: the parent fades in beside the chick (never shrinks or flies), spec P3.
        const pa = flags.reducedMotion ? Math.min(1, t / 0.3) * fade : fade;
        const descend = flags.reducedMotion ? 0.05 : Math.max(0, 1 - k / 0.4) * 4 + 0.35;
        const flap = flags.reducedMotion ? 0.6 : 0.7 * Math.sin(t * Math.PI * 2 * 3.5);
        parentOwl(g, cam, ox + rise * 0.6 + (flags.reducedMotion ? 0.35 * S : 0), oy + descend + rise, S, pa, flap);
        this.setPose(ox + rise * 0.6, oy + rise, S, 1, 0, fade, outlineA, 1, 0, 0);
        SPECIES_PAINTERS[r.kind](g, cam, this.pose);
        continue;
      }
      if (st === 'scattered' || st === 'fled') {
        // Run off downstream (away from the fire), hopping hard, then fade.
        const t = simTime - r.stateT;
        if (t > SCATTER_S) continue;
        const x0 = this.lastX.get(r.id) ?? x;
        const y0 = this.lastY.get(r.id) ?? y;
        x = x0 + 6.5 * t;
        const ground = terrain.heightAt(x);
        const lift = t < 0.35 ? (1 - t / 0.35) * (y0 - ground) : 0;
        const ph = t * 16 + r.id;
        hopY = 0.35 * Math.abs(Math.sin(ph)) * calm;
        y = ground + lift;
        sq = 1 + 0.25 * Math.sin(ph * 2) * calm;
        earTilt = 0.6;
        a = t > SCATTER_S - 0.5 ? (SCATTER_S - t) / 0.5 : 1;
      } else if (st === 'sheltered' || st === 'banked' || st === 'escaping') {
        const ref = refuges.get(r.refugeId);
        if (!ref) continue;
        const soaks = REFUGE_RULES[ref.def.kind].soaks;
        const k = this.slotCount.get(r.refugeId) ?? 0;
        this.slotCount.set(r.refugeId, k + 1);
        const total = this.slotTotal.get(r.refugeId) ?? 1;
        // M4: rock and meadow spread animals over their surface, clear of the fox; the stream huddles in the water.
        const perch = drawOf(ref.def).perch?.(ref.def, k, total, terrain, foxX);
        if (perch) {
          this.slotPos.x = perch.x;
          this.slotPos.y = perch.y;
        } else this.slot(ref.def, k, total, S, this.slotPos);
        const sx = this.slotPos.x;
        const sy = this.slotPos.y;
        if (!this.hopFromX.has(r.id)) {
          this.hopFromX.set(r.id, this.lastX.get(r.id) ?? ref.def.x0 - 0.4);
          this.hopFromY.set(r.id, this.lastY.get(r.id) ?? terrain.heightAt(ref.def.x0 - 1));
        }
        const ht = (simTime - r.stateT) / HOP_IN_S;
        if (st === 'sheltered' && ht < 1) {
          // Hop down the bank into the water.
          const fx = this.hopFromX.get(r.id) ?? sx;
          const fy = this.hopFromY.get(r.id) ?? sy;
          const e = ht < 0 ? 0 : ht;
          x = fx + (sx - fx) * e;
          y = fy + (sy - fy) * e + 4 * 0.8 * e * (1 - e);
          sq = e < 0.15 ? 0.8 : e > 0.85 ? 0.85 : 1.15;
          earTilt = 0.4;
          inWater = soaks && e > 0.75;
          settled = e > 0.75;
        } else {
          if (!this.splashed.has(r.id)) {
            this.splashed.add(r.id);
            if (soaks) this.addFx('splash', sx, ref.def.waterY, 0.5);
          }
          x = sx;
          y = sy;
          inWater = soaks;
          settled = true;
          facing = (r.id & 1) === 0 ? 1 : -1;
          const ph = this.time * 2.2 + r.id * 1.7;
          hopY = 0.035 * Math.sin(ph) * calm;
          const period = 1.6 + 1.4 * hash01(r.id, 17);
          earTilt = (this.time + hash01(r.id, 19) * period) % period < 0.18 ? 0.3 : 0;
          if (st === 'sheltered') {
            const danger = refugeDanger(ref);
            if (!flags.reducedMotion) x += danger * 0.035 * Math.sin(this.time * 47 + r.id * 3);
            earTilt += danger * 0.5;
            facing = 1;
          } else {
            const age = this.time - (this.bankedAt.get(r.refugeId) ?? -99);
            if (age < CHEER_S) {
              const c = Math.abs(Math.sin(age * 7 + r.id * 0.9)) * (1 - age / CHEER_S);
              hopY = 0.55 * c * calm;
              sq = 1 + 0.2 * c;
              earTilt = -0.15;
              inWater = soaks && hopY < 0.15;
            }
          }
          if (st === 'escaping') {
            // D6 (2D): slide down the stream (down-screen, toward the viewer) and fade off.
            const tt = Math.max(0, simTime - r.stateT - (k % 4) * 0.12);
            y = sy - 1.4 * tt * Math.min(1, 0.35 + tt);
            hopY = 0.04 * Math.sin(tt * 7 + r.id) * calm;
            facing = 1;
            const left = FOLLOWER.ESCAPE_S - (simTime - r.stateT);
            a = Math.max(0, Math.min(1, left / 1.1, 1 - tt / FOLLOWER.ESCAPE_S));
            if (a <= 0.01) continue;
          }
        }
      } else if (st === 'following' || st === 'committed') {
        let ph = this.hop.get(r.id) ?? hash01(r.id, 3) * 6;
        const moving = Math.abs(r.vx) > 0.2;
        if (moving || Math.abs(Math.sin(ph)) > 0.08) ph += dt * 2 * Math.PI * (2 + Math.abs(r.vx) / 3) * 0.5;
        this.hop.set(r.id, ph);
        const s = Math.abs(Math.sin(ph));
        hopY = (flags.reducedMotion ? 0.08 : 0.22) * s;
        // Squash on landing, stretch in the air.
        sq = flags.reducedMotion ? 1 : s < 0.2 ? 0.82 + 0.9 * s : 1 + 0.18 * s;
        earTilt = 0.15 + 0.25 * s;
        if (r.vx < -0.3) facing = -1;
      } else {
        // idle: occasional ear twitch
        const period = 2 + 2 * hash01(r.id, 17);
        const ph = (this.time + hash01(r.id, 19) * period) % period;
        earTilt = ph < 0.15 ? 0.14 : 0;
        if (SPECIES[r.kind].calls && x >= left && x <= right) beak = this.callArcs(g, cam, x, y + 0.3 * S, simTime, flags);
      }
      if (st !== 'scattered' && st !== 'fled') {
        this.lastX.set(r.id, x);
        this.lastY.set(r.id, y);
      }
      if (x < left || x > right || a <= 0) continue;
      // Heavy animals lie down once settled in the refuge (design spec §1).
      fold = st === 'sheltered' && settled ? 1 : 0;
      this.setPose(x, y + hopY, S, facing, earTilt, a, outlineA, sq * (1 + 0.06 * beak), this.hop.get(r.id) ?? 0, fold);
      this.pose.call = beak;
      SPECIES_PAINTERS[r.kind](g, cam, this.pose);
      if (inWater) {
        // Lap water over the lower body.
        const top = cam.sy(y + 0.03 * S + 0.05 * Math.sin(this.time * 2 + r.id));
        const half = 0.26 * S * cam.ppm;
        const bx = cam.sx(x);
        wo.rect(bx - half, top, half * 2, cam.sy(y - 0.2) - top).fill({ color: this.waterColor, alpha: 0.82 });
        wo.rect(bx - half, top - 1, half * 2, 2).fill({ color: FIXED.waterSparkle, alpha: 0.55 });
      }
    }
  }

  // ───────────────────────────── embers & refuges ─────────────────────────────

  drawDrifts(cam: Camera, drifts: readonly Drift[], simTime: number, flags: ViewFlags): void {
    const g = this.drifts;
    g.clear();
    const S = cam.actorScale;
    let gi = 0;
    for (const d of drifts) {
      if (d.x < cam.left - 2 || d.x > cam.right + 2) continue;
      let x = d.x;
      let scale = 1;
      let a = 1;
      if (!d.landed && !flags.reducedMotion) x += 0.3 * Math.sin((simTime - d.bornT) * 1.5);
      if (d.landed) {
        const amp = flags.reducedMotion ? 0 : flags.reducedFlash ? 0.05 : 0.1;
        scale = 1 + amp * Math.sin(this.time * 1.2 * 2 * Math.PI);
        const left = d.smolderT;
        if (left < 3) a = 0.3 + 0.7 * (left / 3);
        if (left < 0.2) a *= left / 0.2;
      }
      const sx = cam.sx(x);
      const sy = cam.sy(d.y + 0.12 * S);
      const h = 0.18 * S * cam.ppm * scale;
      const w = 0.12 * S * cam.ppm * scale;
      g.poly([sx, sy - h / 2, sx + w / 2, sy, sx, sy + h / 2, sx - w / 2, sy])
        .fill({ color: FIXED.driftCore, alpha: a })
        .stroke({ width: 1.5, color: FIXED.driftLine, alpha: a });
      const s = this.driftGlows[gi++];
      if (s) {
        s.visible = true;
        s.x = sx;
        s.y = sy;
        s.width = s.height = 0.6 * 2 * S * cam.ppm;
        s.alpha = 0.5 * a;
      }
    }
    for (let i = gi; i < MAX_DRIFT_GLOWS; i++) {
      const s = this.driftGlows[i];
      if (s) s.visible = false;
    }
  }

  /**
   * Refuges: a tall cool light column visible from a distance, a danger ring on the
   * water that warms with exposure, a bloom + "Safe" when banked, and a grey-out when failed.
   */
  drawRefuges(cam: Camera, refuges: readonly Refuge[], terrain: Terrain, water: number, flags: ViewFlags, edgeMarker = true): void {
    this.waterColor = water;
    let bi = 0;
    const S = cam.actorScale;
    const u = cam.uiScale;
    const rg = this.refugeG;
    rg.clear();
    let nextAhead: Refuge | null = null;
    for (const r of refuges) {
      const d = r.def;
      if (edgeMarker && r.state === 'idle' && d.x0 > cam.right && d.x0 < cam.right + 60 && (!nextAhead || d.x0 < nextAhead.def.x0)) nextAhead = r;
      if (d.x1 < cam.left - 2 || d.x0 > cam.right + 20 || bi >= MAX_BADGES) continue;
      const beacon = this.beacons[bi];
      const badge = this.badges[bi];
      const bloom = this.blooms[bi];
      bi++;
      if (!beacon || !badge || !bloom) continue;
      const danger = refugeDanger(r);
      const midX = (d.x0 + d.x1 + 1) / 2;
      const width = d.x1 - d.x0 + 1;
      // Light column.
      let colA = 0.3;
      let colTint: number = FIXED.coolRing;
      const bankAge = this.time - (this.bankedAt.get(d.id) ?? -99);
      const failAge = this.time - (this.failedAt.get(d.id) ?? -99);
      if (r.state === 'idle') colA = 0.3 + (flags.reducedFlash ? 0 : 0.06 * Math.sin(this.time * 2));
      else if (r.state === 'sheltering') {
        colA = 0.36;
        colTint = lerp3(FIXED.coolRing, FIXED.hotRing, FIXED.dangerRing, danger);
      } else if (r.state === 'banked') colA = 0.22 + 0.4 * Math.max(0, 1 - bankAge / 3);
      else {
        colTint = FIXED.failedRing;
        colA = 0.25 * Math.max(0, 1 - failAge / 2);
      }
      beacon.visible = colA > 0.01;
      beacon.tint = colTint;
      beacon.x = cam.sx(d.x0 - 2);
      beacon.width = (width + 4) * cam.ppm;
      beacon.height = 16 * cam.ppm;
      beacon.y = cam.sy(d.waterY) - beacon.height;
      beacon.alpha = Math.min(1, colA * 1.4);
      // Banked bloom.
      if (r.state === 'banked' && bankAge < 3.5) {
        const k = bankAge / 3.5;
        bloom.visible = true;
        bloom.tint = FIXED.coolRing;
        bloom.x = cam.sx(midX);
        bloom.y = cam.sy(d.waterY + 1);
        bloom.width = (width + 6) * cam.ppm * (0.7 + 0.5 * k);
        bloom.height = 7 * cam.ppm * (0.7 + 0.5 * k);
        bloom.alpha = (flags.reducedFlash ? 0.4 : 0.75) * (1 - k);
      } else bloom.visible = false;
      if (!flags.reducedMotion && REFUGE_RULES[d.kind].soaks) {
        for (let k = 0; k < 3; k++) {
          const cyc = Math.floor((this.time + k * 0.4) / 1.2);
          const ph = ((this.time + k * 0.4) % 1.2) / 1.2;
          const sxm = d.x0 + hash01(cyc * 3 + k, d.id + 41) * (d.x1 - d.x0);
          const sa = Math.sin(ph * Math.PI);
          this.fxG.circle(cam.sx(sxm), cam.sy(d.waterY + 0.02), Math.max(1.2, 0.05 * cam.ppm)).fill({ color: FIXED.waterSparkle, alpha: sa });
        }
      }
      // Danger ring on the water around the huddle.
      if (r.state === 'sheltering' || (r.state === 'banked' && bankAge < 3) || (r.state === 'failed' && failAge < 1.5)) {
        const pulse = r.state === 'sheltering' && danger >= 0.6 && !flags.reducedFlash ? 0.5 + 0.5 * Math.sin(this.time * 3 * Math.PI) : 0;
        const color = r.state === 'sheltering' ? lerp3(FIXED.coolRing, FIXED.hotRing, FIXED.dangerRing, danger) : r.state === 'banked' ? FIXED.coolRing : FIXED.failedRing;
        const ra = r.state === 'failed' ? 1 - failAge / 1.5 : r.state === 'banked' ? 1 - bankAge / 3 : 0.9;
        const rx = (width / 2 + 0.6) * cam.ppm;
        const ry = 0.45 * cam.ppm;
        rg.ellipse(cam.sx(midX - 0.4), cam.sy(d.waterY - 0.05), rx, ry).stroke({ width: Math.max(2, (0.08 + 0.1 * danger) * cam.ppm) + 2 * pulse, color, alpha: ra });
        if (r.state === 'sheltering' && danger > 0.05) {
          rg.ellipse(cam.sx(midX - 0.4), cam.sy(d.waterY - 0.05), rx * 1.12, ry * 1.6).stroke({ width: 1.5, color, alpha: 0.5 * danger * ra });
        }
      }
      // Marker badge
      const cx = cam.sx(midX);
      let bob = 0;
      if (r.state === 'idle' && !flags.reducedMotion) bob = 0.1 * Math.sin(this.time * Math.PI);
      const cy = cam.sy(d.waterY + 3.4 * (S / 1.3) + bob);
      void terrain;
      const { root, g, pill, text } = badge;
      root.visible = true;
      root.x = cx;
      root.y = cy;
      root.alpha = 1;
      root.scale.set(1);
      g.clear();
      pill.clear();
      const R = 15 * u;
      g.circle(0, 0, R).fill({ color: FIXED.plate, alpha: 0.78 });
      let label = '';
      if (r.state === 'idle') {
        g.circle(0, 0, R).stroke({ width: 2.5, color: FIXED.coolRing });
        this.iconDrop(g, 8 * u);
      } else if (r.state === 'sheltering') {
        const pulse = danger >= 0.7 && !flags.reducedFlash ? Math.sin(this.time * 3 * Math.PI) : 0;
        g.circle(0, 0, R).stroke({ width: 2.5 + 1.5 * danger + pulse, color: lerp3(FIXED.coolRing, FIXED.hotRing, FIXED.dangerRing, danger) });
        const sweep = Math.min(1, r.failAccum / REFUGE.FAIL_TIME);
        if (sweep > 0.01) {
          g.arc(0, 0, R + 3 * u, -Math.PI / 2, -Math.PI / 2 + sweep * Math.PI * 2).stroke({ width: 4, color: FIXED.sweep });
        }
        this.iconHourglass(g, 8 * u);
        if (danger >= 0.7) this.iconFlame(g, R * 0.75, -R * 0.75, 5 * u);
        label = String(r.count);
      } else if (r.state === 'banked') {
        let sc = 1;
        if (bankAge < 0.3) sc = 1 + 0.25 * Math.sin((bankAge / 0.3) * Math.PI);
        if (bankAge > 6) {
          sc = 0.8;
          root.alpha = 0.7;
        }
        root.scale.set(sc);
        g.circle(0, 0, R).fill({ color: mix(FIXED.plate, FIXED.coolRing, 0.25), alpha: 0.9 });
        g.circle(0, 0, R).stroke({ width: 3, color: FIXED.coolRing });
        this.iconCheck(g, 8 * u);
        label = `${t('world.refuge.safe')} ${r.count}`;
      } else {
        if (failAge > 3) root.alpha = 0.5;
        for (let k = 0; k < 10; k++) {
          const a0 = (k / 10) * Math.PI * 2;
          g.arc(0, 0, R, a0, a0 + (Math.PI * 2) / 10 * 0.6).stroke({ width: 2.5, color: FIXED.failedRing });
        }
        this.iconAway(g, 8 * u);
      }
      if (label) {
        if (badge.shown !== label) {
          text.text = label;
          badge.shown = label;
        }
        text.style.fontSize = 12 * u;
        text.visible = true;
        const pw = text.width + 12 * u;
        const ph = text.height + 4 * u;
        pill.roundRect(R + 2 * u, -ph / 2, pw, ph, ph / 2).fill({ color: FIXED.plate, alpha: 0.78 });
        text.x = R + 8 * u;
        text.y = 0;
      } else {
        text.visible = false;
      }
    }
    for (let i = bi; i < MAX_BADGES; i++) {
      const b = this.badges[i];
      const be = this.beacons[i];
      const bl = this.blooms[i];
      if (b) b.root.visible = false;
      if (be) be.visible = false;
      if (bl) bl.visible = false;
    }
    // A stream ahead, off screen: a cool glow on the right edge at water height.
    const eg = this.edgeGlow;
    if (nextAhead) {
      const dist = nextAhead.def.x0 - cam.right;
      const k = 1 - dist / 60;
      eg.visible = true;
      eg.x = cam.w;
      eg.y = Math.min(cam.h * 0.85, Math.max(cam.h * 0.2, cam.sy(nextAhead.def.waterY + 2)));
      eg.width = 5 * cam.ppm;
      eg.height = 12 * cam.ppm;
      eg.alpha = 0.25 + 0.35 * k + (flags.reducedFlash ? 0 : 0.08 * Math.sin(this.time * 3));
    } else eg.visible = false;
  }

  private iconDrop(g: Graphics, s: number): void {
    g.moveTo(0, -s)
      .bezierCurveTo(s * 0.9, -0.1 * s, s * 0.7, s * 0.8, 0, s * 0.8)
      .bezierCurveTo(-s * 0.7, s * 0.8, -s * 0.9, -0.1 * s, 0, -s)
      .stroke({ width: 2, color: FIXED.plateInk, join: 'round' });
  }

  private iconHourglass(g: Graphics, s: number): void {
    g.moveTo(-0.6 * s, -s).lineTo(0.6 * s, -s).lineTo(-0.6 * s, s).lineTo(0.6 * s, s).closePath().stroke({ width: 2, color: FIXED.plateInk, join: 'round' });
  }

  private iconCheck(g: Graphics, s: number): void {
    g.moveTo(-0.75 * s, 0).lineTo(-0.2 * s, 0.6 * s).lineTo(0.8 * s, -0.6 * s).stroke({ width: 2.5, color: FIXED.plateInk, cap: 'round', join: 'round' });
  }

  private iconAway(g: Graphics, s: number): void {
    g.moveTo(-0.6 * s, 0.6 * s)
      .lineTo(0.6 * s, -0.6 * s)
      .moveTo(-0.1 * s, -0.6 * s)
      .lineTo(0.6 * s, -0.6 * s)
      .lineTo(0.6 * s, 0.1 * s)
      .stroke({ width: 2, color: FIXED.plateInk, cap: 'round', join: 'round' });
  }

  private iconFlame(g: Graphics, x: number, y: number, s: number): void {
    g.circle(x, y, s * 1.3).fill({ color: FIXED.plate });
    g.moveTo(x, y - s)
      .quadraticCurveTo(x + s, y, x + 0.5 * s, y + s * 0.8)
      .lineTo(x - 0.5 * s, y + s * 0.8)
      .quadraticCurveTo(x - s, y, x, y - s)
      .fill({ color: FIXED.dangerRing });
  }

  drawFx(cam: Camera, dt: number, flags: ViewFlags): void {
    const g = this.fxG;
    for (const f of this.fx) {
      if (!f.active) continue;
      f.t += dt;
      const t = f.t / f.life;
      if (t >= 1) {
        f.active = false;
        continue;
      }
      if (f.kind === 'ring') {
        const r = (0.2 + 0.4 * t) * cam.ppm * cam.actorScale;
        g.circle(cam.sx(f.x), cam.sy(f.y), r).stroke({ width: 2, color: FIXED.rabbitTail, alpha: 0.6 * (1 - t) });
      } else if (f.kind === 'drop') {
        const e = 1 - Math.pow(1 - t, 3);
        const r = (0.1 + 1.1 * e) * cam.ppm;
        g.circle(cam.sx(f.x), cam.sy(f.y), r).stroke({ width: 2.5, color: FIXED.sweep, alpha: (flags.reducedFlash ? 0.5 : 0.9) * (1 - t) });
      } else if (f.kind === 'splash') {
        const e = 1 - Math.pow(1 - t, 2);
        const rx = (0.15 + 0.7 * e) * cam.ppm * cam.actorScale;
        g.ellipse(cam.sx(f.x), cam.sy(f.y), rx, rx * 0.3).stroke({ width: 2, color: FIXED.waterSparkle, alpha: 0.9 * (1 - t) });
        if (!flags.reducedMotion) {
          for (let k = -1; k <= 1; k += 2) {
            const dx = k * (0.15 + 0.35 * t) * cam.actorScale;
            const dy = 0.6 * t * (1 - t) * 4 * 0.3 * cam.actorScale;
            g.circle(cam.sx(f.x + dx), cam.sy(f.y + dy), Math.max(1.5, 0.05 * cam.ppm)).fill({ color: FIXED.droplet, alpha: 1 - t });
          }
        }
      } else if (f.kind === 'sparkle') {
        const s2 = Math.max(2, 0.08 * cam.ppm) * (1 - t);
        const x = cam.sx(f.x);
        const y = cam.sy(f.y + 0.8 * t);
        g.moveTo(x - s2 * 2, y).lineTo(x + s2 * 2, y).moveTo(x, y - s2 * 2).lineTo(x, y + s2 * 2).stroke({ width: 1.5, color: FIXED.sweep, alpha: 1 - t });
      } else if (f.kind === 'dust' || f.kind === 'ashDust') {
        const e = 1 - Math.pow(1 - t, 2);
        const color = f.kind === 'ashDust' ? FIXED.ashTop : 0x9c9374;
        const a = (f.kind === 'ashDust' ? 0.7 : 0.5) * (1 - t);
        for (let k = -1; k <= 1; k += 2) {
          const dx = k * (0.2 + 0.7 * e) * cam.actorScale;
          g.circle(cam.sx(f.x + dx), cam.sy(f.y + 0.15 * e), (0.12 + 0.18 * e) * cam.ppm * cam.actorScale).fill({ color, alpha: a });
        }
      } else if (f.kind === 'flash') {
        const r = (0.3 + 0.6 * t) * cam.ppm * cam.actorScale;
        g.circle(cam.sx(f.x), cam.sy(f.y), r).fill({ color: FIXED.emberGlow, alpha: (flags.reducedFlash ? 0.2 : 0.4) * (1 - t) });
      } else if (f.kind === 'droplet') {
        f.y -= 2 * dt;
        g.circle(cam.sx(f.x), cam.sy(f.y), Math.max(1.2, 0.04 * cam.ppm)).fill({ color: FIXED.droplet, alpha: 1 - t });
      }
    }
  }

  /** Advances animation time and clears the per-frame effects canvas; call before drawRefuges/drawFx. */
  beginFrame(dt: number): void {
    this.time += dt;
    this.fxG.clear();
  }

  hideFoxExtras(): void {
    this.emberGlow.visible = false;
  }

  /** Expose the shared glow container for title-only effects. */
  get glow(): Container {
    return this.glowLayer;
  }

  static pose(f: FoxState, alpha: number, terrain: Terrain, out: FoxPose): FoxPose {
    out.x = f.prevX + (f.x - f.prevX) * alpha;
    out.y = f.prevY + (f.y - f.prevY) * alpha;
    out.vx = f.vx;
    out.vy = f.vy;
    out.grounded = f.grounded;
    out.dashing = f.dashT > 0;
    out.soakT = f.soakT;
    out.inWater = f.inWater;
    out.facing = f.facing;
    out.slope = terrain.slopeAt(out.x);
    return out;
  }
}


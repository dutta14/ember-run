import { Color, type PointLight } from 'three';
import { ART, LAYER, RENDER3D } from '../../config';
import { CELL_BURNING, CELL_BURNT, KIND_BACKBURN, type FireGrid } from '../../sim/fire';
import { clusterFireLights, type LightSlot } from '../shared/view3d';
import { Batch, createFlameFx, type FlameFx } from './batch';
import { FlameFront, frontSpan, preheatK, smoothNoise1, tailK, type EntrySide } from './flameFront';
import { BACK_GAIN } from './flame';
import { h01, type Frame } from './frame';
import type { FogUniforms } from './materials';
import { treeZ } from './trees';

const LAYER_W = [1, 1.6, 3] as const;
const C_GROUND = new Color(0xff8a3d);
const C_SHRUB = new Color(0xff7a2a);
const C_CANOPY = new Color(0xff6a20);
const C_BACK = new Color(ART.FIRELIGHT.back);
const C_GLOW = new Color(0xff6a2a);
const C_SPARK0 = new Color(0xffd27a);
const C_SPARK1 = new Color(0xff6a2a);
const C_DRIFT = new Color(0xffd27a);
const C_RING = new Color(0xfff3d6);
/** §D.1: backburn flames use their own ramp, are 0.45× as tall and never bloom; wildfire × 1.1. */
const BACK_HK = ART.FLAME.backH;
const WILD_HK = ART.FLAME.wildH;
/** Flame-card kinds (iMisc.x) for the §D.1 ramps. */
const K_WILD = 0;
const K_BACK = 1;
/** §D.3 ember streak: length = |v|·0.035 s, aspect ≤ 4:1. */
const STREAK_S = 0.035;
const C_FIZZLE = new Color(0xb8a898);
/** D7b: a spark that jumped a gap gets a brighter, longer arc. */
const C_JUMP = new Color(0xffe2a0);

interface Arc {
  active: boolean;
  t: number;
  fx: number;
  fy: number;
  tx: number;
  ty: number;
  apex: number;
  /** D7b: crossed a gap (brighter, slower, wider trail). */
  jump: boolean;
}

interface LightState {
  x: number;
  y: number;
  i: number;
  color: Color;
}

/**
 * Fire spectacle: flame cards (ground/shrub/canopy/crown plume/back wall/foreground licks),
 * base glows, sparks, spot-fire arcs, smouldering drift embers, and the clustered point
 * lights that make the fire light the forest. Stateless per frame except arcs and lights.
 */
export class FireView {
  readonly flames: Batch;
  readonly glows: Batch;
  readonly sparks: Batch;
  readonly lights: PointLight[];
  /** Shared flame-shader switches (wind, tier octaves, tear, reduced motion/flash). */
  readonly fx: FlameFx = createFlameFx();
  /** §D.3 streaked embers (H/M); Low draws round points. */
  streaks = true;
  private readonly slots: LightSlot[] = [];
  private readonly lstate: LightState[] = [];
  private readonly arcs: Arc[] = [];
  private fire: FireGrid | null = null;
  private readonly scoreFn = (col: number): number => this.score(col);
  private readonly c = new Color();
  /** §4.1b: the wild front guttering at a gap [x0 − 6, x0] since `gutterT0`. */
  private gutterX = 0;
  private gutterT0 = -1;
  private now = 0;
  /** Owner item 5: renderer-side creeping-front state (per-cell ignition time, creep, release). */
  readonly front = new FlameFront();
  /** Pre-ignition hot spots this frame, flat [x, y, k] (read by the smoke view for wisps). */
  readonly preheat: number[] = [];
  private readonly span: [number, number] = [0, 0];
  particles = 0;
  activeLights = 0;

  constructor(fog: FogUniforms, time: { value: number }, lights: PointLight[]) {
    this.flames = new Batch({ cap: 900, facing: 'cyl', shape: 'flame', additive: false, fog, time, fx: this.fx, renderOrder: 20 });
    this.glows = new Batch({ cap: 80, facing: 'sph', shape: 'soft', additive: true, fog, time, renderOrder: 19 });
    this.sparks = new Batch({ cap: 480, facing: 'sph', shape: 'soft', additive: true, fog, time, renderOrder: 21 });
    this.lights = lights;
    for (let i = 0; i < lights.length; i++) this.lstate.push({ x: 0, y: 0, i: 0, color: new Color(C_GROUND) });
    for (let i = 0; i < 4; i++) this.arcs.push({ active: false, t: 0, fx: 0, fy: 0, tx: 0, ty: 0, apex: 0, jump: false });
  }

  reset(): void {
    for (const a of this.arcs) a.active = false;
    for (const l of this.lstate) l.i = 0;
    this.gutterT0 = -1;
    this.front.reset();
  }

  /** Owner item 5: a cell about to ignite glows at the edge facing the fire and shows a few tiny flames. */
  private preheatCell(fire: FireGrid, col: number, gy: number, time: number, cap: number): void {
    if (!fire.groundUnburned(col)) return;
    const pk = preheatK(this.front.heatRatio(fire, col, LAYER.GROUND));
    if (pk <= 0) return;
    const edge = fire.isBurning(col - 1) ? 0.08 : fire.isBurning(col + 1) ? 0.92 : col <= fire.frontX ? 0.92 : 0.08;
    const x = col + edge;
    this.glows.push(x, gy + 0.12, 0.5, 1.3, 0.55, 1, 0.55, 0.25, 0.4 * pk, 0, 1.2, 0, 0);
    this.preheat.push(x, gy, pk);
    if (pk < 0.15) return;
    for (let k = 0; k < 2 && this.flames.count < cap; k++) {
      const s1 = h01(col, 820 + k);
      const g = smoothNoise1(time / (0.5 + 0.3 * s1) + s1 * 19, col * 8 + 5 + k);
      const h = (0.2 + 0.55 * pk) * (0.5 + 0.5 * g) * WILD_HK;
      this.flames.push(x + (s1 - 0.5) * 0.3, gy - 0.1, k === 0 ? 0.4 : -0.8, 0.45, h, 1, 1, 1, 0.75 * pk, K_WILD, 0.45 + 0.3 * pk, 1, s1 * 10);
    }
  }

  /** §4.1b: the main front stalled at a gap starting at `x0`: its flames gutter, sparks fizzle. */
  gutter(x0: number): void {
    this.gutterX = x0;
    this.gutterT0 = this.now;
  }

  /** 0 (normal) → 1 (fully guttered) for a wild cell at `col`. */
  private gutterK(col: number): number {
    if (this.gutterT0 < 0) return 0;
    const age = this.now - this.gutterT0;
    if (age > 8) return 0;
    if (col > this.gutterX + 0.5 || col < this.gutterX - 7) return 0;
    const inK = Math.min(1, age / 1.2);
    const outK = age > 6 ? 1 - (age - 6) / 2 : 1;
    return inK * outK;
  }

  /** D7b: mark the newest arc (just started by `spotArc`) as a gap jump. */
  jumpArc(fx: number, tx: number): void {
    for (const a of this.arcs) if (a.active && a.t === 0 && Math.abs(a.fx - fx) < 1.5 && Math.abs(a.tx - tx) < 1.5) a.jump = true;
  }

  spotArc(fx: number, fy: number, tx: number, ty: number): void {
    const a = this.arcs.find((x) => !x.active) ?? this.arcs[0];
    if (!a) return;
    a.active = true;
    a.t = 0;
    a.fx = fx;
    a.fy = fy;
    a.tx = tx;
    a.ty = ty;
    a.apex = Math.max(fy, ty) + Math.max(6, 0.35 * Math.abs(tx - fx));
    a.jump = false;
  }

  private score(col: number): number {
    const f = this.fire;
    if (!f) return 0;
    let s = 0;
    for (let l = 0; l < 3; l++) {
      const I = f.layerIntensity(col, l);
      if (I <= 0) continue;
      s += I * (LAYER_W[l] ?? 1) * (f.cellKind(col, l) === KIND_BACKBURN ? 0.7 : 1);
    }
    return s;
  }

  update(fr: Frame, inLights: boolean): void {
    const fire = fr.title ? null : fr.world.fire;
    this.fire = fire;
    const fl = this.flames;
    const gl = this.glows;
    const sp = this.sparks;
    fl.begin();
    gl.begin();
    sp.begin();
    const caps = fr.caps;
    const rm = fr.flags.reducedMotion ? 0.5 : 1;
    const flameCap = Math.min(fl.cap, Math.floor(caps.flames * rm));
    const sparkCap = Math.min(sp.cap, Math.floor(caps.sparks * rm));
    const time = fr.time;
    this.now = time;
    const t = fr.world.terrain;
    const wind = fr.wind;
    const dir = wind >= 0 ? 1 : -1;
    this.fx.uWind.value = wind;
    const front = this.front;
    front.reducedFlash = fr.flags.reducedFlash; // M3.7 B: spot-fire ramp without the flare
    if (fire) front.update(fire, time, fr.alpha, fr.dt);
    else front.reset();
    this.preheat.length = 0;
    if (fire && (fire.burningCount > 0 || front.live)) {
      const lo = Math.max(fr.c0, fire.activeMin);
      const hi = Math.min(fr.c1, fire.activeMax);
      const span = this.span;
      // Back wall first (furthest), then the strip.
      this.backWall(fr, fire, flameCap);
      for (let col = lo; col <= hi; col++) {
        const gy = t.heightAt(col + 0.5);
        for (let l = 0; l < 3; l++) {
          const fk = front.idx(fire, col, l);
          const vis = front.vis[fk] ?? 0;
          if (vis <= 0) {
            if (l === LAYER.GROUND) this.preheatCell(fire, col, gy, time, flameCap);
            continue;
          }
          const I = front.lastI[fk] ?? 0;
          if (I <= 0) continue;
          // Owner item 5: the cell fills from the burning neighbour's side, grows over 0.4–0.8 s,
          // shrinks over its last fuel and fades out after burning stops: never a binary on/off.
          frontSpan(front.progress(fk), (front.side[fk] ?? 0) as EntrySide, span);
          const a0 = span[0];
          const sw = span[1] - span[0];
          const f0 = fire.cellFuel0(col, l);
          const presence = front.growth(fk) * (f0 > 0 ? tailK(fire.cellFuel(col, l) / f0) : 0.3) * (0.4 + 0.6 * vis);
          const back = fire.cellKind(col, l) === KIND_BACKBURN;
          const nCards = caps.cardsPerCell[l] ?? 1;
          const gk = back ? 0 : this.gutterK(col);
          const hk = back ? BACK_HK : WILD_HK * (1 - 0.65 * gk);
          // Gutter: intensity drops easeInQuad-style as the front hits burnt ground.
          const heat = back ? Math.min(1, 0.5 + 0.4 * I) : Math.min(1, (0.55 + 0.45 * I) * (1 - 0.6 * gk * gk));
          const kind = back ? K_BACK : K_WILD;
          const gain = back ? BACK_GAIN : 1 + 0.15 * I;
          for (let k = 0; k < nCards; k++) {
            if (fl.count >= flameCap) break;
            const s1 = h01(col * 3 + l, k);
            const s2 = h01(col * 3 + l, k + 50);
            const life = 0.55 + 0.5 * s2;
            const ph = (time / life + s1) % 1;
            // Wild cards breathe on smooth time noise (no collapse/re-roll); backburn keeps its crawl cycle.
            const grow = back ? Math.sin(Math.PI * Math.min(1, ph * 1.15)) : smoothNoise1(time / life + s1 * 37, (col * 3 + l) * 8 + k);
            const u = 0.5 + (s2 - 0.5) * (back ? 0.6 : 0.95);
            // Backburn cards creep in the spread direction over their life (a readable crawl).
            const x = back ? col + a0 + u * sw + dir * (ph - 0.3) * 0.9 * sw : col + a0 + u * sw + wind * 0.03 * grow;
            let y = gy;
            let z = 0;
            let w = 1.0;
            let h = 1.7 + 0.9 * s1;
            let aloft = 0;
            if (l === LAYER.GROUND) {
              z = k % 2 === 0 ? -1.2 : 0.6;
              y = gy - 0.1;
            } else if (l === LAYER.SHRUB) {
              z = -0.6;
              w = 1.5;
              h = 2.6 + 1.1 * s1;
              y = gy - 0.1;
            } else {
              const tree = t.treeAtCol(col);
              const H = tree ? tree.height : 8;
              z = treeZ(H) + 0.4;
              w = 2.2;
              h = 4 + 2.4 * s1;
              aloft = 100;
              y = gy + H * (0.25 + 0.5 * h01(col, k + 90));
              if (k === nCards - 1) {
                // Crown plume rising off the top of the tree.
                w = 3.6;
                h = 1.2 * H * (0.8 + 0.4 * I);
                y = gy + 0.55 * H;
              }
            }
            const ch = h * hk * (0.55 + 0.6 * grow) * (0.6 + 0.6 * I) * presence;
            let cw = w * (0.75 + 0.35 * grow) * (back ? 1.2 : 1) * (0.55 + 0.45 * Math.max(sw, presence));
            // Cards floating in a crown stay upright tongues (≤ 0.45 h wide), never a flat wide cap.
            if (aloft) cw = Math.min(cw, 0.45 * ch);
            const al = back ? 0.9 * Math.min(1, grow * 1.6) : 0.9;
            fl.push(x, y, z, cw, ch, 1, 1, 1, al * vis, kind, heat, gain, s1 * 10 + aloft);
          }
          // Foreground licks in front of the strip for ground fire.
          if (l === LAYER.GROUND && col % 3 === 0 && fl.count < flameCap) {
            const s1 = h01(col, 777);
            const grow = smoothNoise1(time / 0.7 + s1 * 23, col * 8 + 7);
            fl.push(col + a0 + 0.5 * sw, gy - 0.27, 1.2, 0.9 * (back ? 1.2 : 1), (1.2 + 0.8 * I) * (0.3 + 0.7 * grow) * hk * presence, 1, 1, 1, 0.85 * vis, kind, heat * 0.9, gain, s1 * 10);
          }
          // Backburn leading edge: a low creeping glow line + embers crawling downwind.
          if (back && l === LAYER.GROUND && !fire.isBurning(col + dir) && fire.cellState(col + dir, LAYER.GROUND) !== CELL_BURNT) {
            // M3.7 B: an irregular, flickering low edge (two jittered blobs per column), not a hard bar.
            const ex = col + (dir > 0 ? span[1] : span[0]);
            for (let k = 0; k < 2; k++) {
              const nz = smoothNoise1(time * (fr.flags.reducedFlash ? 0 : 1.3) + col * 0.71 + k * 5.3, col * 13 + k);
              const fk = fr.flags.reducedFlash ? 0.8 : 0.55 + 0.45 * nz;
              const jx = (h01(col, 880 + k) - 0.5) * 0.8 + (nz - 0.5) * 0.3;
              gl.push(ex + jx - dir * 0.3 * k, gy + 0.06 + 0.08 * h01(col, 890 + k), 0.4 - 0.25 * k, 0.8 + 0.9 * h01(col, 900 + k), 0.22 + 0.22 * fk, 1, 0.58 + 0.08 * nz, 0.26, 0.4 * fk * vis * presence, 0, 1.4, 0, 0);
            }
            for (let k = 0; k < 3 && sp.count < sparkCap; k++) {
              const u = (time * 0.9 + k / 3) % 1;
              sp.push(col + (dir > 0 ? span[1] : span[0]) + dir * (1.2 * u - 0.3), gy + 0.08, 0.9 - k * 0.6, 0.12, 0.12, 1, 0.7, 0.35, 0.9 * (1 - u) * vis * presence, 0, 3, 0, 0);
            }
          }
          // Sparks off canopy and ground fire.
          const nSp = l === LAYER.CANOPY ? 3 : l === LAYER.SHRUB ? 1 : col % 2 === 0 ? 1 : 0;
          for (let k = 0; k < nSp; k++) {
            if (sp.count >= sparkCap) break;
            const s1 = h01(col * 7 + l, k + 300);
            const s2 = h01(col * 7 + l, k + 400);
            const life = 1 + 1.2 * s2;
            const age = ((time + s1 * life) % life) / 1;
            const u = age / life;
            const tree = l === LAYER.CANOPY ? t.treeAtCol(col) : null;
            const by = gy + (tree ? tree.height * 0.7 : 1);
            const rise = 2 + 2 * s1;
            const fz = gk > 0 && l !== LAYER.CANOPY ? gk : 0;
            const curl = 0.4 * Math.sin(age * 5 + s1 * 9) * rm;
            const px = col + a0 + s2 * sw + wind * (0.6 + 0.4 * age) * 0.5 * age + curl;
            // Fizzling at a gap: sparks barely lift, grey out and die fast.
            const decay = Math.exp(-age / 2.5);
            const py = by + rise * age * decay * (1 - 0.7 * fz);
            this.c.copy(C_SPARK0).lerp(C_SPARK1, u).lerp(C_FIZZLE, fz * Math.min(1, u * 2));
            const a = (1 - u) * (u < 0.1 ? u * 10 : 1) * (1 - 0.5 * fz) * vis * presence;
            const sz = 0.12;
            let len = sz;
            let rot = 0;
            if (this.streaks) {
              const vx = wind * 0.5 * (0.6 + 0.8 * age) + 2 * 0.4 * Math.cos(age * 5 + s1 * 9) * rm;
              const vy = rise * decay * (1 - age / 2.5) * (1 - 0.7 * fz);
              len = Math.min(sz * 4, Math.max(sz, Math.hypot(vx, vy) * STREAK_S + sz));
              rot = Math.atan2(vy, vx) - Math.PI / 2;
            }
            sp.push(px, py, (tree ? treeZ(tree.height) : -0.5) + 0.8, sz, len, this.c.r, this.c.g, this.c.b, a, rot, u < 0.25 ? 4 + 2 * (1 - u * 4) : 4, 0, 0);
          }
        }
      }
    }
    // Smouldering drifts (landed embers) and the glow of floating ones.
    if (!fr.title) {
      for (const d of fr.world.embers.drifts) {
        if (d.x < fr.c0 || d.x > fr.c1) continue;
        const pulse = 0.75 + 0.25 * Math.sin(time * 6 + d.id);
        gl.pushC(d.x, d.y + 0.15, 0.2, 0.6, 0.6, C_DRIFT, 0.35 * pulse, 0, 0.8, 0, 0);
        sp.pushC(d.x, d.y + 0.1, 0.25, 0.14, 0.14, C_SPARK0, 1, 0, 2, 0, 0);
      }
    }
    this.updateArcs(fr);
    this.updateLights(fr, fire, inLights);
    fl.end();
    sp.end();
    gl.end();
    this.particles = fl.count + sp.count + gl.count;
  }

  /** Forest burning behind the strip: tall cards at z −6 over [frontX − 20, frontX]. */
  private backWall(fr: Frame, fire: FireGrid, cap: number): void {
    if (fr.frontX === null) return;
    // Owner item 5: follow the creeping visual edge, on a world-anchored step grid (no re-sampling
    // as the front advances a column), with soft fades at both ends of the wall.
    const lead = this.front.leadX ?? fr.frontX;
    const t = fr.world.terrain;
    const fl = this.flames;
    const step = fr.caps.wallStep;
    const tail = lead - 22;
    const x0 = Math.ceil(Math.max(fr.c0, tail) / step) * step;
    for (let x = x0; x <= lead + 1; x += step) {
      if (fl.count >= cap) return;
      const col = Math.floor(x);
      const gs = fire.cellState(col, LAYER.GROUND);
      const cs = fire.cellState(col, LAYER.CANOPY);
      if (gs === 0 && cs === 0 && x < lead - 1) continue;
      if (fire.cellKind(col, LAYER.GROUND) === KIND_BACKBURN) continue;
      let k = Math.min(1, (lead + 1 - x) / 2.5) * Math.min(1, (x - tail) / 3);
      if (gs === CELL_BURNT && cs !== CELL_BURNING) {
        const bt = fire.burntAt[t.idx(col)] ?? -1;
        const age = bt >= 0 ? fire.time - bt : 0;
        k *= Math.max(0, 1 - age / 5);
      }
      if (k <= 0) continue;
      const s1 = h01(Math.round(x / step), 900);
      const life = 0.8 + 0.5 * s1;
      const grow = smoothNoise1(fr.time / life + s1 * 29, Math.round(x / step));
      const dist = (lead - x) / 22;
      const h = Math.max(6, (8 + 6 * h01(Math.round(x / step), 901)) * (1 - 0.4 * dist)) * k * (0.65 + 0.45 * grow);
      fl.push(x + (s1 - 0.5) * step * 0.6, t.heightAt(x) - 0.4, -6 - 2 * h01(Math.round(x / step), 902), 5, h * WILD_HK, 1, 1, 1, 0.85 * k, K_WILD, 0.8 * k, 1.05, s1 * 10);
    }
  }

  private updateArcs(fr: Frame): void {
    const sp = this.sparks;
    const gl = this.glows;
    for (const a of this.arcs) {
      if (!a.active) continue;
      a.t += fr.dt;
      const T = a.jump ? 0.9 : 0.6;
      const hold = a.jump ? 2.2 : 0.8;
      if (a.t > T + hold) {
        a.active = false;
        continue;
      }
      const u = Math.min(1, a.t / T);
      // Head + trail along a parabola from the crown to the landing point. A gap jump draws
      // the whole arc as a glowing ribbon that lingers, so the crossing reads after the fact.
      const N = a.jump ? 56 : 12;
      const step = a.jump ? 1 / 56 : 0.025;
      for (let k = 0; k < N; k++) {
        const uu = u - k * step;
        if (uu < 0) break;
        const x = a.fx + (a.tx - a.fx) * uu;
        const lin = a.fy + (a.ty - a.fy) * uu;
        const y = lin + 4 * (a.apex - Math.max(a.fy, a.ty)) * uu * (1 - uu);
        const tail = a.jump ? 0.55 + 0.45 * (1 - k / N) : 1 - k / 12;
        const fade = tail * (u >= 1 ? Math.max(0, 1 - (a.t - T) / (a.jump ? hold : 0.4)) : 1);
        const sz = a.jump ? 0.62 * (1 - k / (N * 1.6)) : 0.35 * (1 - k / 14);
        sp.pushC(x, y, 0.3, sz, sz, k === 0 ? C_RING : a.jump ? C_JUMP : C_SPARK0, fade, 0, k === 0 ? 8 : a.jump ? 5 : 4, 0, 0);
        if (a.jump && k % 4 === 0) gl.pushC(x, y, 0.2, 2.2, 2.2, C_GLOW, 0.45 * fade, 0, 1.5, 0, 0);
      }
      if (u >= 1) {
        const lt = Math.min(1, (a.t - T) / 0.8);
        gl.pushC(a.tx, a.ty + 0.3, 0.3, 2 + 4 * lt, 2 + 4 * lt, C_GLOW, 0.8 * (1 - lt), 0, 3, 0, 0);
      }
    }
  }

  private updateLights(fr: Frame, fire: FireGrid | null, inLights: boolean): void {
    const lights = this.lights;
    const maxL = inLights ? fr.caps.lights : 0;
    const n = fire && fire.burningCount > 0 && maxL > 0 ? clusterFireLights(Math.max(fr.c0, fire.activeMin), Math.min(fr.c1, fire.activeMax), this.scoreFn, RENDER3D.LIGHT_BIN_M, maxL, this.slots) : 0;
    const t = fr.world.terrain;
    const k = 1 - Math.exp(-fr.dt / 0.15);
    const fadeK = Math.min(1, fr.dt / 0.25);
    let active = 0;
    for (let i = 0; i < lights.length; i++) {
      const L = lights[i];
      const s = this.lstate[i];
      if (!L || !s) continue;
      const slot = i < n ? this.slots[i] : undefined;
      if (slot && fire) {
        const col = Math.floor(slot.x);
        const cI = fire.layerIntensity(col, LAYER.CANOPY);
        const tree = cI > 0 ? t.treeAtCol(col) : null;
        const gy = t.heightAt(slot.x);
        const ty = tree ? gy + 0.6 * tree.height : gy + (fire.layerIntensity(col, LAYER.SHRUB) > 0 ? 1.5 : 0.8);
        const back = fire.cellKind(col, LAYER.GROUND) === KIND_BACKBURN;
        if (s.i <= 0.001) {
          s.x = slot.x;
          s.y = ty;
        }
        s.x += (slot.x - s.x) * k;
        s.y += (ty - s.y) * k;
        const cd = (tree ? 130 : 55) * ART.FIRELIGHT.intensityK;
        const mean = Math.min(1.6, slot.score / (RENDER3D.LIGHT_BIN_M * 2));
        const target = cd * (0.45 + 0.55 * mean);
        s.i += (target - s.i) * fadeK;
        s.color.copy(back ? C_BACK : tree ? C_CANOPY : fire.layerIntensity(col, LAYER.SHRUB) > 0 ? C_SHRUB : C_GROUND);
      } else {
        s.i += (0 - s.i) * fadeK;
        if (s.i < 0.01) s.i = 0;
      }
      // §D.5: fbm-ish flicker × slow breathing; one seed per light so clusters don't strobe.
      const tt = fr.time;
      const nz = 0.5 + 0.25 * Math.sin(tt * 6.1 + i * 2.1) + 0.15 * Math.sin(tt * 11.3 + i * 4.7) + 0.1 * Math.sin(tt * 17.9 + i);
      const flick = fr.flags.reducedFlash ? 1 : (0.78 + 0.22 * nz) * (1 + 0.06 * Math.sin(2 * Math.PI * 0.4 * tt));
      L.position.set(s.x, s.y, RENDER3D.LIGHT_Z);
      L.intensity = s.i * flick;
      L.color.copy(s.color);
      L.distance = ART.FIRELIGHT.distance;
      if (s.i > 0) active++;
      // Base glow under each light cluster.
      if (s.i > 0.5) this.glows.pushC(s.x, t.heightAt(s.x) + 1.2, -1.5, 20, 5, C_GLOW, Math.min(0.3, s.i / 200), 0, 1, 0, 0);
    }
    this.activeLights = active;
  }

  dispose(): void {
    this.flames.dispose();
    this.glows.dispose();
    this.sparks.dispose();
  }
}

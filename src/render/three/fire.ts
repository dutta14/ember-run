import { Color, type PointLight } from 'three';
import { LAYER, RENDER3D } from '../../config';
import { CELL_BURNING, CELL_BURNT, KIND_BACKBURN, type FireGrid } from '../../sim/fire';
import { clusterFireLights, type LightSlot } from '../shared/view3d';
import { Batch } from './batch';
import { h01, type Frame } from './frame';
import type { FogUniforms } from './materials';
import { treeZ } from './trees';

const LAYER_W = [1, 1.6, 3] as const;
const C_GROUND = new Color(0xff8a3d);
const C_CANOPY = new Color(0xff7a2a);
const C_BACK = new Color(0xffa050);
const C_GLOW = new Color(0xff6a2a);
const C_SPARK0 = new Color(0xffd27a);
const C_SPARK1 = new Color(0xff6a2a);
const C_DRIFT = new Color(0xffd27a);
const C_RING = new Color(0xfff3d6);
/** §4.1b: backburn flames are low, amber and creep downwind (vs the tall yellow-orange wildfire). */
const BACK_TINT = [1.0, 0.72, 0.5] as const;
const BACK_HK = 0.42;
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
  particles = 0;
  activeLights = 0;

  constructor(fog: FogUniforms, time: { value: number }, lights: PointLight[]) {
    this.flames = new Batch({ cap: 900, facing: 'cyl', shape: 'flame', additive: false, fog, time, renderOrder: 20 });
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
    if (fire && fire.burningCount > 0) {
      const lo = Math.max(fr.c0, fire.activeMin);
      const hi = Math.min(fr.c1, fire.activeMax);
      // Back wall first (furthest), then the strip.
      this.backWall(fr, fire, flameCap);
      for (let col = lo; col <= hi; col++) {
        if (!fire.isBurning(col)) continue;
        const gy = t.heightAt(col + 0.5);
        for (let l = 0; l < 3; l++) {
          const I = fire.layerIntensity(col, l);
          if (I <= 0) continue;
          const back = fire.cellKind(col, l) === KIND_BACKBURN;
          const nCards = caps.cardsPerCell[l] ?? 1;
          const gk = back ? 0 : this.gutterK(col);
          const hk = back ? BACK_HK : 1 - 0.65 * gk;
          const heat = Math.min(1, (0.55 + 0.45 * I) * (back ? 0.72 : 1 - 0.35 * gk));
          const tr = back ? BACK_TINT[0] : 1;
          const tg = back ? BACK_TINT[1] : 1;
          const tb = back ? BACK_TINT[2] : 1;
          for (let k = 0; k < nCards; k++) {
            if (fl.count >= flameCap) break;
            const s1 = h01(col * 3 + l, k);
            const s2 = h01(col * 3 + l, k + 50);
            const life = 0.55 + 0.5 * s2;
            const ph = (time / life + s1) % 1;
            const grow = Math.sin(Math.PI * Math.min(1, ph * 1.15));
            // Backburn cards creep in the spread direction over their life (a readable crawl).
            const x = back ? col + 0.5 + (s2 - 0.5) * 0.6 + dir * (ph - 0.3) * 0.9 : col + 0.5 + (s2 - 0.5) * 0.95 + wind * 0.03 * ph;
            let y = gy;
            let z = 0;
            let w = 1.0;
            let h = 1.7 + 0.9 * s1;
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
              w = 2.6;
              h = 4 + 2.4 * s1;
              y = gy + H * (0.25 + 0.5 * h01(col, k + 90));
              if (k === nCards - 1) {
                // Crown plume rising off the top of the tree.
                w = 3.6;
                h = 1.2 * H * (0.8 + 0.4 * I);
                y = gy + 0.55 * H;
              }
            }
            fl.push(x, y, z, w * (0.75 + 0.35 * grow) * (back ? 1.15 : 1), h * hk * (0.55 + 0.6 * grow) * (0.6 + 0.6 * I), tr, tg, tb, 0.85 * Math.min(1, grow * 1.6), 0, heat, (1 + 0.6 * I) * (back ? 0.85 : 1), s1 * 10);
          }
          // Foreground licks in front of the strip for ground fire.
          if (l === LAYER.GROUND && col % 3 === 0 && fl.count < flameCap) {
            const s1 = h01(col, 777);
            const ph = (time / 0.7 + s1) % 1;
            const grow = Math.sin(Math.PI * ph);
            fl.push(col + 0.5, gy - 0.27, 1.2, 0.9, (1.2 + 0.8 * I) * grow * hk, tr, tg, tb, 0.8, 0, heat * 0.9, 1, s1 * 10);
          }
          // Backburn leading edge: a low creeping glow line + embers crawling downwind.
          if (back && l === LAYER.GROUND && !fire.isBurning(col + dir) && fire.cellState(col + dir, LAYER.GROUND) !== CELL_BURNT) {
            gl.push(col + 0.5 + dir * 0.5, gy + 0.15, 0.4, 1.6, 0.5, 1, 0.62, 0.3, 0.5, 0, 1.4, 0, 0);
            for (let k = 0; k < 3 && sp.count < sparkCap; k++) {
              const u = (time * 0.9 + k / 3) % 1;
              sp.push(col + 0.5 + dir * (0.2 + 1.2 * u), gy + 0.08, 0.9 - k * 0.6, 0.12, 0.12, 1, 0.7, 0.35, 0.9 * (1 - u), 0, 3, 0, 0);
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
            const px = col + 0.5 + (s2 - 0.5) + wind * 0.5 * age + 0.4 * Math.sin(age * 5 + s1 * 9) * rm;
            // Fizzling at a gap: sparks barely lift, grey out and die fast.
            const py = by + rise * age * (1 - 0.7 * fz);
            this.c.copy(C_SPARK0).lerp(C_SPARK1, u).lerp(C_FIZZLE, fz * Math.min(1, u * 2));
            const a = (1 - u) * (u < 0.1 ? u * 10 : 1) * (1 - 0.5 * fz);
            sp.push(px, py, (tree ? treeZ(tree.height) : -0.5) + 0.8, 0.14, 0.14, this.c.r, this.c.g, this.c.b, a, 0, 4, 0, 0);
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
    const t = fr.world.terrain;
    const fl = this.flames;
    const step = fr.caps.wallStep;
    const x0 = Math.max(fr.c0, Math.floor(fr.frontX - 22));
    for (let x = x0; x <= fr.frontX + 1; x += step) {
      if (fl.count >= cap) return;
      const col = Math.floor(x);
      const gs = fire.cellState(col, LAYER.GROUND);
      const cs = fire.cellState(col, LAYER.CANOPY);
      if (gs === 0 && cs === 0) continue;
      if (fire.cellKind(col, LAYER.GROUND) === KIND_BACKBURN) continue;
      let k = 1;
      if (gs === CELL_BURNT && cs !== CELL_BURNING) {
        const bt = fire.burntAt[t.idx(col)] ?? -1;
        const age = bt >= 0 ? fire.time - bt : 0;
        k = Math.max(0, 1 - age / 5);
        if (k <= 0) continue;
      }
      const s1 = h01(col, 900);
      const life = 0.8 + 0.5 * s1;
      const ph = (fr.time / life + s1) % 1;
      const grow = Math.sin(Math.PI * Math.min(1, ph * 1.1));
      const dist = (fr.frontX - x) / 22;
      const h = Math.max(6, (8 + 6 * h01(col, 901)) * (1 - 0.4 * dist)) * k * (0.65 + 0.45 * grow);
      fl.push(x + (s1 - 0.5) * step, t.heightAt(x) - 0.4, -6 - 2 * h01(col, 902), 5, h, 1, 1, 1, 0.8 * k, 0, 0.75, 1.1, s1 * 10);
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
        const cd = tree ? 130 : 55;
        const mean = Math.min(1.6, slot.score / (RENDER3D.LIGHT_BIN_M * 2));
        const target = cd * (0.45 + 0.55 * mean);
        s.i += (target - s.i) * fadeK;
        s.color.copy(back ? C_BACK : tree ? C_CANOPY : C_GROUND);
      } else {
        s.i += (0 - s.i) * fadeK;
        if (s.i < 0.01) s.i = 0;
      }
      const flick = fr.flags.reducedFlash ? 1 : 0.82 + 0.18 * (0.5 + 0.5 * Math.sin(fr.time * 13.7 + i * 2.1) * Math.sin(fr.time * 7.3 + i));
      L.position.set(s.x, s.y, RENDER3D.LIGHT_Z);
      L.intensity = s.i * flick;
      L.color.copy(s.color);
      L.distance = RENDER3D.LIGHT_DISTANCE;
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

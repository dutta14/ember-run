import { Color } from 'three';
import { FIRE_ART, FIRE_FX } from '../../config/look/fire';
import { LAYER } from '../../config/rules/engine';
import { CELL_BURNT } from '../../sim/fire';
import { Batch, createFlameFx } from './batch';
import type { FlameFront } from './flameFront';
import { h01, type Frame } from './frame';
import type { FogUniforms } from './materials';
import { treeZ } from './trees';
import { SMOKE_3D } from '../../config/look/three/fire';
import { PALETTE } from '../../config/look/palette';
import { liveColor } from './liveColor';

const C_DARK = liveColor(() => PALETTE.FIXED.smokeDark);
const C_WARM = liveColor(() => PALETTE.FIXED.smokeWarm);
const C_WISP = liveColor(() => PALETTE.FIXED.smolderSmoke);
/** Grey-violet top of the column. */
export const C_TOP = liveColor(() => SMOKE_3D.C_TOP);

const PL = FIRE_ART.PLUME;

/**
 * Smoke: the towering wind-bent plume over the main fire (lit orange from below), puffs off
 * burning crowns, thin smoulder wisps over fresh ash and far haze sheets near the fire.
 */
export class SmokeView {
  readonly batch: Batch;
  readonly lit = { value: new Color(0xff8a3d) };
  // ── M3.7 B: smoke volumes ──
  readonly sky = { value: new Color(FIRE_ART.SMOKE.top[0]) };
  readonly roll = { value: FIRE_ART.SMOKE2.roll };
  readonly fx = createFlameFx();
  /** Owner item 5: pre-ignition hot spots [x, y, k] from the fire view, and its creeping-front state. */
  preheat: readonly number[] = [];
  front: FlameFront | null = null;
  private cx = 0;
  private strength = 0;
  private readonly c = new Color();
  // ── M4.9 Track P: plume wind history (render-side, low-passed smokeWind; newest at `head`) ──
  private readonly hist = new Float32Array(PL.histN);
  private head = 0;
  private histAcc = 0;
  private windLP = 0;
  private histInit = false;

  constructor(fog: FogUniforms, time: { value: number }) {
    this.batch = new Batch({ cap: 220, facing: 'sph', shape: 'smoke', additive: false, fog, time, lit: this.lit, sky: this.sky, roll: this.roll, fx: this.fx, renderOrder: 10 });
  }

  reset(): void {
    this.strength = 0;
    this.histInit = false;
  }

  /** Feed the low-passed wind into the history ring (fills it on the first frame after a reset). */
  private recordWind(w: number, dt: number): void {
    if (!this.histInit) {
      this.hist.fill(w);
      this.windLP = w;
      this.histAcc = 0;
      this.histInit = true;
      return;
    }
    this.windLP += (w - this.windLP) * (1 - Math.exp(-dt / PL.tau));
    this.histAcc += dt;
    while (this.histAcc >= PL.histStep) {
      this.histAcc -= PL.histStep;
      this.head = (this.head + 1) % PL.histN;
      this.hist[this.head] = this.windLP;
    }
  }

  /** Effective plume drift speed (m/s at the reference height) for the wind `lag` seconds ago: calm drift plus a saturating wind push. */
  private windAgo(lag: number): number {
    const k = Math.min(PL.histN - 2, Math.max(0, lag / PL.histStep));
    const i = Math.floor(k);
    const fr = k - i;
    const a = this.hist[(this.head - i + PL.histN) % PL.histN] ?? 0;
    const b = this.hist[(this.head - i - 1 + PL.histN) % PL.histN] ?? 0;
    const w = a + (b - a) * fr;
    return PL.calm + PL.k * PL.wMax * Math.tanh(w / PL.wMax);
  }

  /**
   * Audit §7: lateral drift of a parcel of age `age` s that rises to `rise(τ)` — a decelerating exponential of
   * rate `riseK` over life `L` to height `H`. Integrates the height-sheared wind it met on the
   * way, so the column stands near the source, bends with height, and a gust bends it from the bottom up.
   */
  private drift(age: number, L: number, H: number, riseK: number): number {
    const n = PL.steps;
    const dtau = age / n;
    const norm = 1 - Math.exp(-riseK);
    let x = 0;
    for (let j = 0; j < n; j++) {
      const tau = (j + 0.5) * dtau;
      const q = tau / L;
      const h = (H * (1 - Math.exp(-riseK * q))) / norm;
      const u = Math.max(PL.floor, Math.pow(Math.max(0, h) / PL.hRef, PL.shearExp));
      x += u * this.windAgo(age - tau) * dtau;
    }
    return x;
  }

  update(f: Frame): void {
    const b = this.batch;
    b.begin();
    const fire = f.title ? null : f.world.fire;
    const cap = Math.min(b.cap, Math.floor(f.caps.smoke * (f.flags.reducedMotion ? 0.5 : 1)));
    const t = f.world.terrain;
    const time = f.time;
    // M3.7 B: two-tone volumes. Sky-lit tops follow the mood; reduced motion freezes the roll.
    this.fx.uFrozen.value = f.flags.reducedMotion ? 1 : 0;
    this.sky.value.setHex(FIRE_ART.SMOKE.top[0]).lerp(this.c.setHex(FIRE_ART.SMOKE.top[1]), f.n);
    this.lit.value.setHex(FIRE_ART.SMOKE2.fire[0]).lerp(this.c.setHex(FIRE_ART.SMOKE2.fire[1]), f.n);
    // Haze sheets far behind, thickening near the fire.
    if (f.n > 0.15) {
      for (let i = 0; i < 3; i++) {
        const x = f.camX - 60 + i * 60 + Math.sin(time * 0.05 + i) * 10;
        this.c.copy(f.colors.haze);
        b.pushC(x, f.camY + 12 + i * 4, -45 - i * 8, 130, 34, this.c, 0.07 * f.n, 0, 0, 0, i * 0.3);
      }
    }
    if (fire && fire.burningCount > 0 && f.frontX !== null) {
      // The column stands over the head of the main front (not the centroid of everything
      // burning, which trails far off screen), so it towers over the chase.
      let sum = 0;
      let wx = 0;
      const lo = Math.max(fire.activeMin, Math.floor(f.frontX - 30));
      for (let c = lo; c <= fire.activeMax; c++) {
        const I = fire.colIntensity[c - fire.minCol] ?? 0;
        if (I <= 0) continue;
        sum += I;
        wx += I * (c + 0.5);
      }
      if (sum > 0) {
        const cx = Math.min(wx / sum, f.frontX - 4);
        const k = 1 - Math.exp(-f.dt / 1.2);
        if (this.strength <= 0.01) this.cx = cx;
        this.cx += (cx - this.cx) * k;
        this.strength += (Math.min(1, sum / 8) - this.strength) * k;
      }
    } else {
      this.strength *= Math.exp(-f.dt / 2);
    }
    this.recordWind(f.weather.smokeWind, f.dt);
    const S = this.strength;
    if (S > 0.02) {
      const baseY = t.heightAt(this.cx);
      const rmK = f.flags.reducedMotion ? 0.3 : 1;
      // Towering column, set back in depth so it stays in frame (and reads from far away):
      // stacked soft puffs rising 60+ m, curling and leaning downwind, lit from below.
      const NC = Math.min(SMOKE_3D.COLUMN_PUFFS, Math.floor(cap * 0.45));
      const H = FIRE_FX.PLUME_HEIGHT * (0.6 + 0.4 * S);
      // Column rise curve: decelerating exponential (normaliser for FIRE_ART.PLUME.riseK).
      const riseN = 1 - Math.exp(-PL.riseK);
      for (let i = 0; i < NC; i++) {
        const hs = h01(i, 5100);
        const L = PL.life + PL.lifeVar * hs;
        const ph = (time / L + i / NC) % 1;
        // §D.4: buoyant rise that decelerates aloft, puffs growing (1 + 2.2·age^0.6) and shearing downwind.
        const rise = (H * (1 - Math.exp(-PL.riseK * ph))) / riseN;
        const curl = Math.sin(ph * 7 + i * 1.7 + time * 0.25 * rmK) * (3 + 8 * ph);
        const x = this.cx + this.drift(ph * L, L, H, PL.riseK) + curl;
        const z = SMOKE_3D.COLUMN_Z - 8 * h01(i, 5101);
        const size = 14 * (1 + FIRE_ART.SMOKE2.growth * Math.pow(ph, 0.6)) * (0.75 + 0.25 * S) * (0.85 + 0.3 * h01(i, 5102));
        const a = 0.95 * (0.6 + 0.4 * S) * Math.min(1, ph * 10) * (1 - Math.pow(ph, 4));
        const low = Math.max(0, 1 - rise / 28);
        this.c.copy(C_TOP()).lerp(C_DARK(), 0.4 * h01(i, 5103)).lerp(C_WARM(), low * 0.6);
        b.pushC(x, baseY + 4 + rise, z, size, size, this.c, a, (hs - 0.5) * 2, low * 0.9 * S, 1, hs * 49);
      }
      // Dense dark trunk right over the flames (in front of the column, low).
      const NT = Math.min(FIRE_FX.PLUME_PUFFS, Math.floor(cap * 0.2));
      for (let i = 0; i < NT; i++) {
        const hs = h01(i, 5000);
        const Lt = 8 + 3 * hs;
        const ph = (time / Lt + i / NT) % 1;
        const rise = ph * PL.trunkRise;
        // The trunk is the column's foot: it sits on the column's centreline at the same height.
        const Lc = PL.life + PL.lifeVar / 2;
        const q = -Math.log(1 - Math.min(0.99, (rise / H) * riseN)) / PL.riseK;
        const x = this.cx + this.drift(q * Lc, Lc, H, PL.riseK) + Math.sin(i * 2.3 + time * 0.2 * rmK) * (1.5 + 3 * ph);
        const z = -6 - 6 * h01(i, 5001);
        const size = 6 * (1 + FIRE_ART.SMOKE2.growth * Math.pow(ph, 0.6)) * (0.7 + 0.3 * S);
        const a = 0.85 * (0.5 + 0.5 * S) * Math.min(1, ph * 8) * (1 - ph * ph);
        this.c.copy(C_WARM()).lerp(C_DARK(), Math.min(1, 0.3 + ph * 1.2));
        b.pushC(x, baseY + 2 + rise, z, size, size, this.c, a, 0, Math.max(0, 1 - ph * 2.5) * 0.8 * S, 1, hs * 49);
      }
    }
    if (fire && fire.burningCount > 0) {
      const lo = Math.max(f.c0, fire.activeMin);
      const hi = Math.min(f.c1, fire.activeMax);
      for (let col = lo; col <= hi && b.count < cap; col++) {
        const I = fire.layerIntensity(col, LAYER.CANOPY);
        if (I <= 0) continue;
        const fv = this.front ? this.front.growth(this.front.idx(fire, col, LAYER.CANOPY)) : 1;
        const tree = t.treeAtCol(col);
        const Ht = tree ? tree.height : 8;
        const gy = t.heightAt(col + 0.5);
        for (let k = 0; k < 2; k++) {
          const hs = h01(col, 6000 + k);
          const ph = (time / 3 + hs) % 1;
          const y = gy + Ht * 0.9 + ph * 14;
          const x = col + 0.5 + f.weather.smokeWind * PL.wispLean * Math.pow(ph, PL.bendExp);
          const s = 2 * (1 + FIRE_ART.SMOKE2.growth * Math.pow(ph, 0.6));
          this.c.copy(C_DARK()).lerp(C_WARM(), 0.5);
          b.pushC(x, y, treeZ(Ht) - 0.5, s, s, this.c, 0.55 * fv * Math.min(1, ph * 5) * (1 - ph), 0, 0.8 * (1 - ph), 0.8, hs * 49);
        }
      }
    }
    // Pre-ignition wisps: thin smoke curling off ground that is about to catch.
    for (let i = 0; i + 2 < this.preheat.length && b.count < cap; i += 3) {
      const x0 = this.preheat[i] ?? 0;
      const y0 = this.preheat[i + 1] ?? 0;
      const pk = this.preheat[i + 2] ?? 0;
      const hs = h01(Math.floor(x0), 6100);
      const ph = (time / 2.2 + hs) % 1;
      const s = 0.8 + 1.6 * ph;
      this.c.copy(C_TOP()).lerp(C_WARM(), 0.3);
      b.pushC(x0 + f.weather.smokeWind * 0.5 * Math.pow(ph, PL.bendExp), y0 + 0.3 + ph * 2.5, 0.2, s, s, this.c, 0.3 * pk * Math.min(1, ph * 6) * (1 - ph), 0, 0.4 * (1 - ph), 0, hs);
    }
    // Smoulder wisps over fresh ash (every 2nd column).
    if (fire) {
      const lo = Math.max(f.c0, Math.floor(f.viewL));
      const hi = Math.min(f.c1, Math.ceil(f.viewR));
      for (let col = lo - (lo & 1); col <= hi && b.count < cap; col += 2) {
        if (fire.cellState(col, LAYER.GROUND) !== CELL_BURNT) continue;
        const bt = fire.burntAt[t.idx(col)] ?? -1;
        if (bt < 0) continue;
        const age = fire.time - bt;
        if (age > 20) continue;
        const hs = h01(col, 7000);
        const ph = (time / 2.6 + hs) % 1;
        const y = t.heightAt(col) + 0.2 + ph * 5;
        const s = 0.6 + 1.6 * ph;
        b.pushC(col + 0.5 + Math.sin(ph * 4 + hs * 6) * 0.4 + f.weather.smokeWind * 0.3 * Math.pow(ph, PL.bendExp), y, -0.8 + hs, s, s * 1.4, C_WISP(), 0.28 * (1 - age / 20) * Math.min(1, ph * 4) * (1 - ph), 0, 0, 0, hs);
      }
    }
    b.end();
  }

  dispose(): void {
    this.batch.dispose();
  }
}

import { Color } from 'three';
import { ART, FIRE_FX, LAYER } from '../../config';
import { CELL_BURNT } from '../../sim/fire';
import { FIXED } from '../shared/palette';
import { Batch, createFlameFx } from './batch';
import type { FlameFront } from './flameFront';
import { h01, type Frame } from './frame';
import type { FogUniforms } from './materials';
import { treeZ } from './trees';

const C_DARK = new Color(FIXED.smokeDark);
const C_WARM = new Color(FIXED.smokeWarm);
const C_WISP = new Color(FIXED.smolderSmoke);
/** Grey-violet top of the column. */
const C_TOP = new Color(0x4a4252);
const COLUMN_PUFFS = 46;
const COLUMN_Z = -66;

/**
 * Smoke: the towering wind-bent plume over the main fire (lit orange from below), puffs off
 * burning crowns, thin smoulder wisps over fresh ash and far haze sheets near the fire.
 */
export class SmokeView {
  readonly batch: Batch;
  readonly lit = { value: new Color(0xff8a3d) };
  // ── M3.7 B: smoke volumes ──
  readonly sky = { value: new Color(ART.SMOKE.top[0]) };
  readonly roll = { value: ART.SMOKE2.roll };
  private readonly fx = createFlameFx();
  /** Owner item 5: pre-ignition hot spots [x, y, k] from the fire view, and its creeping-front state. */
  preheat: readonly number[] = [];
  front: FlameFront | null = null;
  private cx = 0;
  private strength = 0;
  private readonly c = new Color();

  constructor(fog: FogUniforms, time: { value: number }) {
    this.batch = new Batch({ cap: 220, facing: 'sph', shape: 'smoke', additive: false, fog, time, lit: this.lit, sky: this.sky, roll: this.roll, fx: this.fx, renderOrder: 10 });
  }

  reset(): void {
    this.strength = 0;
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
    this.sky.value.setHex(ART.SMOKE.top[0]).lerp(this.c.setHex(ART.SMOKE.top[1]), f.n);
    this.lit.value.setHex(ART.SMOKE2.fire[0]).lerp(this.c.setHex(ART.SMOKE2.fire[1]), f.n);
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
    const S = this.strength;
    if (S > 0.02) {
      const baseY = t.heightAt(this.cx);
      const lean = 0.5 + 0.12 * Math.max(0, f.weather.smokeWind);
      const rmK = f.flags.reducedMotion ? 0.3 : 1;
      // Towering column, set back in depth so it stays in frame (and reads from far away):
      // stacked soft puffs rising 60+ m, curling and leaning downwind, lit from below.
      const NC = Math.min(COLUMN_PUFFS, Math.floor(cap * 0.45));
      const H = FIRE_FX.PLUME_HEIGHT * (0.6 + 0.4 * S);
      for (let i = 0; i < NC; i++) {
        const hs = h01(i, 5100);
        const L = 16 + 6 * hs;
        const ph = (time / L + i / NC) % 1;
        // §D.4: buoyant rise that decelerates aloft, puffs growing (1 + 2.2·age^0.6) and shearing downwind.
        const rise = (H * (1 - Math.exp(-2.4 * ph))) / (1 - Math.exp(-2.4));
        const curl = Math.sin(ph * 7 + i * 1.7 + time * 0.25 * rmK) * (3 + 8 * ph);
        const x = this.cx + (lean + 0.35) * rise * (0.3 + 0.9 * ph) + Math.max(0, f.weather.smokeWind) * (0.4 + rise / ART.SMOKE2.shear) * 3 + curl;
        const z = COLUMN_Z - 8 * h01(i, 5101);
        const size = 14 * (1 + ART.SMOKE2.growth * Math.pow(ph, 0.6)) * (0.75 + 0.25 * S) * (0.85 + 0.3 * h01(i, 5102));
        const a = 0.95 * (0.6 + 0.4 * S) * Math.min(1, ph * 10) * (1 - Math.pow(ph, 4));
        const low = Math.max(0, 1 - rise / 28);
        this.c.copy(C_TOP).lerp(C_DARK, 0.4 * h01(i, 5103)).lerp(C_WARM, low * 0.6);
        b.pushC(x, baseY + 4 + rise, z, size, size, this.c, a, (hs - 0.5) * 2, low * 0.9 * S, 1, hs * 49);
      }
      // Dense dark trunk right over the flames (in front of the column, low).
      const NT = Math.min(FIRE_FX.PLUME_PUFFS, Math.floor(cap * 0.2));
      for (let i = 0; i < NT; i++) {
        const hs = h01(i, 5000);
        const ph = (time / (8 + 3 * hs) + i / NT) % 1;
        const rise = ph * 20;
        const x = this.cx + lean * rise * 0.5 + Math.sin(i * 2.3 + time * 0.2 * rmK) * (1.5 + 3 * ph);
        const z = -6 - 6 * h01(i, 5001);
        const size = 6 * (1 + ART.SMOKE2.growth * Math.pow(ph, 0.6)) * (0.7 + 0.3 * S);
        const a = 0.85 * (0.5 + 0.5 * S) * Math.min(1, ph * 8) * (1 - ph * ph);
        this.c.copy(C_WARM).lerp(C_DARK, Math.min(1, 0.3 + ph * 1.2));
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
          const x = col + 0.5 + f.weather.smokeWind * 0.8 * ph * 3;
          const s = 2 * (1 + ART.SMOKE2.growth * Math.pow(ph, 0.6));
          this.c.copy(C_DARK).lerp(C_WARM, 0.5);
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
      this.c.copy(C_TOP).lerp(C_WARM, 0.3);
      b.pushC(x0 + f.weather.smokeWind * 0.5 * ph, y0 + 0.3 + ph * 2.5, 0.2, s, s, this.c, 0.3 * pk * Math.min(1, ph * 6) * (1 - ph), 0, 0.4 * (1 - ph), 0, hs);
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
        b.pushC(col + 0.5 + Math.sin(ph * 4 + hs * 6) * 0.4 + f.weather.smokeWind * 0.3 * ph, y, -0.8 + hs, s, s * 1.4, C_WISP, 0.28 * (1 - age / 20) * Math.min(1, ph * 4) * (1 - ph), 0, 0, 0, hs);
      }
    }
    b.end();
  }

  dispose(): void {
    this.batch.dispose();
  }
}

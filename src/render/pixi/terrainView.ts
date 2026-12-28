import { Container, Graphics } from 'pixi.js';
import { LAYER } from '../../config/rules/engine';
import { FIRE_FX } from '../../config/look/fire';
import { CELL_BURNING, CELL_BURNT, type FireGrid } from '../../sim/fire';
import { hash01 } from '../../kernel/rng';
import type { RefugeDef, Terrain } from '../../sim/terrain';
import type { Camera } from './camera';
import { drawOf, ROCK_TOP, type RefugeDrawCtx } from './refugeKinds';
import { mix, type Atmosphere } from '../shared/palette';
import { PALETTE } from '../../config/look/palette';

export const TRAMPLE_FLAT = 0.35;
export const TRAMPLE_TINT = 0.35;
export const TUFT_LEANS = [-0.27, 0, 0.21] as const;
/** Trampled tufts lie over ~55° toward +x (design spec §1). */
export const TRAMPLE_LEANS = [0.85, 0.96, 1.05] as const;

export interface ViewFlags {
  reducedMotion: boolean;
  reducedFlash: boolean;
}

const enum Ground {
  Fuel = 0,
  Ash = 1,
  Bed = 2,
  Rock = 3,
}

/**
 * Ground, water, shrubs and pines. Rebuilt every frame for visible columns only
 * (about 60–120 columns), which keeps burn/ash transitions exact.
 */
export class TerrainView {
  readonly view = new Container();
  private readonly water = new Graphics();
  private readonly trees = new Graphics();
  /** Additive: burning crowns' glowing edges and burnt trunks' cooling cracks. */
  private readonly treeGlow = new Graphics();
  private readonly ground = new Graphics();
  private readonly detail = new Graphics();

  constructor() {
    this.treeGlow.blendMode = 'add';
    this.view.addChild(this.water, this.trees, this.treeGlow, this.ground, this.detail);
  }

  private groundKind(terrain: Terrain, fire: FireGrid | null, c: number): Ground {
    if (terrain.isWater(c)) return Ground.Bed;
    if (terrain.refugeSurface(c) === 'slab') return Ground.Rock;
    if (fire && fire.cellState(c, LAYER.GROUND) === CELL_BURNT) return Ground.Ash;
    return Ground.Fuel;
  }

  /** `litter` is the biome's calm ground litter (trampled brush and the trample path tint toward it). */
  draw(cam: Camera, terrain: Terrain, refuges: Iterable<{ readonly def: RefugeDef }>, fire: FireGrid | null, atm: Atmosphere, litter: number, time: number, wind: number, flags: ViewFlags): void {
    const c0 = Math.floor(cam.left) - 2;
    const c1 = Math.min(Math.ceil(cam.right) + 2, terrain.generatedTo - 1);
    const bottom = cam.h + 40;
    const sway = flags.reducedMotion ? 0 : 1;
    this.water.clear();
    this.drawRefuges(this.water, 'under', cam, refuges, atm, time, flags, c0, c1);
    this.drawTrees(cam, terrain, fire, atm, time, wind * sway, c0, c1);

    // Ground body: one continuous polygon with darker strata below, so state changes
    // never cut vertical seams through the whole screen.
    const g = this.ground;
    g.clear();
    const edge = (depth: number): number[] => {
      const pts: number[] = [];
      for (let c = c0; c <= c1 + 1; c++) pts.push(cam.sx(c), cam.sy(terrain.heightAt(c) - depth));
      pts.push(cam.sx(c1 + 1), bottom, cam.sx(c0), bottom);
      return pts;
    };
    g.poly(edge(0)).fill(atm.groundBody);
    g.poly(edge(1.6)).fill(mix(atm.groundBody, 0x0b1014, 0.16));
    g.poly(edge(4.5)).fill(mix(atm.groundBody, 0x0b1014, 0.32));

    // Surface runs: char soaks ~1.4 m into the soil with a soft lower edge; top band on every run.
    let runStart = c0;
    let runKind = this.groundKind(terrain, fire, c0);
    const flush = (a: number, b: number, kind: Ground): void => {
      if (kind === Ground.Ash) {
        for (const [d0, d1, alpha] of [
          [0, 0.9, 1],
          [0.9, 1.6, 0.55],
          [1.6, 2.4, 0.25],
        ] as const) {
          // Depth tapers over ~2.5 m at each run end so the char fades out instead of cutting a vertical edge.
          const taper = (c: number): number => Math.max(0.12, Math.min(1, (c - a) / 2.5, (b + 1 - c) / 2.5));
          const char: number[] = [];
          for (let c = a; c <= b + 1; c++) char.push(cam.sx(c), cam.sy(terrain.heightAt(c) - d0 * taper(c)));
          for (let c = b + 1; c >= a; c--) char.push(cam.sx(c), cam.sy(terrain.heightAt(c) - d1 * taper(c)));
          g.poly(char).fill({ color: PALETTE.FIXED.ashBody, alpha });
        }
      }
      const band: number[] = [];
      for (let c = a; c <= b + 1; c++) band.push(cam.sx(c), cam.sy(terrain.heightAt(c)));
      for (let c = b + 1; c >= a; c--) band.push(cam.sx(c), cam.sy(terrain.heightAt(c) - 0.3));
      const top =
        kind === Ground.Ash ? PALETTE.FIXED.ashTop : kind === Ground.Bed ? mix(atm.groundBody, 0x000000, 0.25) : kind === Ground.Rock ? ROCK_TOP : atm.groundTop;
      g.poly(band).fill(top);
    };
    for (let c = c0 + 1; c <= c1; c++) {
      const k = this.groundKind(terrain, fire, c);
      if (k !== runKind) {
        flush(runStart, c - 1, runKind);
        runStart = c;
        runKind = k;
      }
    }
    flush(runStart, c1, runKind);

    this.drawDetail(cam, terrain, fire, atm, litter, time, flags, c0, c1);
    this.drawRefuges(this.detail, 'over', cam, refuges, atm, time, flags, c0, c1);
  }

  /** Each refuge's kind-specific ground via `REFUGE_DRAW` (streams under the body; the rock outcrop and meadow dashes over it). */
  private drawRefuges(g: Graphics, layer: 'under' | 'over', cam: Camera, refuges: Iterable<{ readonly def: RefugeDef }>, atm: Atmosphere, time: number, flags: ViewFlags, c0: number, c1: number): void {
    const ctx: RefugeDrawCtx = { g, cam, atm, time, reducedMotion: flags.reducedMotion };
    for (const { def } of refuges) {
      if (def.x1 < c0 || def.x0 > c1) continue;
      drawOf(def)[layer]?.(ctx, def);
    }
  }

  private drawTrees(cam: Camera, terrain: Terrain, fire: FireGrid | null, atm: Atmosphere, time: number, wind: number, c0: number, c1: number): void {
    const g = this.trees;
    g.clear();
    const glow = this.treeGlow;
    glow.clear();
    const ppm = cam.ppm;
    for (const tree of terrain.trees) {
      if (tree.x < c0 - 4 || tree.x > c1 + 4) continue;
      const H = tree.height;
      const baseY = terrain.heightAt(tree.x);
      const state = fire ? fire.cellState(tree.col, LAYER.CANOPY) : 0;
      const x = cam.sx(tree.x);
      if (state === CELL_BURNT) {
        const ft = fire ? fire.burntAt[fire.terrain.idx(tree.col)] ?? -1 : -1;
        const age = ft >= 0 && fire ? fire.time - ft : 99;
        const fade = Math.min(1, age / 0.6);
        // Charcoal skeleton: narrowed trunk + three pairs of bare branches.
        const tw = tree.trunkW * 0.8 * ppm;
        g.rect(x - tw / 2, cam.sy(baseY + 0.92 * H), tw, 0.92 * H * ppm).fill(PALETTE.FIXED.charcoal);
        for (const f of [0.45, 0.62, 0.78]) {
          const y = cam.sy(baseY + f * H);
          const len = 0.18 * H * ppm;
          const dx = Math.cos((35 * Math.PI) / 180) * len;
          const dy = Math.sin((35 * Math.PI) / 180) * len;
          g.moveTo(x, y).lineTo(x - dx, y - dy).moveTo(x, y).lineTo(x + dx, y - dy);
        }
        g.stroke({ width: Math.max(2, 0.12 * ppm), color: PALETTE.FIXED.charcoal, alpha: 0.4 + 0.6 * fade, cap: 'round' });
        if (fade < 1) this.foliage(g, cam, tree.x, baseY, H, 0, PALETTE.FIXED.charcoal, 1 - fade);
        const cool = 1 - age / FIRE_FX.CRACK_COOL_S;
        if (cool > 0) this.cracks(glow, cam, tree.x, tree.col, baseY, H, cool, time);
        continue;
      }
      const tw = tree.trunkW * ppm;
      g.rect(x - tw / 2, cam.sy(baseY + 0.3 * H), tw, 0.3 * H * ppm + 2).fill(atm.trunk);
      let color = atm.foliage;
      const swayX = wind === 0 ? 0 : 0.04 * Math.sin(time * 1.3 + tree.x * 0.7) * (0.5 + wind / 6);
      if (state === CELL_BURNING && fire) {
        const f0 = fire.cellFuel0(tree.col, LAYER.CANOPY) || 1;
        const burnFrac = 1 - fire.cellFuel(tree.col, LAYER.CANOPY) / f0;
        // Scorching: the crown darkens towards charcoal while its edges glow.
        color = mix(mix(color, PALETTE.FIXED.burnTint, 0.3), PALETTE.FIXED.charcoal, 0.2 + 0.6 * burnFrac);
        this.foliage(g, cam, tree.x, baseY, H, swayX, color, 1);
        const flick = 0.75 + 0.25 * Math.sin(time * 11 + tree.x * 3.1);
        this.foliage(glow, cam, tree.x, baseY, H, swayX, PALETTE.FIXED.burnTint, 0.22 * flick);
        this.foliageEdge(glow, cam, tree.x, baseY, H, swayX, 0.5 * flick);
        glow.rect(x - tw * 0.15, cam.sy(baseY + 0.3 * H), tw * 0.3, 0.3 * H * ppm).fill({ color: PALETTE.FIXED.smolder, alpha: 0.6 * flick });
        continue;
      }
      this.foliage(g, cam, tree.x, baseY, H, swayX, color, 1);
    }
  }

  /** Glowing outline of a burning crown. */
  private foliageEdge(g: Graphics, cam: Camera, tx: number, baseY: number, H: number, sway: number, alpha: number): void {
    const tiers = H >= 8 ? 4 : 3;
    const step = (0.78 * H) / (tiers + 0.6);
    for (let k = 0; k < tiers; k++) {
      const by = 0.22 * H + k * step;
      const ay = Math.min(H, by + 1.6 * step);
      const half = 0.2 * H * (1 - 0.22 * k);
      g.moveTo(cam.sx(tx - half), cam.sy(baseY + by))
        .lineTo(cam.sx(tx + sway * (1 + 0.3 * k)), cam.sy(baseY + ay))
        .lineTo(cam.sx(tx + half), cam.sy(baseY + by));
    }
    g.stroke({ width: Math.max(1.5, 0.08 * cam.ppm), color: PALETTE.FIXED.smolder, alpha, join: 'round' });
  }

  /** Cooling cracks along a burnt trunk and its branches: bright at first, fading over CRACK_COOL_S. */
  private cracks(g: Graphics, cam: Camera, tx: number, col: number, baseY: number, H: number, cool: number, time: number): void {
    const a = cool * cool * (0.75 + 0.25 * Math.sin(time * 3 + col));
    const color = mix(PALETTE.FIXED.emberFade, PALETTE.FIXED.spark0, cool * 0.7);
    let y = baseY + 0.05 * H;
    let x = tx;
    g.moveTo(cam.sx(x), cam.sy(y));
    for (let k = 0; k < 6; k++) {
      y += 0.13 * H;
      x = tx + (hash01(col, 40 + k) - 0.5) * 0.12;
      g.lineTo(cam.sx(x), cam.sy(y));
    }
    for (const f of [0.45, 0.62]) {
      const by = cam.sy(baseY + f * H);
      const len = 0.12 * H * cam.ppm;
      const side = hash01(col, f * 100) > 0.5 ? 1 : -1;
      g.moveTo(cam.sx(tx), by).lineTo(cam.sx(tx) + side * len * 0.82, by - len * 0.57);
    }
    g.stroke({ width: Math.max(1.5, 0.07 * cam.ppm), color, alpha: a, cap: 'round' });
    // Glowing coals at the base.
    g.circle(cam.sx(tx), cam.sy(baseY + 0.1), Math.max(2, 0.35 * cam.ppm)).fill({ color: PALETTE.FIXED.smolder, alpha: 0.5 * a });
  }

  private foliage(g: Graphics, cam: Camera, tx: number, baseY: number, H: number, sway: number, color: number, alpha: number): void {
    const tiers = H >= 8 ? 4 : 3;
    const S = 0.78 * H;
    const step = S / (tiers + 0.6);
    for (let k = 0; k < tiers; k++) {
      const by = 0.22 * H + k * step;
      const ay = Math.min(H, by + 1.6 * step);
      const half = 0.2 * H * (1 - 0.22 * k);
      const apexSway = sway * (1 + 0.3 * k);
      g.poly([
        cam.sx(tx - half),
        cam.sy(baseY + by),
        cam.sx(tx + half),
        cam.sy(baseY + by),
        cam.sx(tx + apexSway),
        cam.sy(baseY + ay),
      ]);
    }
    g.fill({ color, alpha });
  }

  private drawDetail(cam: Camera, terrain: Terrain, fire: FireGrid | null, atm: Atmosphere, litter: number, time: number, flags: ViewFlags, c0: number, c1: number): void {
    const g = this.detail;
    g.clear();
    const swayAmt = flags.reducedMotion ? 0 : 0.02;
    // Grass tufts on unburned fuel ground: spiky edge = "this can burn".
    let any = false;
    for (let c = c0; c <= c1; c++) {
      if (terrain.isWater(c)) continue;
      const gs = fire ? fire.cellState(c, LAYER.GROUND) : 0;
      if (gs !== 0) continue;
      const fuel = terrain.groundFuel[terrain.idx(c)] ?? 0;
      if (fuel <= 0) continue;
      const trampled = fire?.isTrampled(c) === true;
      const h = (0.18 + 0.17 * fuel) * (trampled ? TRAMPLE_FLAT : 1);
      for (let k = 0; k < 2; k++) {
        const x = c + 0.25 + k * 0.5 + (hash01(c, k + 3) - 0.5) * 0.24;
        const gy = terrain.heightAt(x) - 0.04;
        const tip = swayAmt * Math.sin(time * 2 + x);
        for (const lean of trampled ? TRAMPLE_LEANS : TUFT_LEANS) {
          const bx = cam.sx(x);
          const by = cam.sy(gy);
          const tx = cam.sx(x + Math.sin(lean) * h + tip);
          const ty = cam.sy(gy + Math.cos(lean) * h);
          const half = 0.02 * cam.ppm + 0.4;
          g.moveTo(bx - half, by).lineTo(tx, ty).lineTo(bx + half, by).closePath();
          any = true;
        }
      }
    }
    if (any) g.fill(atm.grass);

    // Shrubs: domes when alive / burning, stubs when burnt.
    for (let c = c0; c <= c1; c++) {
      const sf = fire ? fire.cellFuel0(c, LAYER.SHRUB) : terrain.shrubFuel[terrain.idx(c)] ?? 0;
      if (sf <= 0) continue;
      const st = fire ? fire.cellState(c, LAYER.SHRUB) : 0;
      const x = c + 0.5;
      const gy = terrain.heightAt(x);
      if (st === CELL_BURNT) {
        const n = 2 + (hash01(c, 71) > 0.5 ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const sx = x + (i - (n - 1) / 2) * 0.22;
          const sh = 0.15 + 0.15 * hash01(c, 80 + i);
          g.rect(cam.sx(sx) - 0.75, cam.sy(gy + sh), 1.5, sh * cam.ppm);
        }
        g.fill(PALETTE.FIXED.charcoal);
        continue;
      }
      const r = 0.35 + 0.35 * sf;
      let color = atm.shrub;
      if (st === CELL_BURNING && fire) {
        const burnFrac = 1 - fire.cellFuel(c, LAYER.SHRUB) / sf;
        color = mix(color, PALETTE.FIXED.burnTint, 0.25 + 0.35 * burnFrac);
      }
      // M4 A1: deer-trampled brush lies flat (design spec §1: ×0.35 height, tinted toward litter brown).
      const flat = fire?.isTrampled(c) ? TRAMPLE_FLAT : 1;
      if (flat < 1) color = mix(color, litter, TRAMPLE_TINT);
      const ky = flat * cam.ppm;
      g.ellipse(cam.sx(x - 0.6 * r), cam.sy(gy + 0.55 * r * flat), r * 0.8 * cam.ppm, r * 0.8 * ky)
        .ellipse(cam.sx(x), cam.sy(gy + 0.8 * r * flat), r * cam.ppm, r * ky)
        .ellipse(cam.sx(x + 0.6 * r), cam.sy(gy + 0.5 * r * flat), r * 0.78 * cam.ppm, r * 0.78 * ky)
        .fill(color);
    }

    if (!fire) return;
    // M4 A1: the trampled path, a darker flattened-brown band along the ground surface (never ash-light).
    let path = false;
    for (let c = c0; c <= c1; c++) {
      if (!fire.isTrampled(c) || fire.cellState(c, LAYER.GROUND) === CELL_BURNT || terrain.isWater(c)) continue;
      g.moveTo(cam.sx(c), cam.sy(terrain.heightAt(c) - 0.1)).lineTo(cam.sx(c + 1), cam.sy(terrain.heightAt(c + 1) - 0.1));
      path = true;
    }
    if (path) g.stroke({ width: Math.max(3, 0.2 * cam.ppm), color: mix(atm.grass, litter, 0.75), alpha: 0.9 });
    // Ash speckles (flat + speckled = "already burnt, safe") and fresh smoulder dots.
    let specks = false;
    for (let c = c0; c <= c1; c++) {
      if (fire.cellState(c, LAYER.GROUND) !== CELL_BURNT || terrain.isWater(c)) continue;
      for (let k = 0; k < 2; k++) {
        if (k === 1 && hash01(c, 5) < 0.4) continue;
        const x = c + 0.2 + k * 0.6 + (hash01(c, k + 9) - 0.5) * 0.2;
        const y = terrain.heightAt(x) - 0.08 - hash01(c, k + 17) * 0.15;
        const s = Math.max(1.2, 0.05 * cam.ppm);
        g.rect(cam.sx(x), cam.sy(y), s, s);
        specks = true;
      }
    }
    if (specks) g.fill({ color: PALETTE.FIXED.ashSpeck, alpha: 0.5 });
    // §4.1b: black stubble where the grass was, standing on the pale ash.
    let stub = false;
    for (let c = c0; c <= c1; c++) {
      if (fire.cellState(c, LAYER.GROUND) !== CELL_BURNT || terrain.isWater(c)) continue;
      for (let k = 0; k < 3; k++) {
        if (hash01(c, k + 140) < 0.35) continue;
        const x = c + 0.15 + k * 0.33;
        const h = 0.12 + 0.12 * hash01(c, k + 150);
        g.rect(cam.sx(x), cam.sy(terrain.heightAt(x) + h), Math.max(1, 0.04 * cam.ppm), h * cam.ppm);
        stub = true;
      }
    }
    if (stub) g.fill(PALETTE.FIXED.stubble);
    for (let c = c0; c <= c1; c++) {
      const bt = fire.burntAt[fire.terrain.idx(c)] ?? -1;
      if (bt < 0) continue;
      const age = fire.time - bt;
      if (age < 0 || age > 6) continue;
      const a = 0.7 * (1 - age / 6);
      const x = c + 0.3 + hash01(c, 23) * 0.4;
      const y = terrain.heightAt(x) - 0.05;
      g.circle(cam.sx(x), cam.sy(y), Math.max(1.2, 0.06 * cam.ppm)).fill({ color: PALETTE.FIXED.smolder, alpha: a });
    }
  }
}

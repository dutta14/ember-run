import { Color, type WebGLRenderer } from 'three';
import { SKY_ART } from '../../config/look/sky';
import { LAYER } from '../../config/rules/engine';
import { FIRE_FX } from '../../config/look/fire';
import { CELL_BURNT } from '../../sim/fire';
import { lerp3 } from '../shared/palette';
import type { Display } from './display';
import type { Frame } from './frame';
import { gradeBlend, vignetteAlpha } from './grade';
import type { Post } from './post';
import type { CameraRig } from './rig';
import type { SunShadow, TreeBlobs } from './shadows';
import type { SkyQuads } from './sky';
import type { SmokeView } from './smoke';
import { floorY } from './terrain';
import { treeZ } from './trees';

interface LightParts {
  post: Post;
  rig: CameraRig;
  sky: SkyQuads;
  smoke: SmokeView;
  sunShadow: SunShadow;
  treeBlobs: TreeBlobs;
}

/**
 * M3.7 A light and grade, per frame: shadow-map fit (High) or Medium tree blobs, the LUT blend and vignette
 * (§E.3–E.4), god rays (§D.7, High), the screen-space overlay (vignette, haze, off-screen front glow) and the
 * heat shimmer band.
 */
export class LightPass {
  private gradeG = 0;
  private raySmoke = 0;
  private readonly rayCol = new Color();

  constructor(
    private readonly gl: WebGLRenderer,
    private readonly display: Display,
    private readonly p: LightParts,
  ) {}

  /** `near` is the near-miss vignette α (Reactions). */
  run(f: Frame, near: number): void {
    const { rig, sky, post } = this.p;
    const d = this.display;
    const n = f.n;
    const frontX = f.frontX;
    const clock = f.time;
    const rm = f.flags.reducedMotion;
    let edge = 0;
    if (frontX !== null && frontX < rig.left) {
      const breathe = f.flags.reducedFlash ? 1 : 0.85 + 0.15 * Math.sin(clock * 2.2);
      edge = (0.3 + 0.4 * n) * breathe * Math.max(0, 1 - (rig.left - frontX) / 60);
    }
    // The vignette moves into the grade pass when post runs.
    const vig = this.grade(f);
    sky.setOverlay(Math.min(1, vig + near), n > 0.5 ? f.atm.hazeFrontAlpha * 0.6 : 0, edge * 0.6);
    // Heat shimmer band (High, not reduced motion).
    if (f.caps.shimmer && !rm && frontX !== null) {
      const gy = f.world.terrain.heightAt(frontX - 1);
      d.project(frontX - FIRE_FX.SHIMMER_BEHIND, gy, 0);
      const x0 = d.v.x / d.w;
      d.project(frontX + FIRE_FX.SHIMMER_AHEAD, gy + FIRE_FX.SHIMMER_TOP_M, 0);
      const x1 = d.v.x / d.w;
      const top = 1 - d.v.y / d.h;
      post.setShimmer(clock, x0, x1, top, 0.4 + 0.6 * Math.min(1, f.world.fire.burningCount / 40));
    } else post.setShimmer(clock, 0, 0, 0, 0);
  }

  /** Shadows, grade and god rays; returns the vignette α the overlay still has to draw (Low only). */
  private grade(f: Frame): number {
    const { rig, post, sky, smoke } = this.p;
    const d = this.display;
    const n = f.n;
    const dt = f.dt;
    const frontX = f.frontX;
    const rf = f.flags.reducedFlash;
    const rm = f.flags.reducedMotion;
    const world = f.world;
    if (f.art.shadows === 'map') {
      this.p.sunShadow.fit(rig.camX, rig.camY, n);
      this.gl.shadowMap.needsUpdate = true;
    }
    const blobs = this.p.treeBlobs;
    blobs.begin(d.tier, n);
    if (blobs.cap > 0) {
      const t = world.terrain;
      const fire = f.title ? null : world.fire;
      const x0 = rig.left - 4;
      const x1 = rig.right + 4;
      for (const tree of t.trees) {
        if (tree.x < x0 || tree.x > x1) continue;
        if (fire && fire.cellState(tree.col, LAYER.CANOPY) === CELL_BURNT) continue;
        blobs.push(tree.x, t.heightAt(tree.x), treeZ(tree.height), tree.height, 0);
      }
    }
    blobs.end();
    // Grade blend; reduced flash slew-limits g to 0.5/s (no fast whole-screen swings).
    const gT = gradeBlend(n);
    this.gradeG = rf ? this.gradeG + Math.max(-0.5 * dt, Math.min(0.5 * dt, gT - this.gradeG)) : gT;
    if (f.title) this.gradeG = gT;
    const V = SKY_ART.VIGNETTE;
    const vigHex = lerp3(V.calm, V.calm, V.fire, Math.min(1, n));
    const vA = vignetteAlpha(n);
    post.setGrade(this.gradeG, vigHex, vA);
    sky.vignette.setHex(vigHex);
    // God rays: sun disc, then (n 0.6 → 0.85) the fire front; never when reduced motion.
    let raysOn = f.art.godRays && post.enabled;
    if (raysOn) {
      let sx = sky.sun.x;
      let sy = 1 - sky.sun.y;
      const k = rm || frontX === null ? 0 : Math.min(1, Math.max(0, (n - 0.6) / 0.25));
      if (k > 0 && frontX !== null) {
        d.project(frontX - 1.5, world.terrain.heightAt(frontX - 1.5) + 3, 0);
        const fx = Math.min(0.9, Math.max(0.1, d.v.x / d.w));
        const fy = Math.min(0.9, Math.max(0.1, 1 - d.v.y / d.h));
        sx += (fx - sx) * k;
        sy += (fy - sy) * k;
      }
      if (sx < -0.2 || sx > 1.2) raysOn = false;
      // Smoke density proxy: smoke pool fill (EMA τ 0.5 s; 1.5 s under reduced flash).
      const fill = Math.min(1, smoke.batch.count / Math.max(1, smoke.batch.cap * 0.5));
      this.raySmoke += (fill - this.raySmoke) * (1 - Math.exp(-dt / (rf ? 1.5 : 0.5)));
      const w = 0.35 * (0.2 + 0.8 * this.raySmoke) * (rf ? 0.5 : 1);
      this.rayCol.setHex(lerp3(0xfff1d0, 0xffc58e, 0xff9a5a, n));
      post.setRays(raysOn, sx, sy, w, this.rayCol.r, this.rayCol.g, this.rayCol.b);
      // ── M4.5 W #8: the far floor edge (z −70) is the screen horizon; rays are masked off the ground below it. ──
      d.project(f.camX, floorY(world.terrain, f.camX, -70), -70);
      post.setRayHorizon(d.v.z < 1 ? 1 - d.v.y / d.h : -1);
    } else post.setRays(false, 0, 0, 0);
    return post.enabled ? 0 : vA;
  }
}

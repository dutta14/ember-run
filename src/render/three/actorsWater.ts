import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Euler, InstancedMesh, Matrix4, MeshBasicMaterial, Plane, Quaternion, Vector3, type Material } from 'three';
import { mapSpecies, SPECIES_ORDER, type Species } from '../../sim/species';
import { TERRAIN } from '../../config/rules/world';
import type { ActorFx } from './actorsFx';
import type { Frame } from './frame';
import { DEG } from './species/kit';
import { ACTORS_WATER_3D } from '../../config/look/actors/stage';

type Terrain = Frame['world']['terrain'];

/** A8 wake V in its own unit space: apex at the origin, two arms trailing back (−x) at ±30°, length 1, fading. */
function wakeGeometry(): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const N = 5;
  for (const side of [1, -1]) {
    for (let i = 0; i < N; i++) {
      const pts: [number, number, number][] = [];
      for (const u of [i / N, (i + 1) / N]) {
        const cx = -Math.cos(30 * DEG) * u;
        const cz = Math.sin(30 * DEG) * u * side;
        const w = 0.02 + 0.06 * u;
        pts.push([cx, cz - w / 2, u], [cx, cz + w / 2, u]);
      }
      const [a, b, c, d] = pts;
      if (!a || !b || !c || !d) continue;
      for (const v of [a, b, c, b, d, c]) {
        pos.push(v[0], 0, v[1]);
        // α 0.35 at the apex fading to 0 (additive, so the colour is the alpha).
        const k = 0.35 * (1 - v[2]) ** 1.5;
        col.push(0.75 * k, 0.88 * k, 0.92 * k);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  return g;
}

/**
 * M4.5 A2 (A8 swim / soak): the stream nearest the fox, one waterline cut shared by every actor material,
 * the wake V instances and the per-species soak.
 *
 * Clipping uses clipIntersection: a fragment is cut only when it is below the surface AND inside the stream
 * span AND in front of z = FLAT_BED_Z, so dry ground elsewhere is never clipped, and animals escaping
 * downstream (where the bed falls away with `floorOffset`) are never cut by the upstream surface height
 * before they fade.
 */
export class ActorWater {
  readonly clip = [new Plane(new Vector3(0, 1, 0), 1e5), new Plane(new Vector3(-1, 0, 0), 0), new Plane(new Vector3(1, 0, 0), 0), new Plane(new Vector3(0, 0, 1), -ACTORS_WATER_3D.FLAT_BED_Z)];
  readonly span = { on: false, x0: 0, x1: 0, y: 0 };
  readonly mesh: InstancedMesh;
  /** Eased 0..1 wetness per follower family (drives its look's soak). */
  readonly soakBy: Record<Species, number> = mapSpecies(() => 0);
  private readonly wetNow: Record<Species, boolean> = mapSpecies(() => false);
  private readonly geo = wakeGeometry();
  private readonly mat = new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false });
  private n = 0;
  private clock = 0;
  private readonly m4 = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();
  private readonly v = new Vector3();
  private readonly s = new Vector3();

  constructor(
    private readonly cap: number,
    private readonly fx: ActorFx,
  ) {
    this.mesh = new InstancedMesh(this.geo, this.mat, cap);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 28;
    this.mesh.count = 0;
  }

  /** Cut these materials at the waterline. */
  clipMaterials(mats: readonly (Material | null)[]): void {
    for (const m of mats) {
      if (!m) continue;
      m.clippingPlanes = this.clip;
      m.clipIntersection = true;
    }
  }

  /** As built: dry, no wake (P19). */
  reset(): void {
    for (const k of SPECIES_ORDER) {
      this.soakBy[k] = 0;
      this.wetNow[k] = false;
    }
    this.n = 0;
    this.clock = 0;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  /** Find the stream within 16 m of `foxX` and set the clip planes to its surface and span. */
  begin(t: Terrain, foxX: number): void {
    this.n = 0;
    for (const k of SPECIES_ORDER) this.wetNow[k] = false;
    const c = Math.floor(foxX);
    let lo = Number.NaN;
    for (let d = 0; d <= 16 && Number.isNaN(lo); d++) {
      if (t.isWater(c + d)) lo = c + d;
      else if (t.isWater(c - d)) lo = c - d;
    }
    const [py, pl, pr] = this.clip;
    if (!py || !pl || !pr) return;
    if (Number.isNaN(lo)) {
      this.span.on = false;
      py.constant = 1e5;
      return;
    }
    let a = lo;
    let b = lo;
    while (t.isWater(a - 1)) a--;
    while (t.isWater(b + 1)) b++;
    const w = this.span;
    w.on = true;
    w.x0 = a;
    w.x1 = b + 1;
    w.y = t.heightAt(a) + TERRAIN.WATER_DEPTH;
    // Cut at the surface + 0.02; the span is widened by 1 m so the cut follows the animal up the bank's edge.
    py.constant = -(w.y + 0.02);
    pl.constant = a - 1;
    pr.constant = -(b + 2);
  }

  inStream(x: number): boolean {
    return this.span.on && x >= this.span.x0 && x < this.span.x1;
  }

  /** In the stream or within `margin` m of either bank. */
  nearStream(x: number, margin: number): boolean {
    return this.span.on && x >= this.span.x0 - margin && x < this.span.x1 + margin;
  }

  markWet(k: Species): void {
    this.wetNow[k] = true;
  }

  /**
   * A8 wake: a V of two additive arms trailing from the chest at ±30°, flickering as it scrolls back.
   * With `dt` > 0 it also sheds a ripple ring every 0.4 s that drifts back on the current.
   */
  pushWake(f: Frame, time: number, x: number, z: number, dir: number, len: number, speed: number, dt: number): void {
    if (this.n >= this.cap) return;
    const k = Math.min(1, 0.35 + speed / 4);
    const flow = f.flags.reducedMotion ? 0 : (time * 0.4) % 1;
    this.e.set(0, dir < 0 ? Math.PI : 0, 0);
    this.q.setFromEuler(this.e);
    this.v.set(x, this.span.y + 0.015, z);
    this.s.set(len * k * (0.92 + 0.08 * Math.sin(flow * 2 * Math.PI)), 1, len * k);
    this.m4.compose(this.v, this.q, this.s);
    this.mesh.setMatrixAt(this.n++, this.m4);
    this.clock += dt;
    if (this.clock > 0.4 && !f.flags.reducedMotion) {
      this.clock = 0;
      this.fx.add('ring', x - dir * len * 0.5, this.span.y + 0.02, z, 0.9, -dir * 0.4, 0);
    }
  }

  end(dt: number): void {
    this.mesh.count = this.n;
    if (this.n > 0) this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = this.n > 0;
    for (const k of SPECIES_ORDER) this.soakBy[k] += ((this.wetNow[k] ? 1 : 0) - this.soakBy[k]) * Math.min(1, dt * 4);
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}

import { Euler, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry, type Material } from 'three';
import { onScreen } from '../content/onScreen';
import type { FollowerGeometry, Limb, LimbPose } from './types';

interface ActorMaterials {
  lit: Material;
  /** Null: no outline or halo (the decorative parent owl). */
  outline: Material | null;
  halo: Material | null;
}

type Anchor = readonly [number, number, number];

/** One instanced part (lit + optional outline + halo sharing its matrices), `per` instances per animal. */
class PartSet {
  readonly lit: InstancedMesh;
  readonly outline: InstancedMesh | null;
  readonly halo: InstancedMesh | null;
  // A1 look: per-instance [feet y, scale] of the owning animal, for the lower-leg rim (look/materials.ts).
  private readonly feet: InstancedBufferAttribute;

  constructor(
    geo: BufferGeometry,
    hull: BufferGeometry | null,
    mats: ActorMaterials,
    readonly per: number,
    cap: number,
    add: (m: InstancedMesh) => InstancedMesh,
  ) {
    this.lit = add(new InstancedMesh(geo, mats.lit, cap * per));
    this.outline = hull && mats.outline ? add(new InstancedMesh(hull, mats.outline, cap * per)) : null;
    this.halo = this.outline && mats.halo && hull ? add(new InstancedMesh(hull, mats.halo, cap * per)) : null;
    if (this.halo && this.outline) this.halo.instanceMatrix = this.outline.instanceMatrix;
    this.feet = new InstancedBufferAttribute(new Float32Array(cap * per * 2).fill(1), 2);
    geo.setAttribute('aErFeet', this.feet);
  }

  set(i: number, m: Matrix4, feetY: number, scale: number): void {
    this.lit.setMatrixAt(i, m);
    this.outline?.setMatrixAt(i, m);
    this.feet.setXY(i, feetY, scale);
  }

  end(n: number): void {
    for (const mesh of [this.lit, this.outline, this.halo]) {
      if (!mesh) continue;
      mesh.count = n * this.per;
      mesh.visible = n > 0;
      // Upload only the drawn instances, and nothing when no animal of this species is drawn.
      if (n <= 0) continue;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, n * this.per * 16);
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (n <= 0) return;
    this.feet.clearUpdateRanges();
    this.feet.addUpdateRange(0, n * this.per * 2);
    this.feet.needsUpdate = true;
  }
}

interface LimbRig {
  upper: PartSet;
  lower: PartSet | null;
}

/**
 * One species' instanced meshes: body (+ outline + halo) and its limbs, each limb optionally jointed. The geometry
 * belongs to the `batch` handle it was built from; this owns only the meshes.
 */
export class SpeciesInstances {
  readonly meshes: InstancedMesh[] = [];
  private readonly body: PartSet;
  private readonly rigs: LimbRig[] = [];
  private readonly limbDefs: readonly Limb[];
  private n = 0;
  private readonly m = new Matrix4();
  private readonly ml = new Matrix4();
  private readonly e = new Euler();
  private readonly q = new Quaternion();
  private readonly p = new Vector3();
  private readonly one = new Vector3(1, 1, 1);

  constructor(
    parts: FollowerGeometry,
    mats: ActorMaterials,
    readonly cap: number,
  ) {
    const add = (m: InstancedMesh): InstancedMesh => {
      m.frustumCulled = false;
      m.count = 0;
      this.meshes.push(m);
      return m;
    };
    const sh = parts.body;
    this.body = new PartSet(sh.geo, sh.hull, mats, 1, cap, add);
    this.limbDefs = parts.limbs;
    for (const limb of this.limbDefs) {
      const per = limb.anchors.length;
      const upper = new PartSet(limb.geo, limb.hull, mats, per, cap, add);
      let lower: PartSet | null = null;
      if (limb.lower) {
        lower = new PartSet(limb.lower.geo, limb.lower.hull, mats, per * limb.lower.anchors.length, cap, add);
      }
      this.rigs.push({ upper, lower });
    }
  }

  /** Animals pushed since `begin`. */
  get count(): number {
    return this.n;
  }

  /** Animals drawn: all of them when the body batch is on screen. */
  get shown(): number {
    return onScreen(this.body.lit) ? this.n : 0;
  }

  /** Animals a push can still add this frame (the instance buffers are fixed, so nothing draws past the cap). */
  get room(): number {
    return this.cap - this.n;
  }

  begin(): void {
    this.n = 0;
  }

  private local(a: Anchor, out: Matrix4): Matrix4 {
    this.q.setFromEuler(this.e);
    this.p.set(a[0], a[1], a[2]);
    return out.compose(this.p, this.q, this.one);
  }

  /** Add one animal at `world` (its feet; scale and yaw included). False when the species is at its cap. */
  push(world: Matrix4, pose: LimbPose): boolean {
    if (this.n >= this.cap) return false;
    const i = this.n++;
    const e = world.elements;
    const fy = e[13] ?? 0;
    const sc = Math.hypot(e[0] ?? 1, e[1] ?? 0, e[2] ?? 0);
    this.body.set(i, world, fy, sc);
    const limbs = this.limbDefs;
    for (let r = 0; r < limbs.length; r++) {
      const limb = limbs[r];
      const rig = this.rigs[r];
      if (!limb || !rig) continue;
      const per = limb.anchors.length;
      for (let j = 0; j < per; j++) {
        const a = limb.anchors[j];
        if (!a) continue;
        limb.pose(j, pose, this.e);
        this.local(a, this.m).premultiply(world);
        rig.upper.set(i * per + j, this.m, fy, sc);
        const lower = limb.lower;
        if (!lower || !rig.lower) continue;
        const lp = lower.anchors.length;
        for (let k = 0; k < lp; k++) {
          const b = lower.anchors[k];
          if (!b) continue;
          lower.pose(j, k, pose, this.e);
          this.local(b, this.ml).premultiply(this.m);
          rig.lower.set((i * per + j) * lp + k, this.ml, fy, sc);
        }
      }
    }
    return true;
  }

  end(): void {
    this.body.end(this.n);
    for (const rig of this.rigs) {
      rig.upper.end(this.n);
      rig.lower?.end(this.n);
    }
  }

  dispose(): void {
    for (const m of this.meshes) m.dispose();
  }
}

import { Euler, InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry, type Material } from 'three';
import type { ActorBuilder, Limb, LimbPose } from './types';

export interface ActorMaterials {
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
  }

  set(i: number, m: Matrix4): void {
    this.lit.setMatrixAt(i, m);
    this.outline?.setMatrixAt(i, m);
  }

  end(n: number): void {
    for (const mesh of [this.lit, this.outline, this.halo]) {
      if (!mesh) continue;
      mesh.count = n * this.per;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = n > 0;
    }
  }
}

interface LimbRig {
  upper: PartSet;
  lower: PartSet | null;
}

/** One species' instanced meshes: body (+ outline + halo) and its limbs, each limb optionally jointed. */
export class SpeciesInstances {
  readonly meshes: InstancedMesh[] = [];
  private readonly geos: BufferGeometry[] = [];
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
    readonly builder: ActorBuilder,
    mats: ActorMaterials,
    readonly cap: number,
  ) {
    const add = (m: InstancedMesh): InstancedMesh => {
      m.frustumCulled = false;
      m.count = 0;
      this.meshes.push(m);
      return m;
    };
    const own = (...g: (BufferGeometry | null)[]): void => {
      for (const x of g) if (x) this.geos.push(x);
    };
    const sh = builder.body();
    own(sh.geo, sh.hull);
    this.body = new PartSet(sh.geo, sh.hull, mats, 1, cap, add);
    this.limbDefs = builder.limbs();
    for (const limb of this.limbDefs) {
      own(limb.geo, limb.hull);
      const per = limb.anchors.length;
      const upper = new PartSet(limb.geo, limb.hull, mats, per, cap, add);
      let lower: PartSet | null = null;
      if (limb.lower) {
        own(limb.lower.geo, limb.lower.hull);
        lower = new PartSet(limb.lower.geo, limb.lower.hull, mats, per * limb.lower.anchors.length, cap, add);
      }
      this.rigs.push({ upper, lower });
    }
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
    this.body.set(i, world);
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
        rig.upper.set(i * per + j, this.m);
        const lower = limb.lower;
        if (!lower || !rig.lower) continue;
        const lp = lower.anchors.length;
        for (let k = 0; k < lp; k++) {
          const b = lower.anchors[k];
          if (!b) continue;
          lower.pose(j, k, pose, this.e);
          this.local(b, this.ml).premultiply(this.m);
          rig.lower.set((i * per + j) * lp + k, this.ml);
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
    for (const g of this.geos) g.dispose();
    for (const m of this.meshes) m.dispose();
  }
}

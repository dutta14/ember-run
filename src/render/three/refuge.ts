import { AdditiveBlending, Color, CylinderGeometry, DoubleSide, Group, Mesh, ShaderMaterial } from 'three';
import { REFUGE } from '../../config';
import { refugeDanger, type Refuge } from '../../sim/refuges';
import { FIXED, lerp3 } from '../shared/palette';
import { Batch } from './batch';
import { h01, type Frame } from './frame';
import type { FogUniforms } from './materials';
import { RefugeGround } from './refugeGround';
import { viewOf, type RefugeFx } from './refugeKinds';

const POOL = 6;
const COL_H = 9;
const AHEAD = 120;
const BEHIND = 40;

const C_COOL = new Color(FIXED.coolRing);
const C_FAILED = new Color(FIXED.failedRing);
const C_SWEEP = new Color(FIXED.sweep);
const C_SPARK = new Color(0xdff6f8);
const NEVER = -99;
const C_GLINT = new Color(0xffc27a);

const COL_VERT = /* glsl */ `
varying float vY;
varying float vEdge;
varying vec2 vUv;
void main() {
  vY = position.y + 0.5;
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 n = normalize(normalMatrix * normal);
  vEdge = 1.0 - abs(dot(n, normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv;
}
`;
const COL_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha;
uniform float uScroll;
varying float vY;
varying float vEdge;
varying vec2 vUv;
float h(float x) { return fract(sin(x * 91.7) * 43758.5453); }
void main() {
  float fall = pow(max(0.0, 1.0 - vY), 1.5);
  float band = vUv.y * 6.0 - uScroll;
  float i = floor(band);
  float f = fract(band);
  float s = mix(h(i + floor(vUv.x * 9.0) * 7.0), h(i + 1.0 + floor(vUv.x * 9.0) * 7.0), f * f * (3.0 - 2.0 * f));
  float a = uAlpha * fall * (0.6 + 0.4 * vEdge) * (0.8 + 0.4 * s);
  gl_FragColor = vec4(uColor * a, a);
}
`;

interface Column {
  mesh: Mesh<CylinderGeometry, ShaderMaterial>;
}

/**
 * Refuges in 3D: a cool volumetric light column on every refuge ahead, a danger ring
 * that warms with exposure (plus the fail-sweep arc), the banked payoff (column flare,
 * rising motes, protected glints) and the failed grey-out. These are kind-agnostic; each
 * kind's own dressing (sparkles, heat shimmer, dashed outline) comes from `REFUGE_VIEWS` (`viewOf`).
 */
export class RefugeLayer {
  readonly group = new Group();
  readonly rings: Batch;
  readonly glows: Batch;
  private readonly ground: RefugeGround;
  private readonly geo = new CylinderGeometry(1, 1, 1, 16, 1, true);
  private readonly cols: Column[] = [];
  private readonly bankedAt = new Map<number, number>();
  private readonly failedAt = new Map<number, number>();
  private readonly danger = new Map<number, number>();
  private readonly enteredAt = new Map<number, number>();
  private readonly seenAt = new Map<number, number>();
  private readonly c = new Color();
  private time = 0;

  constructor(fog: FogUniforms, time: { value: number }) {
    for (let i = 0; i < POOL; i++) {
      const mat = new ShaderMaterial({
        vertexShader: COL_VERT,
        fragmentShader: COL_FRAG,
        uniforms: { uColor: { value: new Color(FIXED.coolRing) }, uAlpha: { value: 0 }, uScroll: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        premultipliedAlpha: true,
        side: DoubleSide,
        toneMapped: false,
      });
      const mesh = new Mesh(this.geo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 25;
      mesh.visible = false;
      this.group.add(mesh);
      this.cols.push({ mesh });
    }
    this.rings = new Batch({ cap: 40, facing: 'flat', shape: 'ring', additive: true, fog, time, renderOrder: 26 });
    this.glows = new Batch({ cap: 120, facing: 'sph', shape: 'soft', additive: true, fog, time, renderOrder: 27 });
    this.ground = new RefugeGround(fog);
    this.group.add(this.rings.mesh, this.glows.mesh, this.ground.group);
  }

  reset(): void {
    this.bankedAt.clear();
    this.failedAt.clear();
    this.danger.clear();
    this.enteredAt.clear();
    this.seenAt.clear();
    this.ground.reset();
  }

  banked(id: number): void {
    this.bankedAt.set(id, this.time);
  }

  failed(id: number): void {
    this.failedAt.set(id, this.time);
  }

  /** The fox landed on refuge `id` (`refugeEntered`): rock dust and the like. */
  entered(id: number): void {
    this.enteredAt.set(id, this.time);
  }

  /** Seconds since refuge `id` banked / failed (large when it hasn't). */
  bankAge(id: number): number {
    return this.time - (this.bankedAt.get(id) ?? NEVER);
  }

  failAge(id: number): number {
    return this.time - (this.failedAt.get(id) ?? NEVER);
  }

  /** Eased refuge danger (τ 0.3 s) shared with the markers and the inset frame. */
  dangerOf(id: number): number {
    return this.danger.get(id) ?? 0;
  }

  update(f: Frame, refuges: readonly Refuge[], left: number, right: number): void {
    this.time = f.time;
    const fl = f.flags;
    const fx: RefugeFx = { glows: this.glows, rings: this.rings, time: f.time, simTime: f.world.time, flags: fl };
    this.rings.begin();
    this.glows.begin();
    let ci = 0;
    const kd = 1 - Math.exp(-f.dt / 0.3);
    this.ground.update(
      refuges.map((r) => r.def),
      left,
      right,
    );
    for (const r of refuges) {
      const d = r.def;
      const id = d.id;
      const raw = r.state === 'sheltering' ? refugeDanger(r) : 0;
      const dz = (this.danger.get(id) ?? 0) + (raw - (this.danger.get(id) ?? 0)) * kd;
      this.danger.set(id, dz);
      if (d.x1 < left - BEHIND || d.x0 > right + AHEAD) continue;
      const midX = (d.x0 + d.x1) / 2;
      const half = (d.x1 - d.x0) / 2;
      const wy = d.waterY;
      const bankAge = this.time - (this.bankedAt.get(id) ?? NEVER);
      const failAge = this.time - (this.failedAt.get(id) ?? NEVER);
      let seen = this.seenAt.get(id);
      if (seen === undefined) {
        seen = this.time;
        this.seenAt.set(id, seen);
      }

      // Light column.
      let a = 0.22 + (fl.reducedFlash ? 0 : 0.03 * Math.sin(this.time * 2));
      let radius = Math.min(1.6, half + 0.2);
      if (r.state === 'banked') {
        const peak = fl.reducedFlash ? 0.35 : 0.6;
        const rise = fl.reducedFlash ? 0.4 : 0.15;
        if (bankAge < rise) {
          const k = bankAge / rise;
          a = 0.22 + (peak - 0.22) * (1 - (1 - k) * (1 - k));
          radius *= 1 + 0.25 * k;
        } else if (bankAge < 2.5) {
          const k = (bankAge - rise) / (2.5 - rise);
          a = peak + (0.3 - peak) * (0.5 - 0.5 * Math.cos(k * Math.PI));
          radius *= 1.25 - 0.25 * k;
        } else a = 0.3;
      } else if (r.state === 'failed') {
        const k = Math.min(1, failAge / 0.6);
        a = 0.22 * (1 - k) * (1 - k);
      }
      const view = viewOf(d);
      const col = view.column ? this.cols[ci] : undefined;
      if (col && a > 0.005) {
        ci++;
        const m = col.mesh;
        m.visible = true;
        m.position.set(midX, wy + COL_H / 2, 0);
        m.scale.set(radius, COL_H, radius * 0.8);
        (m.material.uniforms.uAlpha as { value: number }).value = a * (r.state === 'banked' ? 0.55 : 0.22);
        (m.material.uniforms.uScroll as { value: number }).value = fl.reducedMotion ? 0 : this.time * 0.3 * (6 / COL_H);
      }

      view.draw(fx, r, d, {
        danger: dz,
        bankAge,
        failAge,
        enterAge: this.time - (this.enteredAt.get(id) ?? NEVER),
        seenAge: this.time - seen,
      });

      // Danger ring + fail sweep.
      const rx = half + 0.4;
      if (!view.ring) {
        // The kind shows its own state (audit W2/W12).
      } else if (r.state === 'sheltering') {
        const pulse = dz >= 0.7 && !fl.reducedFlash ? 0.03 * Math.sin(this.time * 1.5 * 2 * Math.PI) : 0;
        const w = 0.12 + 0.1 * dz + pulse;
        this.c.setHex(lerp3(FIXED.coolRing, FIXED.hotRing, FIXED.dangerRing, dz));
        const gain = 0.6 + 0.8 * dz;
        this.rings.push(midX, wy + 0.03, 0, rx * 2, rx * 2 * 0.55, this.c.r * gain, this.c.g * gain, this.c.b * gain, 0.95, 0, w / rx, 1, 0);
        const sweep = Math.min(1, r.failAccum / REFUGE.FAIL_TIME);
        if (sweep > 0.01) {
          const r2 = rx + 0.12;
          this.rings.pushC(midX, wy + 0.035, 0, r2 * 2, r2 * 2 * 0.55, C_SWEEP, 1, 0, 0.06 / r2, sweep, 0);
        }
      } else if (r.state === 'banked' && bankAge < 3) {
        const k = Math.min(1, bankAge / 0.3);
        this.rings.pushC(midX, wy + 0.03, 0, rx * 2, rx * 2 * 0.55, C_COOL, 1 - bankAge / 3, 0, (0.12 + 0.06 * k) / rx, 1, 0);
      } else if (r.state === 'failed' && failAge < 3) {
        this.rings.pushC(midX, wy + 0.03, 0, rx * 2, rx * 2 * 0.55, C_FAILED, 0.8 * (1 - failAge / 3), 12, 0.12 / rx, 1, 0);
      }

      // Banked payoff: rising motes, protected glints.
      if (r.state === 'banked') {
        if (bankAge > 0.1 && bankAge < 1.5 && !fl.reducedMotion) {
          for (let k = 0; k < 24; k++) {
            const tt = (bankAge - 0.1 - h01(k, id) * 0.4) / 1.0;
            if (tt <= 0 || tt >= 1) continue;
            const mx = d.x0 + h01(k, id + 3) * (d.x1 - d.x0 + 0.5);
            const mz = (h01(k, id + 5) - 0.5) * 2;
            this.glows.pushC(mx, wy + 0.5 + 3.5 * tt, mz, 0.12, 0.12, C_SPARK, Math.sin(tt * Math.PI), 0, 3, 0, k);
          }
        }
        if (r.protected && bankAge < 1.2) {
          for (let k = 0; k < 8; k++) {
            const ang = (k / 8) * Math.PI * 2 + bankAge;
            this.glows.pushC(midX + Math.cos(ang) * (radius + 0.4), wy + 2, Math.sin(ang) * (radius + 0.4), 0.22, 0.22, C_GLINT, 1 - bankAge / 1.2, 0, 3, 0, k);
          }
        }
      }
    }
    for (let i = ci; i < POOL; i++) {
      const c = this.cols[i];
      if (c) c.mesh.visible = false;
    }
    this.rings.end();
    this.glows.end();
  }

  dispose(): void {
    this.geo.dispose();
    this.ground.dispose();
    for (const c of this.cols) c.mesh.material.dispose();
    this.rings.dispose();
    this.glows.dispose();
  }
}

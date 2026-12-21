import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, ShaderMaterial, Vector3, type DirectionalLight } from 'three';
import { ART } from '../../config';
import type { QualityTier } from '../types';

/** Shadow method per tier (§E.2 / ART.TIER.*.shadows). */
export type ShadowMode = 'map' | 'blob' | 'actors';

/** Max tree blob decals per tier: High uses the shadow map, Low blobs only the fox and rabbits. */
export const TREE_BLOB_CAP: Record<QualityTier, number> = { high: 0, medium: 48, low: 0 };


/** Blob α for nearness n (M2: 0.38 − 0.16·n). */
export function blobAlpha(n: number): number {
  return 0.38 - 0.16 * Math.min(1, Math.max(0, n));
}

/** Shadow-map darkness for nearness n: 0.55 calm → 0.30 under smoke (smoke diffuses the sun). */
export function shadowStrength(n: number): number {
  const [a, b] = ART.SHADOW.strength;
  const k = Math.min(1, Math.max(0, n));
  return a + (b - a) * k;
}

/** Snap a light-space coordinate to whole texels so the map doesn't shimmer as the camera moves. */
export function snapTexel(v: number, texel: number): number {
  return Math.round(v / texel) * texel;
}

const DIST = 120;

/**
 * High tier: one directional shadow map fitted to the view (x camX ± 32 m, y ground−6 … +24 m,
 * z −16 … +4 m), its centre snapped to texels in light space. The box size never changes, so the
 * texel size is constant and snapping is exact.
 */
export class SunShadow {
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly c = new Vector3();
  private readonly tmp = new Vector3();
  private readonly texel: number;

  constructor(
    private readonly light: DirectionalLight,
    private readonly dir: Vector3,
  ) {
    const S = ART.SHADOW;
    this.right.crossVectors(new Vector3(0, 1, 0), dir).normalize();
    this.up.crossVectors(dir, this.right).normalize();
    // Light-space extents of the fixed-size box.
    let hx = 0;
    let hy = 0;
    let hz = 0;
    const bx = S.halfX;
    const by = (S.top + 6) / 2;
    const bz = 10;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      this.tmp.set(sx * bx, sy * by, sz * bz);
      hx = Math.max(hx, Math.abs(this.tmp.dot(this.right)));
      hy = Math.max(hy, Math.abs(this.tmp.dot(this.up)));
      hz = Math.max(hz, Math.abs(this.tmp.dot(dir)));
    }
    const sh = light.shadow;
    sh.mapSize.set(S.mapSize, S.mapSize);
    const cam = sh.camera;
    // Square, so the texel is the same on both axes and snapping is exact.
    const h = Math.max(hx, hy);
    cam.left = -h;
    cam.right = h;
    cam.bottom = -h;
    cam.top = h;
    cam.near = DIST - hz - 2;
    cam.far = DIST + hz + 2;
    cam.updateProjectionMatrix();
    sh.radius = 3;
    sh.blurSamples = 8;
    sh.bias = -0.0004;
    sh.normalBias = 0.02;
    this.texel = (2 * Math.max(hx, hy)) / S.mapSize;
  }

  /** Centre the box on the camera (x) and ground (y), snapped; sets light position and target. */
  fit(camX: number, groundY: number, n: number): void {
    const S = ART.SHADOW;
    const c = this.c.set(camX, groundY - 6 + (S.top + 6) / 2, -6);
    const r = snapTexel(c.dot(this.right), this.texel);
    const u = snapTexel(c.dot(this.up), this.texel);
    const d = c.dot(this.dir);
    c.copy(this.right).multiplyScalar(r).addScaledVector(this.up, u).addScaledVector(this.dir, d);
    this.light.target.position.copy(c);
    this.light.target.updateMatrixWorld();
    this.light.position.copy(c).addScaledVector(this.dir, DIST);
    this.light.shadow.intensity = shadowStrength(n);
  }
}

const BLOB_VERT = /* glsl */ `
attribute float aA;
varying vec2 vUv;
varying float vA;
void main() {
  vUv = uv;
  vA = aA;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}
`;
const BLOB_FRAG = /* glsl */ `
uniform float uA;
varying vec2 vUv;
varying float vA;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r >= 1.0) discard;
  float a = (1.0 - r) * (1.0 - r) * uA * vA;
  gl_FragColor = vec4(0.03, 0.035, 0.03, 1.0) * a;
}
`;

/**
 * Medium tier: sun-offset elliptical blob decals under the gameplay-row trees (one instanced
 * draw). Ellipse 0.9·crown radius × 0.35 of that, pushed downsun.
 */
export class TreeBlobs {
  readonly mesh: InstancedMesh;
  private readonly m = new Matrix4();
  private readonly alpha: Float32Array;
  private readonly aAttr: InstancedBufferAttribute;
  private n = 0;
  cap = 0;
  private readonly offX: number;

  constructor(sunDir: Vector3) {
    const g = new PlaneGeometry(2, 2);
    g.rotateX(-Math.PI / 2);
    const max = Math.max(...Object.values(TREE_BLOB_CAP));
    this.alpha = new Float32Array(max);
    this.aAttr = new InstancedBufferAttribute(this.alpha, 1).setUsage(DynamicDrawUsage);
    g.setAttribute('aA', this.aAttr);
    const mat = new ShaderMaterial({ vertexShader: BLOB_VERT, fragmentShader: BLOB_FRAG, uniforms: { uA: { value: 0.38 } }, transparent: true, depthWrite: false, premultipliedAlpha: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.mesh = new InstancedMesh(g, mat, max);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = -1;
    this.mesh.name = 'tree-blobs';
    // Downsun: the sun is +x, so shadows fall toward −x.
    this.offX = -sunDir.x / Math.max(0.2, sunDir.y);
  }

  begin(tier: QualityTier, n: number): void {
    this.cap = TREE_BLOB_CAP[tier];
    this.n = 0;
    (this.mesh.material as ShaderMaterial).uniforms.uA!.value = blobAlpha(n);
  }

  /** One tree: base (x, y, z), height H, crown collapse 0..1. */
  push(x: number, y: number, z: number, H: number, collapse: number): void {
    if (this.n >= this.cap || collapse >= 1) return;
    const cr = 0.2 * H;
    const rx = 0.9 * cr;
    const rz = 0.35 * rx * 2.2;
    this.m.makeScale(rx, 1, rz);
    this.m.setPosition(x + this.offX * 0.12 * H, y + 0.05, z);
    this.mesh.setMatrixAt(this.n, this.m);
    this.alpha[this.n] = 1 - collapse;
    this.n++;
  }

  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n > 0) {
      this.mesh.instanceMatrix.clearUpdateRanges();
      this.mesh.instanceMatrix.addUpdateRange(0, this.n * 16);
      this.mesh.instanceMatrix.needsUpdate = true;
      this.aAttr.clearUpdateRanges();
      this.aAttr.addUpdateRange(0, this.n);
      this.aAttr.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as ShaderMaterial).dispose();
    this.mesh.dispose();
  }
}

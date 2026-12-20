import {
  AdditiveBlending,
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NormalBlending,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';
import { NOISE_GLSL, type FogUniforms } from './materials';

/**
 * One instanced quad batch = one draw call for a whole family of particles/cards.
 * Instances are rewritten every frame from sim state (no per-particle objects).
 *
 * Facing: `cyl` (cylindrical billboard, bottom-anchored: flames), `sph` (screen-facing,
 * centred: smoke, glows, sparks), `flat` (lying in the XZ plane: rings on the ground/water).
 * Shape: `flame` (noise teardrop with the fire ramp), `soft` (radial glow), `smoke`
 * (fbm puff with a lit underside), `ring` (annulus with an optional sweep arc).
 *
 * Per instance: iPos (xyz), iSize (w, h), iCol (rgb, alpha), iMisc (rotation, a, b, seed).
 *  - flame: a = heat 0..1, b = HDR gain; rgb tints the fire ramp
 *  - soft: a = HDR gain
 *  - smoke: a = underside glow 0..1
 *  - ring: a = ring width (fraction of radius), b = sweep 0..1 (1 = full circle), rotation = dash count (0 = solid)
 */
export type Facing = 'cyl' | 'sph' | 'flat';
export type Shape = 'flame' | 'soft' | 'smoke' | 'ring';

const VERT = /* glsl */ `
attribute vec3 iPos;
attribute vec2 iSize;
attribute vec4 iCol;
attribute vec4 iMisc;
varying vec2 vUv;
varying vec4 vCol;
varying vec4 vMisc;
varying float vDepth;
void main() {
  vUv = uv;
  vCol = iCol;
  vMisc = iMisc;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 w;
#if defined(FACING_CYL)
  right = normalize(vec3(right.x, 0.0, right.z));
  w = iPos + right * position.x * iSize.x + vec3(0.0, (position.y + 0.5) * iSize.y, 0.0);
#elif defined(FACING_FLAT)
  w = iPos + vec3(position.x * iSize.x, 0.0, -position.y * iSize.y);
#else
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float c = cos(iMisc.x);
  float s = sin(iMisc.x);
  vec2 p = vec2(position.x * iSize.x, position.y * iSize.y);
  p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  w = iPos + right * p.x + up * p.y;
#endif
  vDepth = max(0.0, -w.z - 2.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}
`;

const FRAG_HEAD = /* glsl */ `
uniform float uTime;
uniform vec3 uFogColor;
uniform float uFogK;
uniform float uFogMax;
uniform vec3 uLit;
varying vec2 vUv;
varying vec4 vCol;
varying vec4 vMisc;
varying float vDepth;
${NOISE_GLSL}
vec3 fireRamp(float h) {
  vec3 c0 = vec3(0.196, 0.014, 0.010);
  vec3 c1 = vec3(0.761, 0.058, 0.024);
  vec3 c2 = vec3(1.000, 0.326, 0.047);
  vec3 c3 = vec3(1.000, 0.651, 0.147);
  vec3 c4 = vec3(1.000, 0.922, 0.665);
  if (h < 0.25) return mix(c0, c1, h / 0.25);
  if (h < 0.5) return mix(c1, c2, (h - 0.25) / 0.25);
  if (h < 0.75) return mix(c2, c3, (h - 0.5) / 0.25);
  return mix(c3, c4, (h - 0.75) / 0.25);
}
float fogF() { return min(uFogMax, 1.0 - exp(-uFogK * vDepth)); }
`;

const FRAG_BODY: Record<Shape, string> = {
  flame: /* glsl */ `
void main() {
  float seed = vMisc.w;
  vec2 uv = vUv;
  float n = erFbm(vec2(uv.x * 2.6 + seed * 7.0, uv.y * 2.2 - uTime * 2.4 + seed * 13.0));
  float x = (uv.x - 0.5) * 2.0 + (n - 0.5) * 0.55 * uv.y;
  float prof = pow(max(0.0, 1.0 - uv.y), 0.75) * smoothstep(0.0, 0.18, uv.y + 0.06);
  float d = abs(x) / max(0.02, prof);
  float body = 1.0 - smoothstep(0.55, 1.0, d + (n - 0.5) * 0.6);
  float tip = 1.0 - smoothstep(0.55, 1.0, uv.y + (n - 0.5) * 0.35);
  float mask = body * tip;
  if (mask <= 0.003) discard;
  float heat = clamp(vMisc.y * (1.15 - uv.y * 0.85) * (0.55 + 0.6 * (1.0 - d)), 0.0, 1.0);
  // Capped HDR: only the core crosses the bloom threshold, and stacked cards can't blow out to a flat white blob.
  // vCol.rgb tints the ramp (1,1,1 = wildfire; backburn passes a cooler amber).
  vec3 c = min(fireRamp(heat) * vCol.rgb * vMisc.z * (1.0 + 1.2 * heat * heat), vec3(1.9));
  float a = clamp(mask * 1.4, 0.0, 1.0) * vCol.a;
  c *= 1.0 - fogF() * 0.6;
  gl_FragColor = vec4(c * a, a);
}
`,
  soft: /* glsl */ `
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 >= 1.0) discard;
  float k = (1.0 - r2);
  k *= k;
  float a = k * vCol.a;
  vec3 c = min(vCol.rgb * vMisc.y, vec3(1.6));
  gl_FragColor = vec4(c * a, a);
}
`,
  smoke: /* glsl */ `
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float seed = vMisc.w;
  float n = erFbm(p * 1.6 + vec2(seed * 11.0, seed * 5.0 - uTime * 0.08));
  float r = length(p) + (n - 0.5) * 0.55;
  float a = (1.0 - smoothstep(0.35, 1.0, r)) * vCol.a;
  if (a <= 0.003) discard;
  float under = smoothstep(0.1, 0.9, -p.y + (n - 0.5) * 0.4);
  vec3 c = vCol.rgb * (0.75 + 0.5 * n);
  c += uLit * vMisc.y * under * 0.9;
  c = mix(c, uFogColor, fogF() * 0.6);
  gl_FragColor = vec4(c * a, a);
}
`,
  ring: /* glsl */ `
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float w = max(0.02, vMisc.y);
  float a = smoothstep(1.0 - w - 0.04, 1.0 - w, r) * (1.0 - smoothstep(0.96, 1.0, r));
  float ang = atan(p.x, -p.y) / 6.2831853 + 0.5;
  a *= step(ang, vMisc.z + 0.001);
  if (vMisc.x > 0.5) a *= step(fract(ang * vMisc.x), 0.6);
  a *= vCol.a;
  if (a <= 0.003) discard;
  gl_FragColor = vec4(vCol.rgb * a, a);
}
`,
};

const ITEM_SIZES = [3, 2, 4, 4] as const;

export interface BatchOptions {
  cap: number;
  facing: Facing;
  shape: Shape;
  additive: boolean;
  fog: FogUniforms;
  time: { value: number };
  /** Lit-underside colour for smoke. */
  lit?: { value: Color };
  renderOrder: number;
}

export class Batch {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly cap: number;
  count = 0;
  private readonly pos: Float32Array;
  private readonly size: Float32Array;
  private readonly col: Float32Array;
  private readonly misc: Float32Array;
  private readonly attrs: InstancedBufferAttribute[];
  private readonly base: PlaneGeometry;

  constructor(o: BatchOptions) {
    this.cap = o.cap;
    this.base = new PlaneGeometry(1, 1);
    const g = new InstancedBufferGeometry();
    g.index = this.base.index;
    g.setAttribute('position', this.base.getAttribute('position'));
    g.setAttribute('uv', this.base.getAttribute('uv'));
    this.pos = new Float32Array(o.cap * 3);
    this.size = new Float32Array(o.cap * 2);
    this.col = new Float32Array(o.cap * 4);
    this.misc = new Float32Array(o.cap * 4);
    const mk = (arr: Float32Array, n: number): InstancedBufferAttribute => {
      const a = new InstancedBufferAttribute(arr, n);
      a.setUsage(DynamicDrawUsage);
      return a;
    };
    this.attrs = [mk(this.pos, 3), mk(this.size, 2), mk(this.col, 4), mk(this.misc, 4)];
    g.setAttribute('iPos', this.attrs[0] as InstancedBufferAttribute);
    g.setAttribute('iSize', this.attrs[1] as InstancedBufferAttribute);
    g.setAttribute('iCol', this.attrs[2] as InstancedBufferAttribute);
    g.setAttribute('iMisc', this.attrs[3] as InstancedBufferAttribute);
    g.instanceCount = 0;
    const defines: Record<string, string> = {};
    if (o.facing === 'cyl') defines.FACING_CYL = '';
    if (o.facing === 'flat') defines.FACING_FLAT = '';
    const mat = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG_HEAD + FRAG_BODY[o.shape].replace(/\}\s*$/, '#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}\n'),
      defines,
      uniforms: {
        uTime: o.time,
        uFogColor: o.fog.uFogColor,
        uFogK: o.fog.uFogK,
        uFogMax: o.fog.uFogMax,
        uLit: o.lit ?? { value: new Color(0xff8a3d) },
      },
      transparent: true,
      depthWrite: false,
      blending: o.additive ? AdditiveBlending : NormalBlending,
      premultipliedAlpha: true,
    });
    this.mesh = new Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = o.renderOrder;
  }

  begin(): void {
    this.count = 0;
  }

  get full(): boolean {
    return this.count >= this.cap;
  }

  /** Add one instance. Colours are linear rgb. Returns false when the batch is full. */
  push(x: number, y: number, z: number, w: number, h: number, r: number, g: number, b: number, a: number, rot: number, m1: number, m2: number, seed: number): boolean {
    const i = this.count;
    if (i >= this.cap) return false;
    const p3 = i * 3;
    const p2 = i * 2;
    const p4 = i * 4;
    this.pos[p3] = x;
    this.pos[p3 + 1] = y;
    this.pos[p3 + 2] = z;
    this.size[p2] = w;
    this.size[p2 + 1] = h;
    this.col[p4] = r;
    this.col[p4 + 1] = g;
    this.col[p4 + 2] = b;
    this.col[p4 + 3] = a;
    this.misc[p4] = rot;
    this.misc[p4 + 1] = m1;
    this.misc[p4 + 2] = m2;
    this.misc[p4 + 3] = seed;
    this.count = i + 1;
    return true;
  }

  /** Push with a Color (linear). */
  pushC(x: number, y: number, z: number, w: number, h: number, c: Color, a: number, rot: number, m1: number, m2: number, seed: number): boolean {
    return this.push(x, y, z, w, h, c.r, c.g, c.b, a, rot, m1, m2, seed);
  }

  end(): void {
    const n = this.count;
    this.mesh.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n === 0) return;
    for (let k = 0; k < this.attrs.length; k++) {
      const a = this.attrs[k] as InstancedBufferAttribute;
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * (ITEM_SIZES[k] ?? 1));
      a.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.base.dispose();
    this.mesh.material.dispose();
  }
}

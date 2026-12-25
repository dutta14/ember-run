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
import { FIRE_ART } from '../../config/art/fire';
import { FIRE_FX } from '../../config/view';
import { FLAME2_RAMP_GLSL, FLAME_BLUE_GLSL, FLAME_RAMP_GLSL } from './flame';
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
 *  - flame: rotation = kind (0 wildfire, 1 backburn), a = intensity 0..1, b = HDR gain; rgb tints the ramp
 *  - soft: a = HDR gain
 *  - smoke: a = underside glow 0..1
 *  - ring: a = ring width (fraction of radius), b = sweep 0..1 (1 = full circle), rotation = dash count (0 = solid)
 */
type Facing = 'cyl' | 'sph' | 'flat';
type Shape = 'flame' | 'soft' | 'smoke' | 'ring';

/**
 * M4.5 T: flame-card mode packed into the last item float (`vMisc.w`) as
 * `seed + CARD_MODE_STRIDE × mode`; seeds must stay in [0, CARD_SEED_RANGE).
 * Shared by fire.ts (encode) and the flame/smoke shaders (decode).
 */
export const FLAME_CARD_MODE = { tongue: 0, aloft: 1, sheet: 2, crown: 3 } as const;
export type FlameCardMode = (typeof FLAME_CARD_MODE)[keyof typeof FLAME_CARD_MODE];
const CARD_MODE_STRIDE = 100;
const CARD_SEED_RANGE = 50;
export const encodeCardSeed = (seed: number, mode: FlameCardMode): number => seed + CARD_MODE_STRIDE * mode;
const glf = (v: number): string => v.toFixed(1);
const SB = FIRE_FX.SHEET_BASE;
const CT = FIRE_ART.CROWN_TONGUE;

const VERT = /* glsl */ `
attribute vec3 iPos;
attribute vec2 iSize;
attribute vec4 iCol;
attribute vec4 iMisc;
varying vec2 vUv;
varying vec4 vCol;
varying vec4 vMisc;
varying float vDepth;
varying vec2 vSize;
void main() {
  vUv = uv;
  vSize = iSize;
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
uniform vec3 uSky;
uniform float uRoll;
uniform float uWind;
uniform float uOct;
uniform float uTear;
uniform float uFrozen;
uniform float uCoreK;
uniform float uFlick;
varying vec2 vSize;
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
${FLAME_RAMP_GLSL}
${FLAME2_RAMP_GLSL}
${FLAME_BLUE_GLSL}
float fogF() { return min(uFogMax, 1.0 - exp(-uFogK * vDepth)); }
`;

const FRAG_BODY: Record<Shape, string> = {
  flame: /* glsl */ `
float flameNoise(vec2 p) {
  if (uOct < 1.5) return erNoise(p);
  if (uOct < 2.5) return (0.5 * erNoise(p) + 0.25 * erNoise(p * 2.03 + 17.0)) / 0.75;
  return erFbm(p);
}
void main() {
  // §D.2: domain-warped, scrolling noise tongues in metres; T drives the §D.1 ramp.
  // Canopy cards float mid-crown: seed is offset by +100 so their base tapers and fades (no flat cap).
  // M4.5: seed + CARD_MODE_STRIDE × mode (FLAME_CARD_MODE in batch.ts).
  float mode = floor(vMisc.w / ${glf(CARD_MODE_STRIDE)} + 0.001);
  float sheet = step(${glf(FLAME_CARD_MODE.sheet - 0.5)}, mode) * step(mode, ${glf(FLAME_CARD_MODE.sheet + 0.5)});
  float crownT = step(${glf(FLAME_CARD_MODE.crown - 0.5)}, mode);
  float aloft = step(${glf(FLAME_CARD_MODE.aloft - 0.5)}, mode) * (1.0 - sheet);
  float seed = mod(vMisc.w, ${glf(CARD_SEED_RANGE)});
  float back = step(0.5, vMisc.x);
  float I = vMisc.y;
  float Hm = max(0.2, vSize.y);
  float wm = max(0.2, vSize.x);
  vec2 uv = vec2(vUv.x * 2.0 - 1.0, vUv.y);
  float t = uFrozen > 0.5 ? seed * 3.1 : uTime;
  float Vs = mix(2.2, 1.4, back);
  vec2 T2 = mix(vec2(1.8, 1.1), vec2(1.2, 0.8), back);
  float Wk = mix(0.22, 0.12, back);
  vec2 q = vec2(uv.x * wm * 0.5, uv.y * Hm);
  vec2 warp = vec2(erNoise(q * 0.9 + vec2(seed, -t * Vs * 0.6)), erNoise(q * 0.9 + vec2(seed + 7.0, -t * Vs * 0.6))) - 0.5;
  vec2 q2 = q + warp * Wk * 4.0;
  float f = flameNoise(q2 * T2 + vec2(seed, -t * Vs));
  float prof = pow(max(0.0, 1.0 - uv.y), 0.7) * (1.0 + 0.25 * sin(3.14159 * min(uv.y * 2.0, 1.0)));
  float dir = uWind >= 0.0 ? 1.0 : -1.0;
  float lean = back > 0.5 ? uv.y * 0.35 * dir : uv.y * uv.y * uWind * 0.06;
  prof *= mix(1.0, 0.35 + 0.65 * smoothstep(0.0, 0.45, uv.y), aloft * (1.0 - crownT));
  float edge = prof - abs(uv.x + lean);
  float tongue = smoothstep(0.0, 0.25, edge + (f - 0.5) * 0.55 - uv.y * 0.35);
  if (sheet + crownT > 0.5) {
    // F1/F2: a noise-eroded body whose top breaks into several merged tongues; two fbm octaves
    // scroll up at the FLAME2 rise speed so the fire licks upward instead of pulsing in place.
    float rise = ${FIRE_ART.FLAME2.rise.toFixed(2)};
    float wl = crownT * pow(uv.y, 1.5) * ${FIRE_ART.FLAME2.lean.toFixed(2)} * clamp(uWind * 0.25, -1.0, 1.0);
    float xs = uv.x - wl;
    float f2 = 0.65 * flameNoise(q2 * vec2(1.6, 0.9) + vec2(seed * 1.7, -t * rise)) + 0.35 * erNoise(q2 * vec2(3.4, 2.0) + vec2(seed, -t * rise * 1.6));
    float tops = mix(0.22, 0.45, crownT) + mix(0.78, 0.55, crownT) * smoothstep(0.15, 0.9, erNoise(vec2(q.x * mix(2.4, 1.3, crownT) + seed * 3.0, t * 0.35)));
    float sideW = mix(0.82, 0.6, crownT) * pow(max(0.0, 1.0 - uv.y), mix(0.5, ${CT.taper.toFixed(2)}, crownT));
    // T-fix2: crown bodies bulge low, then split into 2–3 licking tongues (no flat-topped pillar).
    float lick = crownT * (0.5 + 0.5 * sin(xs * ${CT.lickFreq.toFixed(2)} + seed * 4.0 + erNoise(vec2(seed, t * 0.5)) * 3.0));
    float body = min(tops * (1.0 + 0.1 * I) - uv.y - crownT * ${CT.notch.toFixed(2)} * (1.0 - lick) * smoothstep(0.3, 0.75, uv.y), sideW - abs(xs));
    tongue = smoothstep(0.0, 0.16, body + (f2 - 0.5) * mix(0.7, 0.9, crownT));
    tongue *= mix(1.0, smoothstep(0.0, 0.22, uv.y), crownT);
  }
  float tear = uTear * (1.0 - back) * step(0.62, uv.y) * smoothstep(0.55, 0.75, f) * 0.6;
  float shape = clamp(tongue - tear, 0.0, 1.0);
  // M96-3: ground-rooted bases (sheets and shrub tongues) are eroded per card (one static noise tap,
  // no time term: the base never swims or reads as a ruler line). Aloft/crown cards keep their taper.
  float nb = erNoise(vec2(uv.x * ${SB.noiseFreq.toFixed(2)} + seed * 17.0, seed * 3.1));
  float base = smoothstep(0.0, ${SB.band.toFixed(2)}, uv.y - 0.02 + ${SB.erode.toFixed(2)} * (2.0 * nb - 1.0));
  shape *= mix(base, smoothstep(0.0, 0.3, uv.y), aloft);
  if (shape <= 0.003) discard;
  float T = clamp(shape * (1.05 - uv.y) * (1.0 - 0.45 * abs(uv.x)) * (0.7 + 0.35 * I), 0.0, 1.0);
  vec4 ramp = back > 0.5 ? backRamp(T) : wildRamp(T);
  vec3 c = ramp.rgb;
  if (back < 0.5 && sheet + crownT > 0.5) {
    float Tr = clamp(shape * (1.1 - uv.y) * (1.0 - 0.3 * abs(uv.x)) * (0.75 + 0.3 * I), 0.0, 1.0);
    c = flame2Ramp(Tr).rgb;
    ramp.a = max(ramp.a, 0.55 + 0.45 * Tr);
    T = Tr;
  }
  if (back > 0.5 && uv.y < 0.1 && T > 0.5) c = mix(c, FLAME_BLUE, 0.55 * (1.0 - uv.y / 0.1));
  float hdr = back > 0.5 ? 1.0 + 0.2 * T : 1.0 + 0.6 * T * T * uCoreK;
  float fl = uFlick > 0.5
    ? (back > 0.5 ? 0.92 + 0.08 * erNoise(vec2(uTime * 5.0 + seed, seed)) : 0.88 + 0.12 * erNoise(vec2(uTime * 9.0 + seed, seed)))
    : 0.95 + 0.05 * erNoise(vec2(uTime * 2.0 + seed, seed));
  c = c * vCol.rgb * hdr * fl * vMisc.z;
  // Hue-preserving clamp: scale the whole colour down so no channel clips (yellow core, never white).
  c *= min(1.0, 1.3 / max(max(c.r, c.g), max(c.b, 1e-3)));
  float a = clamp(ramp.a * shape * 1.3, 0.0, 1.0) * vCol.a;
  c *= 1.0 - fogF() * 0.6;
  // Premultiplied: bodies occlude, hot cores add (wildfire only).
  gl_FragColor = vec4(c * a, a * (1.0 - 0.15 * T * (1.0 - back)));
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
  // Canopy cards float mid-crown: seed is offset by +100 so their base tapers and fades (no flat cap).
  float aloft = step(${glf(CARD_SEED_RANGE)}, vMisc.w);
  float seed = mod(vMisc.w, ${glf(CARD_SEED_RANGE)});
  float t = uFrozen > 0.5 ? 0.0 : uTime;
  float n = erFbm(p * 1.6 + vec2(seed * 11.0, seed * 5.0 - t * 0.08));
  // M3.7 B: vMisc.z = volume 0..1. Volume puffs roll (their noise domain turns slowly), get
  // cauliflower lobes, and are lit two-tone: sky-lit tops, fire-lit undersides, shaded cores.
  float v = vMisc.z;
  float ang = t * uRoll * (seed < 25.0 ? -1.0 : 1.0) + seed;
  vec2 q = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * p;
  float lobe = erFbm(q * 2.3 + seed * 3.7);
  float r = length(p) + (n - 0.5) * mix(0.55, 0.4, v) + (lobe - 0.5) * 0.45 * v;
  float a = (1.0 - smoothstep(mix(0.35, 0.55, v), 1.0, r)) * vCol.a;
  if (a <= 0.003) discard;
  float under = smoothstep(0.1, 0.9, -p.y + (n - 0.5) * 0.4);
  vec3 c = vCol.rgb * (0.75 + 0.5 * n);
  float up = clamp(0.5 + 0.6 * p.y + 0.7 * (lobe - 0.5) + 0.3 * (1.0 - r), 0.0, 1.0);
  vec3 vol = mix(vCol.rgb * 0.62, mix(vCol.rgb, uSky, 0.6), smoothstep(0.35, 0.95, up));
  vol *= 0.85 + 0.3 * lobe;
  c = mix(c, vol, v);
  c += uLit * vMisc.y * under * mix(0.9, 1.25, v) * (1.0 - 0.5 * v * up);
  c = mix(c, uFogColor, fogF() * mix(0.6, 0.45, v));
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

interface BatchOptions {
  cap: number;
  facing: Facing;
  shape: Shape;
  additive: boolean;
  fog: FogUniforms;
  time: { value: number };
  /** Lit-underside colour for smoke. */
  lit?: { value: Color };
  /** M3.7 B smoke volumes: sky-lit top colour and per-puff roll rate (rad/s). */
  sky?: { value: Color };
  roll?: { value: number };
  /** Flame switches shared across flame batches (§D.2, §F.1, §H). */
  fx?: FlameFx;
  renderOrder: number;
}

export interface FlameFx {
  uWind: { value: number };
  /** Noise octaves 1..3 (tier). */
  uOct: { value: number };
  /** Detached tongues (High). */
  uTear: { value: number };
  /** Reduced motion: the turbulence is frozen per card. */
  uFrozen: { value: number };
  /** Reduced flash: core HDR × 0.7 and a gentle ≤ 2 Hz flicker. */
  uCoreK: { value: number };
  uFlick: { value: number };
}

export function createFlameFx(): FlameFx {
  return { uWind: { value: 1 }, uOct: { value: 3 }, uTear: { value: 1 }, uFrozen: { value: 0 }, uCoreK: { value: 1 }, uFlick: { value: 1 } };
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
        uSky: o.sky ?? { value: new Color(0xb8b4ae) },
        uRoll: o.roll ?? { value: 0 },
        ...(o.fx ?? createFlameFx()),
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

import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, ShaderMaterial, Vector3 } from 'three';
import { ART } from '../../config';
import { halfWidthAt, h01, type Frame } from './frame';
import { LUMA_GLSL } from './colorMath';
import { NOISE_GLSL } from './materials';

export type RidgeDef = (typeof ART.RIDGES)[number];

/**
 * The camera here is a 30° side-on view, so the spec's "height above trend" (§C.1, written
 * for a wider frame) is scaled to keep the far range inside the sky band; `BASE` lifts each
 * layer like M2's parallax rows did. Far → near (R4, R3, R2, R1).
 */
const H_SCALE = [0.26, 0.28, 0.34, 0.42] as const;
const BASE = [2, 0, 0, 0] as const;
/** Max columns per strip (the step coarsens past it). */
const COLS = 160;
const ROWS = 6;
const SAW_CAP = 220;

function vnoise(x: number, seed: number): number {
  const i = Math.floor(x);
  const t = x - i;
  const a = h01(i, seed);
  const b = h01(i + 1, seed);
  const s = t * t * (3 - 2 * t);
  return a + (b - a) * s;
}

function fbm(x: number, seed: number, oct: number, gain: number, lac: number): number {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let f = 1;
  for (let o = 0; o < oct; o++) {
    sum += amp * vnoise(x * f, seed + o * 131);
    norm += amp;
    amp *= gain;
    f *= lac;
  }
  return sum / norm;
}

/**
 * Crest height (m above the layer trend, unscaled) of a ridge at world x: §C.1 noise kinds.
 * Pure and deterministic for (def, x, seed); in [hMin, hMax].
 */
export function ridgeHeight(def: RidgeDef, x: number, seed: number): number {
  const u = x / def.lambda;
  const s = seed * 7 + Math.round(def.z);
  let k: number;
  const ridged = (v: number): number => {
    const r = 1 - Math.abs(2 * v - 1);
    return r * r;
  };
  switch (def.kind) {
    case 'ridged':
      k = ridged(fbm(u, s, def.oct, def.gain, def.lac));
      break;
    case 'mixed':
      k = 0.6 * ridged(fbm(u, s, def.oct, def.gain, def.lac)) + 0.4 * fbm(u * 1.3, s + 50, def.oct, def.gain, def.lac);
      break;
    case 'warped': {
      const w = 0.35 * (fbm(u * 0.5, s + 90, 2, 0.5, 2) - 0.5) * 2;
      k = fbm(u + w, s, def.oct, def.gain, def.lac);
      break;
    }
    default: {
      const v = fbm(u, s, def.oct, def.gain, def.lac);
      k = v + 0.08 * Math.sin(v * 9);
      break;
    }
  }
  k = Math.min(1, Math.max(0, (k - 0.15) / 0.7));
  return def.hMin + (def.hMax - def.hMin) * k;
}

const VERT = /* glsl */ `
attribute vec2 aInfo; // crestK, ao
attribute float aKind; // 0 ground, 1 canopy impostor
attribute vec4 aImp; // M4.5 W5: impostor (u, v, seed, -) / ridge (-, -, -, crest y)
varying vec3 vW;
varying vec4 vImp;
varying float vLy;
varying vec2 vInfo;
varying float vKind;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vInfo = aInfo;
  vKind = aKind;
  vImp = aImp;
  vLy = position.y;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const FRAG = /* glsl */ `
uniform vec3 uFlat;
uniform vec3 uRock;
uniform vec3 uCrest;
uniform vec3 uNearCol;
uniform float uN;
uniform float uShade;
uniform float uDesat;
uniform float uTint;
uniform vec3 uFogCol;
uniform vec3 uAerial;
uniform vec3 uInscat;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uHemiSky;
uniform vec3 uHemiGround;
uniform float uFrontX;
uniform float uGlow;
uniform float uMist;
uniform float uBaseY;
uniform float uBand;
uniform vec3 uImpAerial;
varying vec3 vW;
varying vec2 vInfo;
varying float vKind;
varying vec4 vImp;
varying float vLy;
${NOISE_GLSL}
${LUMA_GLSL}
// M4.5 W5: spruce silhouette in a triangle's (u, v): whorl-edged, 4 variants (spire, fir, broken, snag).
bool erImpKeep(vec3 q) {
  float u = q.x - 0.5;
  float v = q.y;
  float sd = q.z;
  float var = floor(sd * 4.0);
  float whorls = mix(7.0, 10.0, fract(sd * 7.3));
  float wf = fract(v * whorls + sd * 3.0);
  float taper = pow(max(1.0 - v, 0.0), var == 1.0 ? 0.8 : 1.0);
  float hw = 0.46 * taper * (0.62 + 0.38 * wf);
  if (var == 0.0) hw *= 0.8;
  if (var == 2.0 && v > 0.78) hw = (v < 0.86 && abs(u) < 0.03) ? 0.03 : 0.0;
  if (var == 3.0) hw = taper * (0.14 + 0.08 * step(0.6, wf) * step(0.3, v));
  hw += (erNoise(vec2(v * 40.0, sd * 91.0)) - 0.5) * 0.06 * taper;
  return abs(u) < max(hw, 0.012 * step(v, 0.97));
}
void main() {
  if (vKind > 0.5 && !erImpKeep(vImp.xyz)) discard;
  // Tree-tip top band: the crest row is lifted by uBand; above the true crest keep only spruce tips.
  float tipT = (vLy - vImp.w) / max(uBand, 0.01);
  if (vKind < 0.5 && uBand > 0.0 && tipT > 0.0) {
    float sp = max(1.6, uBand * 0.9);
    float cx = vW.x / sp;
    float cell = floor(cx);
    float fx = fract(cx) - 0.5;
    float th = (0.2 + 0.8 * pow(erHash(vec2(cell, 7.1)), 0.7)) * (0.15 + 0.85 * smoothstep(0.25, 0.65, erNoise(vec2(vW.x * 0.045, 1.3))));
    float tw = th * (1.0 - tipT / th) * (0.7 + 0.3 * fract(tipT * 5.0 + erHash(vec2(cell, 3.3))));
    if (abs(fx) > 0.5 * tw) discard;
  }
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
  if (N.z < 0.0) N = -N;
  float slope = 1.0 - N.y;
  float rock = smoothstep(0.35, 0.55, slope + (erNoise(vW.xy * 0.05) - 0.5) * 0.15) * (1.0 - vKind);
  vec3 flatC = mix(uFlat, uNearCol, 0.6 * uN);
  vec3 crestC = mix(uCrest, uNearCol, 0.6 * uN);
  vec3 alb = mix(flatC, uRock, rock);
  alb = mix(alb, crestC, smoothstep(0.85, 1.0, vInfo.x) * (1.0 - rock));
  // Forest texture on the slopes: darker tree clumps in a fine noise.
  alb *= mix(1.0, 0.82 + 0.18 * erNoise(vW.xy * vec2(0.35, 0.6)), (1.0 - rock) * (1.0 - vKind));
  // M4.5 W5: ±8% fbm value on the slopes; impostors are dark silhouettes in aerial-perspective value steps.
  alb *= 1.0 + 2.0 * ${ART.IMPOSTOR.valueStep.toFixed(2)} * (erFbm(vW.xy * vec2(0.018, 0.035)) - 0.5) * (1.0 - vKind);
  if (vKind > 0.5) {
    float row = floor(fract(vImp.z * 13.7) * 3.0);
    alb = flatC * (0.6 + 0.12 * fract(vImp.z * 5.1)) * mix(0.75, 1.0, vImp.y);
    alb = mix(alb, uImpAerial * 0.6, row * 0.5 * ${ART.IMPOSTOR.aerialK.toFixed(2)});
    alb *= ${ART.IMPOSTOR_CALM_L.toFixed(2)}; // M4.5 T-fix W5: far forest −25% L
  }
  alb *= vInfo.y;
  float ndl = dot(N, uSunDir);
  vec3 hemi = mix(uHemiGround, uHemiSky, 0.5 * N.y + 0.5);
  vec3 lit = alb * (hemi + uSunCol * max(ndl, 0.0));
  if (ndl < 0.0) lit *= uShade;
  float grey = luma(lit);
  lit = mix(lit, vec3(grey), uDesat);
  // Aerial perspective: calm layers recede toward a soft blue-grey (owner ref #1), fire moods toward smoke.
  vec3 haze = mix(uAerial, uFogCol + uInscat, uN);
  lit = mix(lit, haze, uTint);
  float fx = 1.0 - smoothstep(40.0, 80.0, abs(vW.x - uFrontX));
  lit += vec3(1.0, 0.144, 0.023) * 0.22 * uGlow * fx * clamp(N.x * -0.6 + 0.4, 0.0, 1.0) * (1.0 - uTint);
  float mist = uMist * exp(-max(0.0, vW.y - uBaseY) / 6.0);
  lit = mix(lit, mix(haze, uFogCol + uInscat, 0.5), clamp(mist, 0.0, 1.0));
  gl_FragColor = vec4(lit, 1.0);
}
`;

export interface RidgeLight {
  sunDir: Vector3;
  /** Sun and hemisphere radiance already divided by π (matches the Lambert scene). */
  sunCol: Color;
  hemiSky: Color;
  hemiGround: Color;
  fogCol: Color;
  inscat: Color;
}

interface Layer {
  def: RidgeDef;
  mesh: Mesh<BufferGeometry, ShaderMaterial>;
  x0: number;
  step: number;
  base: number;
  hs: number;
}

/** §C.1–C.3: four heightfield ridge strips (R4–R1) with slope shading and aerial perspective; R1 carries the canopy impostor. */
export class Ridges {
  readonly meshes: Mesh<BufferGeometry, ShaderMaterial>[] = [];
  private readonly layers: Layer[] = [];
  private seed = 1;
  private readonly nearCol = new Color(ART.RIDGE_NEAR);
  private readonly aerial = new Color(ART.RIDGE_AERIAL);
  private readonly impCalm = new Color(ART.IMPOSTOR.aerialCalm);
  private readonly impFire = new Color(ART.IMPOSTOR.aerialFire);

  constructor() {
    ART.RIDGES.forEach((def, i) => {
      const saw = i === ART.RIDGES.length - 1 ? SAW_CAP : 0;
      const nv = (COLS + 1) * ROWS + saw * 3;
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(nv * 3), 3).setUsage(DynamicDrawUsage));
      g.setAttribute('aInfo', new BufferAttribute(new Float32Array(nv * 2), 2).setUsage(DynamicDrawUsage));
      const kind = new Float32Array(nv);
      kind.fill(1, (COLS + 1) * ROWS);
      g.setAttribute('aKind', new BufferAttribute(kind, 1));
      g.setAttribute('aImp', new BufferAttribute(new Float32Array(nv * 4), 4).setUsage(DynamicDrawUsage));
      const idx = new Uint16Array(COLS * (ROWS - 1) * 6 + saw * 3);
      let p = 0;
      for (let c = 0; c < COLS; c++) {
        for (let r = 0; r < ROWS - 1; r++) {
          const a = c * ROWS + r;
          const b = (c + 1) * ROWS + r;
          idx.set([a, b, a + 1, a + 1, b, b + 1], p);
          p += 6;
        }
      }
      for (let k = 0; k < saw * 3; k++) idx[p++] = (COLS + 1) * ROWS + k;
      g.setIndex(new BufferAttribute(idx, 1));
      const u = {
        uFlat: { value: new Color(def.flat) },
        uRock: { value: new Color(def.rock) },
        uCrest: { value: new Color(def.crest) },
        uNearCol: { value: this.nearCol },
        uN: { value: 0 },
        uShade: { value: def.shade },
        uDesat: { value: def.desat[0] },
        uTint: { value: def.tint[0] },
        uFogCol: { value: new Color() },
        uAerial: { value: this.aerial },
        uInscat: { value: new Color() },
        uSunDir: { value: new Vector3(0, 1, 0) },
        uSunCol: { value: new Color() },
        uHemiSky: { value: new Color() },
        uHemiGround: { value: new Color() },
        uFrontX: { value: -1e6 },
        uGlow: { value: 0 },
        uMist: { value: 0 },
        uBaseY: { value: 0 },
        uBand: { value: ART.IMPOSTOR.tipBand * Math.abs(def.z) },
        uImpAerial: { value: new Color(ART.IMPOSTOR.aerialCalm) },
      };
      const mat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, side: DoubleSide });
      const mesh = new Mesh(g, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = -900 + i;
      mesh.name = `ridge-${i}`;
      this.meshes.push(mesh);
      this.layers.push({ def, mesh, x0: Number.NaN, step: def.dx, base: BASE[i] ?? 0, hs: H_SCALE[i] ?? 0.5 });
    });
  }

  setSeed(seed: number): void {
    this.seed = seed >>> 0;
    for (const l of this.layers) l.x0 = Number.NaN;
  }

  update(f: Frame, light: RidgeLight): void {
    const n = f.n;
    const count = f.art.ridges;
    const glow = f.art.translucency > 0 ? n : 0;
    for (let i = 0; i < this.layers.length; i++) {
      const l = this.layers[i];
      if (!l) continue;
      // Low drops the far range (R4).
      const on = i >= this.layers.length - count;
      l.mesh.visible = on;
      if (!on) continue;
      const half = halfWidthAt(f, l.def.z, 1.3);
      let step = l.def.dx;
      while ((half * 2) / step > COLS - 2) step *= 2;
      const x0 = Math.floor((f.camX - half) / step) * step;
      if (x0 !== l.x0 || step !== l.step) {
        l.x0 = x0;
        l.step = step;
        this.build(l, i === this.layers.length - 1);
      }
      const baseY = f.camY * 0.9 + l.base;
      l.mesh.position.y = baseY;
      const u = l.mesh.material.uniforms;
      u.uN!.value = n;
      u.uDesat!.value = l.def.desat[0] + (l.def.desat[1] - l.def.desat[0]) * n;
      u.uTint!.value = l.def.tint[0] + (l.def.tint[1] - l.def.tint[0]) * n;
      (u.uFogCol!.value as Color).copy(light.fogCol);
      (u.uInscat!.value as Color).copy(light.inscat);
      (u.uSunDir!.value as Vector3).copy(light.sunDir);
      (u.uSunCol!.value as Color).copy(light.sunCol);
      (u.uHemiSky!.value as Color).copy(light.hemiSky);
      (u.uHemiGround!.value as Color).copy(light.hemiGround);
      u.uFrontX!.value = f.frontX ?? -1e6;
      u.uGlow!.value = glow;
      u.uMist!.value = f.art.mist && i >= 2 ? 0.1 * (1 - n) : 0;
      u.uBaseY!.value = baseY - 4;
      (u.uImpAerial!.value as Color).copy(this.impCalm).lerp(this.impFire, n);
    }
  }

  private build(l: Layer, saw: boolean): void {
    const g = l.mesh.geometry;
    const P = (g.getAttribute('position') as BufferAttribute).array as Float32Array;
    const I = (g.getAttribute('aInfo') as BufferAttribute).array as Float32Array;
    const Q = (g.getAttribute('aImp') as BufferAttribute).array as Float32Array;
    const band = ART.IMPOSTOR.tipBand * Math.abs(l.def.z);
    const d = l.def;
    const D = 0.12 * Math.abs(d.z);
    const hs = l.hs;
    const crest = (x: number): number => ridgeHeight(d, x, this.seed) * hs;
    // Rows: front edge (skirt), 25% toward the crest, crest, crest + 6%, back slope, back base.
    const zr = [d.z + 0.5 * D, d.z + 0.25 * D, d.z, d.z - 0.06 * D, d.z - 0.3 * D, d.z - 0.5 * D];
    for (let c = 0; c <= COLS; c++) {
      const x = l.x0 + c * l.step;
      const h = crest(x);
      const curv = crest(x - l.step) + crest(x + l.step) - 2 * h;
      const ao = 1 - 0.28 * Math.min(1, Math.max(0, (curv / Math.max(1, l.step)) * 4));
      // The front slope is shaped by a lower-frequency noise so spurs come forward.
      const spur = 0.35 + 0.25 * vnoise(x / (d.lambda * 0.3), this.seed + 11);
      const ys = [-160, h * spur, h + band, h * 0.97 + band, h * 0.55, -40];
      const ck = [0, 0.4, 1, 1, 0.5, 0];
      for (let r = 0; r < ROWS; r++) {
        const v = c * ROWS + r;
        P[v * 3] = x;
        P[v * 3 + 1] = ys[r] ?? 0;
        P[v * 3 + 2] = zr[r] ?? d.z;
        I[v * 2] = ck[r] ?? 0;
        I[v * 2 + 1] = r === 1 ? ao * 0.92 : ao;
        Q[v * 4 + 3] = r === 3 ? h * 0.97 : h;
      }
    }
    if (saw) {
      // §B.8 canopy impostor (owner art feedback: no uniform comb): clumped, overlapping spruce
      // spires with fbm-jittered heights and widths, open clearings between clumps (same draw).
      const base = (COLS + 1) * ROWS;
      const zc = d.z + 0.03 * D;
      let x = l.x0;
      let k = 0;
      const end = l.x0 + COLS * l.step;
      while (k < SAW_CAP && x < end) {
        const j = Math.floor(x * 4);
        const clump = fbm(x / 38, this.seed + 41, 3, 0.5, 2);
        if (clump < 0.42) {
          x += 2 + 4 * h01(j, this.seed + 47);
          continue;
        }
        const dense = Math.min(1, (clump - 0.42) / 0.3);
        const w = (1.4 + 1.8 * h01(j, this.seed + 23)) * (0.8 + 0.4 * dense);
        const th = (5 + 12 * h01(j, this.seed + 29) * (0.5 + 0.5 * dense)) * hs;
        const hx = crest(x + w * 0.5) - 3;
        const v = (base + k * 3) * 3;
        const lean = (h01(j, this.seed + 31) - 0.5) * w * 0.3;
        // The triangle is an envelope: the fragment cuts a whorl-edged spruce silhouette inside it.
        const ww = w * 1.6;
        const x0 = x + w * 0.5 - ww * 0.5;
        P.set([x0, hx, zc, x0 + ww, hx, zc, x + w * 0.5 + lean, hx + 3 + th * 1.15, zc], v);
        const sd = h01(j, this.seed + 53);
        Q.set([0, 0, sd, 1e6, 1, 0, sd, 1e6, 0.5, 1, sd, 1e6], (base + k * 3) * 4);
        I.set([1, 0.8, 1, 0.8, 1, 0.95 + 0.1 * h01(j, this.seed + 37)], (base + k * 3) * 2);
        x += w * (0.35 + 0.5 * h01(j, this.seed + 43)) * (1.3 - 0.6 * dense);
        k++;
      }
      for (let j = k * 3; j < SAW_CAP * 3; j++) {
        const v = (base + j) * 3;
        P[v] = P[v + 1] = P[v + 2] = 0;
      }
      g.setDrawRange(0, COLS * (ROWS - 1) * 6 + k * 3);
    }
    (g.getAttribute('position') as BufferAttribute).needsUpdate = true;
    (g.getAttribute('aInfo') as BufferAttribute).needsUpdate = true;
    (g.getAttribute('aImp') as BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    for (const m of this.meshes) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}

import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Mesh, ShaderMaterial, Vector2 } from 'three';
import { ART } from '../../../config';
import { REFUGE_RULES } from '../../../sim/refugeKinds';
import { LUMA_GLSL, smoothstep } from '../colorMath';
import type { Frame } from '../frame';
import { NOISE_GLSL, type FogUniforms } from '../materials';
import { floorOffset, glf, meander, type HeightSource, type StreamSpan } from './shared';

// ── M4.5 W1 streams: depth-coloured water, Fresnel sky + fire reflection, flow normals, foam ──
const W = ART.WATER;
const G = W.glint;
const FO = ART.WATER_FOAM;

/** W1 water colour weight by distance from the waterline (m): 0 = shallow at the bank … 1 = deep (mirrors WATER_FRAG). */
export function waterDepthK(distM: number, deepM: number = ART.WATER.deepM): number {
  return smoothstep(0, deepM, distM);
}
const C_W_SHALLOW = new Color(ART.WATER.shallow);
const C_W_DEEP = new Color(ART.WATER.deep);
/** W1 body colour (linear) at `distM` from the waterline, before reflections. */
export function waterBodyColor(distM: number, out: Color = new Color()): Color {
  return out.copy(C_W_SHALLOW).lerp(C_W_DEEP, waterDepthK(distM));
}
/**
 * Off-lane weight (0..1) of a stream bank at sim x: 1 on the bank top, easing (smoothstep) to 0
 * `bankEaseM` m outward, and 0 on the run lane so actors (on the sim height) never float.
 */
export function bankWeight(sx: number, z: number, streams: readonly StreamSpan[]): number {
  const lane = smoothstep(W.bankLaneZ[0], W.bankLaneZ[1], Math.abs(z));
  if (lane <= 0) return 0;
  let k = 0;
  for (const d of streams) {
    const out = sx < (d.x0 + d.x1) / 2 ? d.x0 - 1 - sx : sx - d.x1;
    k = Math.max(k, 1 - smoothstep(0, W.bankEaseM, out));
  }
  return k * lane;
}

/**
 * M4.5 W1 render-only bank: lowers the ground toward the local water surface around each stream bank
 * top, continuous in sim x (no per-row aliasing notches), fading out `bankEaseM` m outward and off the
 * run lane, so actors (which stand on the sim height) never float above the drawn bank.
 */
export function easeBank(y: number, sx: number, z: number, off: number, streams: readonly StreamSpan[]): number {
  for (const d of streams) {
    const wy = d.waterY + off;
    if (y <= wy) continue;
    const k = bankWeight(sx, z, [d]);
    if (k > 0) return y - (y - wy) * ART.WATER.bankEase * k;
  }
  return y;
}

/**
 * Where a stream's water plane meets its banks (sim x): the bank columns slope linearly from the
 * dry neighbour's height to the bed, so the waterline is where that slope crosses `waterY`.
 */
export function streamWaterline(t: HeightSource, x0: number, x1: number, bedY: number, waterY: number): [number, number] {
  const hl = t.heightAt(x0 - 1);
  const hr = t.heightAt(x1);
  const xl = hl > waterY ? x0 - 1 + (hl - waterY) / Math.max(1e-3, hl - bedY) : x0 - 1;
  const xr = hr > waterY ? x1 - 1 + (waterY - bedY) / Math.max(1e-3, hr - bedY) : x1;
  return [xl, xr];
}

const WATER_VERT = /* glsl */ `
attribute float aFail;
attribute float aBank;
varying vec3 vW;
varying float vFail;
varying float vBank;
varying float vDepth;
void main() {
  vFail = aFail;
  vBank = aBank;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vDepth = max(0.0, -w.z - 2.0);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const WATER_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uShallow;
uniform vec3 uDeep;
uniform float uDeepM;
uniform vec3 uRefl;
uniform vec3 uReflFire;
uniform vec3 uReflCalm;
uniform float uCalm;
uniform vec3 uFoam;
uniform vec3 uMud;
uniform float uFireX;
uniform float uFireK;
uniform vec2 uFlow;
uniform float uFresMax;
uniform float uFireMax;
uniform vec2 uFail;
uniform float uLight;
uniform vec3 uFogColor;
uniform float uFogK;
uniform float uFogMax;
varying vec3 vW;
varying float vFail;
varying float vBank;
varying float vDepth;
${NOISE_GLSL}
${LUMA_GLSL}
// Flow-normal slope: the gradient of an anisotropic fbm (stretched along the flow, +z) scrolled at 'speed' m/s.
vec2 erFlowSlope(vec2 p, vec2 sc, float speed) {
  vec2 q = vec2(p.x * sc.x, (p.y - uTime * speed) * sc.y);
  float h = erFbm(q);
  return vec2(erFbm(q + vec2(0.18, 0.0)) - h, erFbm(q + vec2(0.0, 0.18)) - h) / 0.18;
}
void main() {
  vec2 p = vW.xz;
  // Two scrolling procedural normal layers (big slow swells + fine fast ripples) along the flow.
  vec2 s1 = erFlowSlope(p, vec2(1.1, 0.45), uFlow.x);
  // Fine ripples: one noise octave is enough at this scale (6 fewer noise taps per pixel).
  vec2 q2 = vec2((p.x + 13.0) * 3.4, (p.y + 13.0 - uTime * uFlow.y) * 1.5);
  float h2 = erNoise(q2);
  vec2 s2 = vec2(erNoise(q2 + vec2(0.18, 0.0)) - h2, erNoise(q2 + vec2(0.0, 0.18)) - h2) / 0.18;
  vec2 sl = s1 * 0.09 + s2 * 0.045;
  vec3 nrm = normalize(vec3(-sl.x, 1.0, -sl.y));
  vec3 viewDir = normalize(cameraPosition - vW);
  float fres = 0.02 + 0.98 * pow(1.0 - clamp(dot(nrm, viewDir), 0.0, 1.0), 5.0);
  // Body colour by distance from the waterline (waterBodyColor), darker under the swells.
  vec3 body = mix(uShallow, uDeep, smoothstep(0.0, uDeepM, vBank));
  body *= 0.92 + 0.16 * clamp(0.5 + s1.x * 0.12, 0.0, 1.0);
  // Fresnel sky reflection, broken by the ripples; fire reflection is a vertical, rippled streak near the front.
  float rip = erNoise(vec2(p.x * 2.2 + sl.x * 3.0, p.y * 0.35 - uTime * uFlow.x * 0.35));
  vec3 refl = uRefl * (0.82 + 0.3 * rip);
  float fk = uFireK * exp(-abs(vW.x - uFireX) / 12.0);
  // W fix2: a broken streak (sparse), not a full-coverage orange wash.
  // W fix3: fbm with a soft threshold (organic ripple glints), not hard-edged value-noise blobs at 2x, so it reads as a streaked reflection, not blobs at 2x.
  float fstreak = ${glf(G.k)} * smoothstep(${glf(G.lo)}, ${glf(G.hi)}, erFbm(vec2(vW.x * ${glf(G.scale[0])} + sl.x * 2.0, vW.z * ${glf(G.scale[1])})));
  refl = mix(refl, uReflCalm, uCalm * 0.6);
  // W fix2: in fire the red sky is reflected desaturated, so the teal body holds; only the fire streak reads warm.
  refl = mix(vec3(luma(refl)), refl, ${glf(W.fireSkySat)} + ${glf(1 - W.fireSkySat)} * uCalm);
  // M96-7: far water on the back slope is seen at grazing angles; damp its sky mirror so it never outshines the slope.
  float backK = smoothstep(${glf(FO.backZ[0])}, ${glf(FO.backZ[1])}, -vW.z);
  vec3 c = mix(body, refl, clamp(fres * 1.25 * mix(1.0, ${glf(FO.backFres)}, backK), 0.0, uFresMax));
  // Fire light on the water: an additive, ripple-broken streak (reads even at low Fresnel; added after fog).
  vec3 fireRefl = min(uReflFire * fk * fstreak * (0.4 + 1.2 * fres), vec3(uFireMax)) * ${glf(G.fireK)};
  // Sun/fire glints on the ripple crests.
  float glint = smoothstep(0.8, 0.95, erNoise(vec2(p.x * 3.1 + sl.x * 5.0, p.y * 0.8 - uTime * uFlow.y * 2.0)));
  // M96-7: glints are lit like the foam and halve by n = 1.
  c += mix(uFoam * uLight, uReflFire, clamp(fk * 2.5, 0.0, 1.0)) * glint * (0.12 + 0.3 * fres) * mix(${glf(FO.glintFire)}, 1.0, uCalm) * mix(1.0, ${glf(FO.backDim)}, backK);
  // Foam: a broken line where the water laps the bank, plus a few drifting flecks.
  float fn = erNoise(vec2(p.x * 7.0, (p.y - uTime * uFlow.x) * 2.2));
  float foamEdge = (1.0 - smoothstep(0.02, 0.2, vBank + (fn - 0.5) * 0.14)) * smoothstep(0.35, 0.6, fn);
  float flecks = smoothstep(0.7, 0.85, erFbm(vec2(p.x * 2.6 + 3.0, (p.y - uTime * uFlow.x) * 0.5))) * smoothstep(0.3, 0.8, vBank);
  // M96-7: foam is lit and warm-tinted in fire, thinner in fire, and fades where it would be big on screen (near the
  // camera), at grazing angles (back slopes) and, for the flecks, with distance; never white paper.
  vec3 foamC = mix(uFoam * uLight, uReflFire * ${glf(FO.fireTint)}, 1.0 - uCalm);
  float fpx = 0.38 / max(fwidth(p.x), 1e-4);
  float fvis = (1.0 - smoothstep(${glf(FO.sizePx[0])}, ${glf(FO.sizePx[1])}, fpx)) * smoothstep(${glf(FO.graze[0])}, ${glf(FO.graze[1])}, viewDir.y);
  float fdist = 1.0 - smoothstep(${glf(FO.dist[0])}, ${glf(FO.dist[1])}, length(cameraPosition - vW));
  float foamA = foamEdge * mix(${glf(FO.edgeA[0])}, ${glf(FO.edgeA[1])}, uCalm) + flecks * ${glf(FO.fleckA)} * mix(0.8, 1.0, uCalm) * fdist * (1.0 - backK);
  c = mix(c, foamC * (0.75 + 0.25 * fres), clamp(foamA * fvis, 0.0, 1.0));
  // Soft edge: the last few cm over the bank show the wet mud through (no alpha, so it never mis-sorts with flames).
  c = mix(uMud * 1.2 + refl * fres * 0.4, c, smoothstep(-0.02, 0.25, vBank));
  // Failed refuge (M3 read): the stream goes dull, desaturated and darker, but stays water-coloured.
  c = mix(c, vec3(luma(c)), uFail.x * vFail) * (1.0 - uFail.y * vFail);
  // W fix2: the unlit body only half-follows the smoke dimming, so the teal depth colour still reads in fire.
  c *= mix(uLight, 1.0, ${glf(W.lightFollow)});
  // M96-7: the unlit body on the back slope is dimmed to the slope's value (it read as a pale ribbon above the ground).
  c *= mix(1.0, ${glf(FO.backDim)}, backK);
  float f = min(uFogMax, 1.0 - exp(-uFogK * vDepth));
  // M96-7: like the far floor (M96-6), back-slope water takes a darker aerial so fog can't lift it above the slope.
  c = mix(c, uFogColor * mix(1.0, ${glf(FO.backFog)}, backK), f);
  c += fireRefl * (1.0 - 0.5 * vFail) * (1.0 - 0.5 * f);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const WATER_ROWS = 28;
/** Vertices across each stream ribbon (bank-distance attribute resolution). */
const WATER_ACROSS = 9;
const WATER_CAP = 6;

export interface WaterUniforms {
  uTime: { value: number };
  uShallow: { value: Color };
  uDeep: { value: Color };
  uDeepM: { value: number };
  uReflFire: { value: Color };
  uReflCalm: { value: Color };
  uCalm: { value: number };
  uFireX: { value: number };
  uFireK: { value: number };
  uRefl: { value: Color };
  uFoam: { value: Color };
  uMud: { value: Color };
  uFresMax: { value: number };
  uFireMax: { value: number };
  uFail: { value: Vector2 };
  uFlow: { value: Vector2 };
  /** Scene light level (the water is unlit): dims with the fire's smoke. */
  uLight: { value: number };
}

/** Every visible stream ribbon in one draw call (WATER_ACROSS × WATER_ROWS grid per stream). */
export class StreamWater {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  readonly uniforms: WaterUniforms;
  /** Streams drawn this frame. */
  count = 0;
  private readonly pos: Float32Array;
  private readonly bank: Float32Array;
  private readonly fail: Float32Array;

  constructor(fog: FogUniforms) {
    const per = WATER_ACROSS * WATER_ROWS;
    const wv = WATER_CAP * per;
    this.pos = new Float32Array(wv * 3);
    this.bank = new Float32Array(wv);
    this.fail = new Float32Array(wv);
    const widx = new Uint16Array(WATER_CAP * (WATER_ROWS - 1) * (WATER_ACROSS - 1) * 6);
    let k = 0;
    for (let s = 0; s < WATER_CAP; s++) {
      for (let r = 0; r < WATER_ROWS - 1; r++) {
        for (let j = 0; j < WATER_ACROSS - 1; j++) {
          const a = s * per + r * WATER_ACROSS + j;
          const b = a + WATER_ACROSS;
          widx[k++] = a;
          widx[k++] = b;
          widx[k++] = a + 1;
          widx[k++] = a + 1;
          widx[k++] = b;
          widx[k++] = b + 1;
        }
      }
    }
    const wg = new BufferGeometry();
    wg.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    wg.setAttribute('aBank', new BufferAttribute(this.bank, 1).setUsage(DynamicDrawUsage));
    wg.setAttribute('aFail', new BufferAttribute(this.fail, 1).setUsage(DynamicDrawUsage));
    wg.setIndex(new BufferAttribute(widx, 1));
    this.uniforms = {
      uTime: { value: 0 },
      uShallow: { value: new Color(W.shallow) },
      uDeep: { value: new Color(W.deep) },
      uDeepM: { value: W.deepM },
      uReflFire: { value: new Color(W.reflFire) },
      uReflCalm: { value: new Color(W.reflCalm) },
      uCalm: { value: 1 },
      uFireX: { value: 0 },
      uFireK: { value: 0 },
      uRefl: { value: new Color(W.reflCalm) },
      uFoam: { value: new Color(W.foam) },
      uMud: { value: new Color(W.mud) },
      uFresMax: { value: W.fresMax },
      uFireMax: { value: W.fireMax },
      uFail: { value: new Vector2(W.failDesat, W.failDim) },
      uFlow: { value: new Vector2(W.flow[0], W.flow[1]) },
      uLight: { value: 1 },
    };
    const wm = new ShaderMaterial({
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      uniforms: { ...this.uniforms, uFogColor: fog.uFogColor, uFogK: fog.uFogK, uFogMax: fog.uFogMax },
    });
    this.mesh = new Mesh(wg, wm);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  update(f: Frame): void {
    const u = this.uniforms;
    u.uTime.value = f.flags.reducedMotion ? 0 : f.time;
    const fire = f.title ? null : f.world.fire;
    u.uFireX.value = f.frontX ?? -1e4;
    u.uFireK.value = fire ? Math.min(0.55, fire.burningCount / 40) : 0;
    u.uCalm.value = Math.max(0, 1 - f.n);
    const t = f.world.terrain;
    const per = WATER_ACROSS * WATER_ROWS;
    let s = 0;
    for (const ref of f.world.refuges) {
      const d = ref.def;
      if (!REFUGE_RULES[d.kind].soaks || d.x1 < f.c0 - 8 || d.x0 > f.c1 + 8) continue;
      if (s >= WATER_CAP) break;
      const fail = ref.state === 'failed' ? 1 : 0;
      // The plane spans waterline to waterline plus `bankM`, so it dives into the sloped banks (no cut walls, no gap).
      const [xl, xr] = streamWaterline(t, d.x0, d.x1, d.bedY, d.waterY);
      const a = xl - W.bankM;
      const b = xr + W.bankM;
      for (let r = 0; r < WATER_ROWS; r++) {
        const z = -70 + (90 * r) / (WATER_ROWS - 1);
        const m = meander(z);
        for (let j = 0; j < WATER_ACROSS; j++) {
          const xs = a + ((b - a) * j) / (WATER_ACROSS - 1);
          const x = xs + m;
          const v = s * per + r * WATER_ACROSS + j;
          this.pos[v * 3] = x;
          // Surface = sim waterY on the gameplay strip (floorOffset 0), following the floor elsewhere.
          this.pos[v * 3 + 1] = d.waterY + floorOffset(x, z);
          this.pos[v * 3 + 2] = z;
          this.bank[v] = Math.min(xs - xl, xr - xs);
          this.fail[v] = fail;
        }
      }
      s++;
    }
    this.count = s;
    const g = this.mesh.geometry;
    (g.getAttribute('position') as BufferAttribute).needsUpdate = true;
    (g.getAttribute('aBank') as BufferAttribute).needsUpdate = true;
    (g.getAttribute('aFail') as BufferAttribute).needsUpdate = true;
    g.setDrawRange(0, s * (WATER_ROWS - 1) * (WATER_ACROSS - 1) * 6);
    this.mesh.visible = s > 0;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

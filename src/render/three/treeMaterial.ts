import { Color, DoubleSide, MeshDepthMaterial, MeshLambertMaterial, RGBADepthPacking, Vector3, Vector4, type WebGLProgramParametersWithUniforms } from 'three';
import { ART } from '../../config';
import { applyDepthFog, NOISE_GLSL, type FogUniforms } from './materials';
import type { Species } from './treeKit';

/**
 * Tree shading (M3.5 design spec §B.3–§B.7): one MeshLambert per species, patched for
 *  - crown colour ramps (inner → base → tip, sunlit faces, near-fire albedo by `n`),
 *  - bark plates and grooves in object space, aspen's black base and lenticels,
 *  - the burn stages: bottom-up scorch wipe, ignition wipe + glow, crown collapse, charred
 *    stubs (`branchK`), bark-masked cooling cracks,
 *  - wind sway with gusts and aspen flutter, and the understorey darkening (§B.6),
 *  - crown translucency toward the two nearest fire lights (High/Medium).
 *
 * Per instance: `aT0` (scorch, burnFrac b, collapse/branchK, crack strength),
 * `aT1` (sway amplitude in local units, sway Hz, phase rad, gap whorl id or −1),
 * `aEm` (emissive rgb, ignition wipe height in local y). Instance colour = value jitter.
 */
export interface TreeShared {
  uTime: { value: number };
  /** Signed wind (m/s). */
  uWind: { value: number };
  uNear: { value: number };
  uSunDir: { value: Vector3 };
  /** Sun intensity normalised to calm (0..1). */
  uSunK: { value: number };
  /** Bark detail 0 (stripes) / 1 / 2 and crown translucency strength. */
  uBark: { value: number };
  uTrans: { value: number };
  /** Gust wave, z-orbit and aspen flutter switches (tier / reduced motion). */
  uGust: { value: number };
  uSwayZ: { value: number };
  uFlutter: { value: number };
  /** Two nearest fire lights: world xyz + intensity (0 = off). */
  uFireL0: { value: Vector4 };
  uFireL1: { value: Vector4 };
  uFireCol: { value: Color };
}

export function createTreeShared(): TreeShared {
  return {
    uTime: { value: 0 },
    uWind: { value: 1 },
    uNear: { value: 0 },
    uSunDir: { value: new Vector3(0.55, 0.42, 0.72).normalize() },
    uSunK: { value: 1 },
    uBark: { value: 2 },
    uTrans: { value: 1 },
    uGust: { value: 1 },
    uSwayZ: { value: 1 },
    uFlutter: { value: 1 },
    uFireL0: { value: new Vector4() },
    uFireL1: { value: new Vector4() },
    uFireCol: { value: new Color(0xff7a2a) },
  };
}

const VERT_DECL = /* glsl */ `
attribute vec4 aPart;
attribute vec3 aAnchor;
attribute vec4 aT0;
attribute vec4 aT1;
attribute vec4 aEm;
uniform float uTime;
uniform float uWind;
uniform float uGust;
uniform float uSwayZ;
uniform float uFlutter;
varying vec4 vPart;
varying vec4 vT0;
varying vec4 vEm;
varying float vYm;
varying vec2 vBark;
`;

const VERT_BODY = /* glsl */ `
#include <begin_vertex>
{
  vPart = aPart;
  vT0 = aT0;
  vEm = aEm;
  float part = aPart.x;
  float hh = aPart.y;
  float rimK = aPart.z;
  float collapse = aT0.z;
  float Hs = 1.0;
  vec3 lx = vec3(1.0, 0.0, 0.0);
  vec3 lz = vec3(0.0, 0.0, 1.0);
  float ix = 0.0;
  #ifdef USE_INSTANCING
    Hs = length(instanceMatrix[1].xyz);
    lx = normalize(vec3(instanceMatrix[0].x, instanceMatrix[1].x, instanceMatrix[2].x));
    lz = normalize(vec3(instanceMatrix[0].z, instanceMatrix[1].z, instanceMatrix[2].z));
    ix = instanceMatrix[3].x;
  #endif
  vBark = vec2(atan(position.z, position.x) * 0.025 * Hs, position.y * Hs);
  if (part > 0.5 && part < 1.5) {
    float k = collapse;
    if (abs(aPart.w - aT1.w) < 0.5) k = 1.0;
    vec3 rel = transformed - aAnchor;
    rel.xz *= (1.0 - 0.45 * aT0.y) * (1.0 - k);
    rel.y *= 1.0 - k;
    transformed = aAnchor + rel;
    transformed.y -= 0.02 * aT0.y * rimK;
  } else if (part > 1.5) {
    transformed = aAnchor + (transformed - aAnchor) * collapse;
  } else if (collapse > 0.0) {
    transformed.xz *= 0.8;
    transformed.y *= 0.92;
  }
  float fall = pow(max(hh, 0.0), 1.8) * mix(0.6, 1.0, rimK);
  float aw = max(1.0, abs(uWind));
  float gust = mix(1.0, 0.65 + 0.35 * sin(6.2831853 * (0.08 * uTime - ix * 0.08 / aw)), uGust);
  float sw = aT1.x * fall * gust * (0.35 + sin(6.2831853 * aT1.y * uTime + aT1.z));
  transformed += lx * (uWind < 0.0 ? -sw : sw);
  transformed += lz * (uSwayZ * 0.25 * aT1.x * fall * sin(6.2831853 * aT1.y * 1.37 * uTime + aT1.z));
  #ifdef ER_ASPEN
  if (part > 0.5 && part < 1.5) {
    float fl = uFlutter * 0.012 / max(1.0, Hs) * sin(6.2831853 * 2.6 * uTime + aPart.w * 1.7 + aT1.z);
    transformed += lx * fl + vec3(0.0, fl, 0.0);
  }
  #endif
  vYm = transformed.y * Hs;
}
`;

const FRAG_DECL = /* glsl */ `
uniform float uTime;
uniform vec3 uBase;
uniform vec3 uInner;
uniform vec3 uTip;
uniform vec3 uSunlit;
uniform vec3 uNearBase;
uniform vec3 uNearTip;
uniform vec3 uSc0;
uniform vec3 uSc1;
uniform vec3 uGroove;
uniform vec3 uPlate;
uniform vec3 uLitPlate;
uniform vec3 uPlateNear;
uniform vec3 uChar;
uniform vec3 uBurn;
uniform float uNear;
uniform float uBark;
uniform float uTrans;
uniform float uSunK;
uniform vec3 uSunDir;
uniform vec4 uFireL0;
uniform vec4 uFireL1;
uniform vec3 uFireCol;
varying vec4 vPart;
varying vec4 vT0;
varying vec4 vEm;
varying float vYm;
varying vec2 vBark;
${NOISE_GLSL}
float erTrans(vec4 L, vec3 V, vec3 N) {
  if (L.w <= 0.0) return 0.0;
  vec3 lp = (viewMatrix * vec4(L.xyz, 1.0)).xyz;
  vec3 d = lp + vViewPosition;
  float dist = length(d);
  float back = clamp(dot(-V, d / max(dist, 1e-3)), 0.0, 1.0);
  float att = clamp(1.0 - dist / 32.0, 0.0, 1.0);
  return back * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.0) * att * att * L.w;
}
`;

const FRAG_BODY = /* glsl */ `
#include <emissivemap_fragment>
{
  float part = vPart.x;
  float hh = vPart.y;
  float rimK = vPart.z;
  float scorch = vT0.x;
  float burn = vT0.y;
  float collapse = vT0.z;
  float crack = vT0.w;
  vec3 sunV = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
  float ndl = clamp(dot(normal, sunV), 0.0, 1.0);
  vec3 alb;
  float crackMask = 1.0;
  float below = 1.0 - smoothstep(vEm.w - 0.06, vEm.w, hh);
  if (part > 0.5 && part < 1.5) {
    vec3 base = mix(uBase, uNearBase, uNear);
    vec3 tip = mix(uTip, uNearTip, uNear);
    vec3 inner = mix(uInner, uNearBase * 0.75, uNear);
    alb = mix(inner, base, rimK);
    alb = mix(alb, tip, smoothstep(0.55, 1.0, hh) * 0.6 + rimK * 0.25);
    float sunK = ndl * (0.5 + 0.5 * rimK);
    alb = mix(alb, mix(uSunlit, tip, uNear), sunK * 0.55 * uSunK);
    // Scorch: a bottom-up wipe to the species' brown → rust; the rest desaturates.
    float top = scorch * 1.2;
    float sw = (1.0 - smoothstep(top - 0.06, top, hh)) * step(0.001, scorch);
    vec3 sc = mix(uSc0, uSc1, smoothstep(0.0, 1.0, hh / max(0.05, top)));
    float g = dot(alb, vec3(0.2126, 0.7152, 0.0722));
    alb = mix(alb, vec3(g), 0.4 * scorch * (1.0 - sw));
    alb = mix(alb, sc, sw * clamp(scorch * 1.6, 0.0, 1.0));
    // Burning: the ignition wipe climbs to the charring colour; outer tips char first (dark edges).
    alb = mix(alb, mix(uBurn, uChar, max(burn, rimK * 0.75)), below);
    alb *= 1.0 - 0.45 * below;
  } else {
    float pl;
    #if defined(ER_ASPEN)
      float len = step(0.82, erNoise(vBark * vec2(3.0, 22.0)));
      pl = 1.0 - len;
    #elif defined(ER_FIR)
      pl = 1.0 - smoothstep(0.55, 0.65, erFbm(vBark * vec2(10.0, 2.0)));
    #else
      pl = smoothstep(0.45, 0.55, erFbm(vBark * vec2(6.0, 1.2)));
    #endif
    if (uBark < 0.5) pl = step(0.5, fract(vBark.x * 4.0));
    vec3 plate = mix(uPlate, uPlateNear, uNear);
    plate = mix(plate, mix(uLitPlate, uPlateNear, uNear), step(0.35, ndl));
    alb = mix(uGroove, plate, pl);
    #if defined(ER_ASPEN)
      alb = mix(alb, uGroove, smoothstep(0.9, 0.0, vYm) * 0.85);
    #elif !defined(ER_FIR)
      // Ponderosa "jigsaw" bands every 2.5 m.
      alb = mix(alb, vec3(0.102, 0.042, 0.021), step(2.35, mod(vYm, 2.5)) * pl * 0.6 * step(0.5, uBark));
    #endif
    float ch = part > 1.5 ? 1.0 : max(burn * below, step(0.001, collapse));
    vec3 charC = mix(uChar, vec3(0.027, 0.021, 0.019), step(0.35, ndl) * (1.0 - crack));
    alb = mix(alb, charC, ch);
    crackMask = 0.12 + (1.0 - pl);
  }
  // Understorey: darkest at the base (protects the fox band, §B.6).
  alb *= mix(0.55, 1.0, smoothstep(0.0, 2.6, vYm));
  // Per-tree value jitter (instanceColor). The fragment stage only sees USE_COLOR in three r18x.
  #if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)
    alb *= vColor.rgb;
  #endif
  diffuseColor.rgb = alb;
  if (part > 0.5 && part < 1.5) {
    // Glow from inside the crown: strongest toward the trunk, fading to charred outer tips; capped so
    // stacked burning crowns stay orange instead of blooming to cream.
    float inside = mix(1.0, 0.0, smoothstep(0.0, 0.55, rimK));
    float flick = 0.7 + 0.6 * erNoise(vec2(hh * 9.0 + vPart.w, uTime * 3.0));
    // Patchy: glowing pockets between charred needle masses, never a uniformly lit plate.
    float glowPk = smoothstep(0.45, 0.75, erNoise(vec2(vBark.x * 40.0 + vPart.w * 3.1, hh * 26.0 - uTime * 0.6)));
    totalEmissiveRadiance += min(vEm.rgb, vec3(0.7, 0.2, 0.04)) * below * inside * flick * (0.1 + 0.9 * glowPk);
    totalEmissiveRadiance += vec3(1.0, 0.144, 0.014) * 0.08 * scorch * step(0.7, rimK) * (1.0 - below);
    // Sun rim / backlight (owner refs): warm yellow-green on silhouette edges facing the sun's side,
    // strongest at the branch tips; the rim is what sells the needles as light-catching volume.
    {
      vec3 V = normalize(vViewPosition);
      float edge = pow(1.0 - clamp(abs(dot(normal, V)), 0.0, 1.0), 2.0);
      float sunSide = clamp(dot(normal, sunV) * 0.6 + 0.5, 0.0, 1.0);
      float back = clamp(-sunV.z * 0.5 + 0.5, 0.0, 1.0);
      totalEmissiveRadiance += uSunlit * uSunK * (1.0 - uNear) * edge * sunSide * (0.35 + 0.65 * back) * rimK * 0.42 * (1.0 - below) * (1.0 - scorch);
    }
    if (uTrans > 0.0) {
      vec3 V = normalize(vViewPosition);
      float tr = erTrans(uFireL0, V, normal) + erTrans(uFireL1, V, normal);
      totalEmissiveRadiance += uFireCol * tr * 0.22 * rimK * uTrans * (1.0 - collapse) * (1.0 - below) * (1.0 - 0.6 * scorch);
    }
  } else {
    totalEmissiveRadiance += vEm.rgb * crackMask * crack;
  }
}
`;

const NORMAL_BEGIN = /* glsl */ `
float faceDirection = 1.0;
vec3 normal = normalize(vNormal);
vec3 nonPerturbedNormal = normal;
`;

/** Patch a tree program's vertex stage (shared by the colour and the shadow-depth materials). */
function patchVertex(shader: WebGLProgramParametersWithUniforms, s: TreeShared): void {
  shader.uniforms.uTime = s.uTime;
  shader.uniforms.uWind = s.uWind;
  shader.uniforms.uGust = s.uGust;
  shader.uniforms.uSwayZ = s.uSwayZ;
  shader.uniforms.uFlutter = s.uFlutter;
  shader.vertexShader = VERT_DECL + shader.vertexShader.replace('#include <begin_vertex>', VERT_BODY);
}

const lin = (hex: number): Color => new Color(hex);

export function treeMaterial(fog: FogUniforms, species: Species, s: TreeShared): MeshLambertMaterial {
  const sp = ART.TREE[species];
  // Smooth vertex normals (crowns bent outward = volume shading; trunks keep face normals) and double-sided
  // branch sprays whose normals are never flipped for back faces.
  const m = new MeshLambertMaterial({ side: DoubleSide });
  const define = species === 'aspen' ? '#define ER_ASPEN\n' : species === 'fir' ? '#define ER_FIR\n' : '';
  const plateNear = species === 'aspen' ? 0x8a8078 : sp.plate;
  const u = {
    uBase: { value: lin(sp.base) },
    uInner: { value: lin(sp.inner) },
    uTip: { value: lin(sp.tip) },
    uSunlit: { value: lin(sp.sunlit) },
    uNearBase: { value: lin(sp.nearBase) },
    uNearTip: { value: lin(sp.nearTip) },
    uSc0: { value: lin(sp.scorch0) },
    uSc1: { value: lin(sp.scorch1) },
    uGroove: { value: lin(sp.groove) },
    uPlate: { value: lin(sp.plate) },
    uLitPlate: { value: lin(sp.litPlate) },
    uPlateNear: { value: lin(plateNear).multiplyScalar(species === 'aspen' ? 1 : 0.8) },
    uChar: { value: lin(ART.TREE.char) },
    uBurn: { value: lin(0x3a2418) },
  };
  m.onBeforeCompile = (shader) => {
    applyDepthFog(shader, fog);
    patchVertex(shader, s);
    Object.assign(shader.uniforms, u);
    shader.uniforms.uNear = s.uNear;
    shader.uniforms.uBark = s.uBark;
    shader.uniforms.uTrans = s.uTrans;
    shader.uniforms.uSunK = s.uSunK;
    shader.uniforms.uSunDir = s.uSunDir;
    shader.uniforms.uFireL0 = s.uFireL0;
    shader.uniforms.uFireL1 = s.uFireL1;
    shader.uniforms.uFireCol = s.uFireCol;
    shader.vertexShader = define + shader.vertexShader;
    shader.fragmentShader = define + shader.fragmentShader.replace('#include <normal_fragment_begin>', NORMAL_BEGIN).replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${FRAG_DECL}`).replace('#include <emissivemap_fragment>', FRAG_BODY);
  };
  m.customProgramCacheKey = () => `er-tree-${species}`;
  return m;
}

/** Shadow-map depth material with the same sway / collapse / stub deformation. */
export function treeDepthMaterial(species: Species, s: TreeShared): MeshDepthMaterial {
  const m = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide });
  const define = species === 'aspen' ? '#define ER_ASPEN\n' : '';
  m.onBeforeCompile = (shader) => {
    patchVertex(shader, s);
    shader.vertexShader = define + shader.vertexShader;
  };
  m.customProgramCacheKey = () => `er-tree-depth-${species}`;
  return m;
}

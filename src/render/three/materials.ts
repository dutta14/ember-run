import { BackSide, Color, MeshBasicMaterial, MeshLambertMaterial, type MeshLambertMaterialParameters, type Vector4, type WebGLProgramParametersWithUniforms } from 'three';
import { ART } from '../../config';

/**
 * Depth fog shared by every lit material (design spec §2): density grows with distance
 * *behind* the gameplay strip (−z), not with camera distance, so the strip stays crisp
 * at any dolly and the backdrop rows melt into the haze. One uniform set, updated per frame.
 */
export interface FogUniforms {
  uFogColor: { value: Color };
  uFogK: { value: number };
  uFogMax: { value: number };
  /** Height-fog scale (m): density grows with world height so treetops melt into mist while trunks stay clear. */
  uFogH0: { value: number };
  /** M4 A11 smoke veil (design spec §6): the fox's world x and the eased visibility smoke 0..1. */
  uFoxX: { value: number };
  uSmoke: { value: number };
}

export function createFogUniforms(): FogUniforms {
  return {
    uFogColor: { value: new Color(0xcfd8cf) },
    uFogK: { value: 0.012 },
    uFogMax: { value: 0.86 },
    uFogH0: { value: 40 },
    uFoxX: { value: 0 },
    uSmoke: { value: 0 },
  };
}

const VERT_DECL = /* glsl */ `
varying float vErDepth;
varying float vErH;
varying float vErX;
`;
const VERT_BODY = /* glsl */ `
#include <project_vertex>
{
  vec4 erW = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    erW = instanceMatrix * erW;
  #endif
  erW = modelMatrix * erW;
  vErDepth = max(0.0, -erW.z - 2.0);
  vErH = erW.y;
  vErX = erW.x;
}
`;
const FRAG_DECL = /* glsl */ `
uniform vec3 uFogColor;
uniform float uFogK;
uniform float uFogMax;
uniform float uFogH0;
uniform float uFoxX;
uniform float uSmoke;
varying float vErDepth;
varying float vErH;
varying float vErX;
`;
const FRAG_BODY = /* glsl */ `
{
  // Exponential height fog: thin near the ground, thick at crown height and above (owner ref #2).
  float erHt = 0.45 + 1.1 * (1.0 - exp(-max(vErH, 0.0) / uFogH0));
  float erF = min(uFogMax, 1.0 - exp(-uFogK * vErDepth * erHt));
  // M4 smoke veil: horizontal, ahead of the fox; clear inside 14 m and full at 35 m when uSmoke = 1.
  float erVeil = 0.85 * smoothstep(0.15, 1.0, uSmoke) * smoothstep(mix(70.0, 14.0, uSmoke), mix(140.0, 35.0, uSmoke), vErX - uFoxX);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColor, max(erF, ER_VEIL_K * erVeil));
}
`;

/** Patch a built-in material's shader with the depth fog (`scale`) and the smoke veil (`veil`, its share). */
export function applyDepthFog(shader: WebGLProgramParametersWithUniforms, fog: FogUniforms, scale = 1, veil = 1): void {
  shader.uniforms.uFogColor = fog.uFogColor;
  shader.uniforms.uFogK = fog.uFogK;
  shader.uniforms.uFogMax = fog.uFogMax;
  shader.uniforms.uFogH0 = fog.uFogH0;
  shader.uniforms.uFoxX = fog.uFoxX;
  shader.uniforms.uSmoke = fog.uSmoke;
  shader.vertexShader = VERT_DECL + shader.vertexShader.replace('#include <project_vertex>', VERT_BODY);
  const body = scale === 1 ? FRAG_BODY : FRAG_BODY.replace('float erF = min(', `float erF = ${scale.toFixed(2)} * min(`);
  shader.fragmentShader = FRAG_DECL + shader.fragmentShader.replace('#include <fog_fragment>', body.replace('ER_VEIL_K', veil.toFixed(2)));
}

/** Flat-shaded Lambert with depth fog: the low-poly look for terrain, trees and actors. */
export function lambert(fog: FogUniforms, params: MeshLambertMaterialParameters, key = 'er-fog'): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ flatShading: true, ...params });
  m.onBeforeCompile = (shader) => applyDepthFog(shader, fog);
  m.customProgramCacheKey = () => key;
  return m;
}

/** GLSL value noise used by the fire and smoke shaders. */
export const NOISE_GLSL = /* glsl */ `
float erHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float erNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(erHash(i), erHash(i + vec2(1.0, 0.0)), u.x), mix(erHash(i + vec2(0.0, 1.0)), erHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float erFbm(vec2 p) {
  float v = 0.5 * erNoise(p);
  v += 0.25 * erNoise(p * 2.03 + 17.0);
  v += 0.125 * erNoise(p * 4.01 + 31.0);
  return v / 0.875;
}
`;

/**
 * M4.94 W5: resolution-aware edge coverage for shader cut-outs. `sd` is a signed distance (> 0 inside); the
 * transition is one `fwidth` wide (≈ 1 device px at any pixel ratio), so edges are smooth on every tier
 * without MSAA. Callers blend with the returned alpha and discard only the empty tail. `erCoverageW` takes an
 * explicit footprint for distances with per-cell jumps (hash steps), where `fwidth(sd)` would spike to a seam.
 */
export const COVERAGE_GLSL = /* glsl */ `
float erCoverageW(float sd, float w) { return clamp(0.5 + sd / max(w, 1e-5), 0.0, 1.0); }
float erCoverage(float sd) { return erCoverageW(sd, fwidth(sd)); }
`;

/**
 * M4.94 sky gradient shared by the sky quad and the ridge haze (CPU mirror: `skyAnchor.skyAt`). Needs
 * `uTop`, `uMid`, `uHorizon`; `tb` is the band position (0 top → 1 at the anchored horizon).
 */
export const SKY_GLSL = /* glsl */ `
vec3 erSkyAt(float tb) {
  float t = clamp(tb, 0.0, 1.0);
  return t < 0.55 ? mix(uTop, uMid, smoothstep(0.0, 1.0, t / 0.55)) : mix(uMid, uHorizon, pow((t - 0.55) / 0.45, 1.4));
}
`;

/**
 * Emissive modes driven by a per-vertex / per-instance `aEm` attribute (rgb = emissive
 * radiance, w = mode parameter):
 * - `crown`: burning crowns glow on their side/under faces below a bottom-up wipe height `w` (0..1 local y).
 * - `crack`: cooling cracks, a noise mask on charcoal trunks and branches; `w` = crack strength.
 * - `plain`: rgb added as is (ground smoulder).
 */
export type EmissiveMode = 'crown' | 'crack' | 'plain';

const EM_VERT_DECL = /* glsl */ `
attribute vec4 aEm;
varying vec4 vEm;
varying vec3 vLocalP;
`;
const EM_VERT_BODY = /* glsl */ `
#include <begin_vertex>
vEm = aEm;
vLocalP = position;
`;
const EM_FRAG_DECL = /* glsl */ `
varying vec4 vEm;
varying vec3 vLocalP;
`;

function emFragBody(mode: EmissiveMode): string {
  if (mode === 'crown')
    return /* glsl */ `
#include <emissivemap_fragment>
{
  float below = 1.0 - smoothstep(vEm.w - 0.06, vEm.w, vLocalP.y);
  float side = 0.35 + 0.65 * (1.0 - smoothstep(-0.1, 0.45, normal.y));
  totalEmissiveRadiance += vEm.rgb * below * side;
}
`;
  if (mode === 'crack')
    return /* glsl */ `
#include <emissivemap_fragment>
{
  // M96-5 (props only use 'crack'): thin veins, no glowing floor, so a log is charcoal with cracks, not an orange slab.
  float cr = smoothstep(${ART.PROP_FIRE.crackLo.toFixed(2)}, ${ART.PROP_FIRE.crackHi.toFixed(2)}, erNoise(vec2(vLocalP.x * 31.0 + vLocalP.z * 23.0, vLocalP.y * 7.0)));
  totalEmissiveRadiance += vEm.rgb * (${ART.PROP_FIRE.crackFloor.toFixed(2)} + cr) * vEm.w;
}
`;
  return /* glsl */ `
#include <emissivemap_fragment>
totalEmissiveRadiance += vEm.rgb;
`;
}

/** Fog-patched flat Lambert that also reads the `aEm` attribute. */
export function emissiveLambert(fog: FogUniforms, params: MeshLambertMaterialParameters, mode: EmissiveMode): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ flatShading: true, ...params });
  m.onBeforeCompile = (shader) => {
    applyDepthFog(shader, fog);
    shader.vertexShader = EM_VERT_DECL + shader.vertexShader.replace('#include <begin_vertex>', EM_VERT_BODY);
    shader.fragmentShader = EM_FRAG_DECL + (mode === 'crack' ? NOISE_GLSL : '') + shader.fragmentShader.replace('#include <emissivemap_fragment>', emFragBody(mode));
  };
  m.customProgramCacheKey = () => `er-em-${mode}-${params.vertexColors ? 'vc' : ''}`;
  return m;
}

/** Hex → linear-space components into a Float32Array slot (three's Color handles sRGB → linear). */
const tmp = new Color();
export function writeColor(arr: Float32Array, i: number, hex: number, k = 1): void {
  tmp.setHex(hex);
  arr[i] = tmp.r * k;
  arr[i + 1] = tmp.g * k;
  arr[i + 2] = tmp.b * k;
}

/** Shared per-actor-family uniforms for the rim light, soak tint and carried-ember glow. */
export interface ActorUniforms {
  /** Rim strength 0..1 (0.15 + 0.85·n). */
  uRim: { value: number };
  /** Albedo-proportional ambient lift so actors stay readable in the smoke (0..~0.5). */
  uLift: { value: number };
  /** Soak amount 0..1 (darker fur + cool fresnel). */
  uSoak: { value: number };
  /** Ember glow: world-space position (xyz) and strength (w). */
  uEmber: { value: Vector4 };
  uEmberCol: { value: Color };
}

const ACTOR_FRAG_DECL = /* glsl */ `
uniform float uRim;
uniform float uLift;
uniform float uSoak;
uniform vec4 uEmber;
uniform vec3 uEmberCol;
`;
const ACTOR_FRAG_BODY = /* glsl */ `
#include <emissivemap_fragment>
{
  vec3 erV = normalize(vViewPosition);
  float erFres = 1.0 - clamp(dot(normal, erV), 0.0, 1.0);
  float erRim = pow(erFres, 2.5) * clamp(-normal.x * 0.8 + 0.4, 0.0, 1.0);
  totalEmissiveRadiance += diffuseColor.rgb * uLift;
  totalEmissiveRadiance += vec3(1.0, 0.43, 0.15) * erRim * uRim * 1.4;
  totalEmissiveRadiance += vec3(0.27, 0.65, 0.71) * pow(erFres, 3.0) * 0.45 * uSoak;
  float erD = length(-vViewPosition - (viewMatrix * vec4(uEmber.xyz, 1.0)).xyz);
  float erE = 1.0 - clamp(erD / 0.6, 0.0, 1.0);
  totalEmissiveRadiance += uEmberCol * 0.9 * erE * erE * uEmber.w;
}
`;

/** Flat Lambert for actors: fog + fire-side rim + soak fresnel + carried-ember glow. */
export function actorLambert(fog: FogUniforms, u: ActorUniforms, key: string): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ flatShading: true, vertexColors: true });
  m.onBeforeCompile = (shader) => {
    // Actors take a third of the depth/smoke fog so their silhouettes keep ≥ 3:1 (decision 6), and a quarter of the M4 veil.
    applyDepthFog(shader, fog, 0.35, 0.25);
    shader.uniforms.uRim = u.uRim;
    shader.uniforms.uLift = u.uLift;
    shader.uniforms.uSoak = u.uSoak;
    shader.uniforms.uEmber = u.uEmber;
    shader.uniforms.uEmberCol = u.uEmberCol;
    shader.fragmentShader = ACTOR_FRAG_DECL + shader.fragmentShader.replace('#include <emissivemap_fragment>', ACTOR_FRAG_BODY).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - 0.28 * uSoak;');
  };
  m.customProgramCacheKey = () => `er-actor-${key}`;
  return m;
}

/**
 * Outer light halo of the dual outline: a transparent back-face hull wider than the dark one (opacity set
 * per frame). It is pushed `push` metres back along the view ray (same screen position) so one part's halo
 * never paints over a neighbouring part of the same animal, only over the background around the silhouette.
 */
export function haloMaterial(width: { value: number }, key: string, color: number, push = 0.6): MeshBasicMaterial {
  // fog off: smoke fog would grey the halo toward the very background it must stand out from.
  const m = new MeshBasicMaterial({ color, side: BackSide, transparent: true, depthWrite: false, fog: false });
  m.toneMapped = false;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uOutline = width;
    shader.vertexShader =
      'uniform float uOutline;\nattribute vec3 outlineNormal;\n' +
      shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += outlineNormal * uOutline;')
        .replace('#include <project_vertex>', `#include <project_vertex>\nmvPosition.xyz += normalize(mvPosition.xyz) * ${push.toFixed(3)};\ngl_Position = projectionMatrix * mvPosition;`);
  };
  m.customProgramCacheKey = () => `er-halo-${key}`;
  return m;
}

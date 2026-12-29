import { Color, DoubleSide, MeshDepthMaterial, MeshLambertMaterial, RGBADepthPacking, Vector3, Vector4, type WebGLProgramParametersWithUniforms } from 'three';
import { GROUND_ART } from '../../config/look/ground';
import { SKY_ART } from '../../config/look/sky';
import { TREE_ART } from '../../config/look/trees';
import { LUMA_GLSL } from './colorMath';
import { applyDepthFog, COVERAGE_GLSL, NOISE_GLSL, type FogUniforms } from './materials';
import { CARD_GLSL } from './treeCards';
import type { Species } from './treeSpecies';
import { TREE_MATERIAL_3D } from '../../config/look/three/trees';
import { liveColor } from './liveColor';

/**
 * Tree shading (M3.5 design spec §B.3–§B.7): one MeshLambert per species, patched for
 *  - crown colour ramps (inner → base → tip, sunlit faces, near-fire albedo by `n`),
 *  - bark plates and grooves in object space, aspen's black base and lenticels,
 *  - the burn stages: bottom-up scorch wipe, ignition wipe + glow, crown collapse, charred
 *    stubs (`branchK`), bark-masked cooling cracks,
 *  - wind sway with gusts and aspen flutter, and the understorey darkening (§B.6),
 *  - crown translucency toward the two nearest fire lights (High/Medium),
 *  - M4.95 needle-spray and leaf cards (`aCard`): procedural coverage first (early discard), alpha-to-coverage
 *    edges when the target is multisampled (`uA2C`) or a bold hard test, per-needle/leaf colour, per-leaf
 *    burn-out, aspen backlight through the leaves and per-card flutter.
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
  /** M4.94 W15: sun-side rim strength on near crowns (tier: High 0.28, Medium 0.18, Low 0). */
  uRimK: { value: number };
  /** Bark detail 0 (stripes) / 1 / 2 and crown translucency strength. */
  uBark: { value: number };
  uTrans: { value: number };
  /** Gust wave, z-orbit and aspen flutter switches (tier / reduced motion). */
  uGust: { value: number };
  uSwayZ: { value: number };
  uFlutter: { value: number };
  /** M4.95: 1 while the tree materials draw with alpha-to-coverage (multisampled target), 0 = hard alpha test. */
  uA2C: { value: number };
  /** M4.95 aspen backlight through the leaves (tier: High 0.45, Medium 0.32, Low 0). */
  uAspTrans: { value: number };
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
    uSunDir: { value: new Vector3(...SKY_ART.SUN.dir).normalize() },
    uSunK: { value: 1 },
    uRimK: { value: 0 },
    uBark: { value: 2 },
    uTrans: { value: 1 },
    uGust: { value: 1 },
    uSwayZ: { value: 1 },
    uFlutter: { value: 1 },
    uA2C: { value: 0 },
    uAspTrans: { value: 0 },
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
attribute vec4 aCard;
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
varying vec3 vLp;
varying vec4 vCard;
`;

const FL = TREE_ART.TREE_CARDS.flutter;
const CR = TREE_ART.TREE_CARDS.conifer.crown;
const VERT_BODY = (): string => /* glsl */ `
#include <begin_vertex>
{
  vPart = aPart;
  vCard = aCard;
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
  // M4.95 art review 2: crown tiers (kind 3) turn about the trunk axis to face the camera (the light in the
  // shadow pass): position.x is the signed lateral offset in local units.
  if (aCard.z > 2.5) {
    mat4 erMI = modelMatrix;
    #ifdef USE_INSTANCING
      erMI = modelMatrix * instanceMatrix;
    #endif
    mat3 erM = mat3(erMI);
    vec3 erB = (erMI * vec4(0.0, position.y, 0.0, 1.0)).xyz;
    vec3 erD = cameraPosition - erB;
    erD.y = 0.0;
    erD = dot(erD, erD) > 1e-8 ? normalize(erD) : vec3(0.0, 0.0, 1.0);
    vec3 erR = vec3(erD.z, 0.0, -erD.x);
    vec3 erRl = vec3(dot(erM[0], erR) / max(dot(erM[0], erM[0]), 1e-8), 0.0, dot(erM[2], erR) / max(dot(erM[2], erM[2]), 1e-8));
    vec3 erDl = vec3(dot(erM[0], erD) / max(dot(erM[0], erM[0]), 1e-8), 0.0, dot(erM[2], erD) / max(dot(erM[2], erM[2]), 1e-8));
    // Pushed toward the camera past the trunk's front face, so the trunk never draws a stripe up the crown.
    transformed = vec3(0.0, position.y, 0.0) + normalize(erRl + vec3(1e-6, 0.0, 0.0)) * position.x + normalize(erDl + vec3(0.0, 0.0, 1e-6)) * ${CR.push.toFixed(3)};
  }
  vBark = vec2(atan(position.z, position.x) * 0.025 * Hs, position.y * Hs);
  vLp = position;
  if (part > 0.5 && part < 1.5) {
    float k = collapse;
    if (abs(aPart.w - aT1.w) < 0.5) k = 1.0;
    // M4.5 W3: aspen survivor lobes shrivel to small charred clumps on the skeleton instead of vanishing.
    float surv = 0.0;
    #ifdef ER_ASPEN
      surv = step(9.5, aPart.w);
    #endif
    vec3 rel = transformed - aAnchor;
    rel.xz *= (1.0 - 0.45 * aT0.y) * mix(1.0 - k, mix(1.0, 0.38, k), surv);
    rel.y *= mix(1.0 - k, mix(1.0, 0.3, k), surv);
    transformed = aAnchor + rel;
    transformed.y -= 0.02 * aT0.y * rimK + 0.03 * k * surv;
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
  // M4.95 §9 per-card flutter after sway: the card tip moves along its normal, the root holds.
  if (aCard.z > 0.5 && aCard.z < 2.5 && part > 0.5 && part < 1.5) {
    float ph = 6.2831853 * aCard.w + aT1.z;
    #ifdef ER_ASPEN
      float amp = ${FL.aspen.amp.toFixed(3)} * clamp(${FL.aspen.wind[0].toFixed(2)} + ${FL.aspen.wind[1].toFixed(2)} * abs(uWind), ${FL.aspen.wind[0].toFixed(2)}, ${FL.aspen.wind[2].toFixed(2)}) * aCard.y;
      float hz = ${FL.aspen.hz.toFixed(2)} * (${(1 - FL.aspen.hzJit).toFixed(3)} + ${(2 * FL.aspen.hzJit).toFixed(3)} * aCard.w);
      vec3 fd = normal + vec3(0.0, ${FL.aspen.up.toFixed(2)}, 0.0);
    #else
      float amp = ${FL.conifer.amp.toFixed(3)} * aCard.y * aCard.y;
      float hz = ${FL.conifer.hz.toFixed(2)} * (${(1 - FL.conifer.hzJit).toFixed(3)} + ${(2 * FL.conifer.hzJit).toFixed(3)} * aCard.w);
      vec3 fd = normal;
    #endif
    transformed += fd * (uFlutter * amp / max(Hs, 1e-3) * sin(6.2831853 * hz * uTime + ph));
  }
  vYm = transformed.y * Hs;
}
`;

const FRAG_DECL = (): string => /* glsl */ `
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
uniform float uRimK;
uniform vec4 uFireL0;
uniform vec4 uFireL1;
uniform vec3 uFireCol;
varying vec4 vPart;
varying vec4 vT0;
varying vec4 vEm;
varying float vYm;
varying vec2 vBark;
varying vec3 vLp;
uniform vec3 uAspBurnt;
uniform vec3 uAspBack;
uniform vec3 uCharA;
uniform vec3 uAsh;
uniform vec3 uImpC;
uniform vec3 uImpF;
uniform float uA2C;
uniform float uAspTrans;
varying vec4 vCard;
${NOISE_GLSL}
${COVERAGE_GLSL}
${CARD_GLSL()}
${LUMA_GLSL}
vec3 erSatCap(vec3 c, float s) { return mix(vec3(luma(c)), c, s); }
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

const TCN = TREE_ART.TREE_CARDS.needle;
const TCL = TREE_ART.TREE_CARDS.leaf;
const TCB = TREE_ART.TREE_CARDS.burn;
const TCC = TREE_ART.TREE_CARDS.coverage;
const BL = TREE_ART.TREE_CARDS.backlight;
const g3 = (hex: number): string => {
  const c = new Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

/**
 * M4.95 coverage first (design spec §11): right after `diffuseColor`, card fragments evaluate the needle or leaf
 * pattern, derive coverage and discard the empty part before any crown, bark, burn or light work. The card
 * footprint (`fwidth`) is taken before any branch. Hard path (`uA2C` 0: Low / post off): bold needles, earlier
 * fallback, sd dilated by half a footprint, no teeth, bigger blades, test at 0.5. Leaves `erCov` (alpha),
 * `erN` (needle tipT, hash, twig sd), `erLf` (leaf id, blade/R, midrib/R, browning), `erW` and `erBelow`.
 */
const CARD_BODY = /* glsl */ `
#include <logdepthbuf_fragment>
float erCov = 1.0;
vec3 erN = vec3(0.5, 0.5, -1.0);
vec4 erLf = vec4(0.0, 1.0, 1.0, 0.0);
float erW = 1.0;
float erRimM = 1.0;
// M4.5 T-fix: a soft, noise-broken ignition front (a hard 0.06 edge read as a flat orange slab).
float erBelow = (1.0 - smoothstep(vEm.w - 0.2, vEm.w + 0.02, vPart.y + 0.12 * (erNoise(vec2(vBark.x * 9.0, vPart.y * 5.0)) - 0.5))) * step(0.001, vEm.w);
{
  vec2 erFw = fwidth(vCard.xy);
  if (vCard.z > 0.5 && vPart.x > 0.5 && vPart.x < 1.5) {
    // Backdrop rows (envelope only) take the hard test too: their soft edges against the transparent ridges
    // drawn after them conflated into light seams around every card.
    float erFar = smoothstep(${TCN.farFallback[0].toFixed(1)}, ${TCN.farFallback[1].toFixed(1)}, vErDepth);
    float hard = max(1.0 - uA2C, erFar);
    float sd;
    if (vCard.z < 1.5) {
      erW = max(erFw.y, erFw.x * ER_NA);
      float lk = (1.0 - ${TCN.burnShrink[0].toFixed(2)} * vT0.y * erBelow) * (1.0 - ${TCN.burnShrink[1].toFixed(2)} * vT0.z);
      vec2 fb = mix(vec2(${TCN.fallback.a2c[0].toFixed(2)}, ${TCN.fallback.a2c[1].toFixed(2)}), vec2(${TCN.fallback.hard[0].toFixed(2)}, ${TCN.fallback.hard[1].toFixed(2)}), hard);
      sd = erNeedleSD(vCard.xy, vCard.w, mix(1.0, ${TCN.bold.toFixed(2)}, hard), fb, erFw.y * ER_NR + erFar, lk, vec2(erFw.y, mix(${TCN.fallbackTeeth.px[0].toFixed(1)}, ${TCN.fallbackTeeth.px[1].toFixed(1)}, hard)), erN);
      if (vT0.z > 0.95) sd = -1.0;
    } else if (vCard.z > 2.5) {
      // Crown tier: sd in px.
      erW = 1.0;
      float lk = (1.0 - ${CR.burnShrink[0].toFixed(2)} * vT0.y * erBelow) * (1.0 - ${CR.burnShrink[1].toFixed(2)} * vT0.z);
      sd = erCrownSD(vCard.xy, vCard.w, erFw, mix(${CR.teethPx[0].toFixed(1)}, ${CR.teethPx[1].toFixed(1)}, hard), lk, erN);
      if (vT0.z > 0.95) sd = -1.0;
    } else {
      erW = max(erFw.x, erFw.y);
      float surv = 0.0;
      #ifdef ER_ASPEN
        surv = step(9.5, vPart.w);
      #endif
      float burnK = max(max(vT0.x * ${TCB.scorchK.toFixed(2)}, erBelow), vT0.z * 1.8);
      // Survivors keep the leaves whose drop threshold is above 0.37 (60%), shrivelled.
      burnK = mix(burnK, min(burnK, 0.37), surv);
      float rk = mix(1.0, ${TCL.hardR.toFixed(2)}, hard) * mix(1.0, mix(1.0, ${TCB.survShrink.toFixed(2)}, vT0.z), surv);
      float toothK = (1.0 - hard) * smoothstep(${TCL.teethPx[0].toFixed(1)}, ${TCL.teethPx[1].toFixed(1)}, ${TCL.R.toFixed(2)} * rk / max(erW, 1e-5));
      sd = erLeafSD(vCard.xy, vCard.w, burnK, toothK, rk, erLf);
    }
    sd += hard * ${TCC.dilate.toFixed(2)} * erW;
    erCov = erCoverageW(sd, erW);
    if (erCov < mix(${TCC.discard.toFixed(2)}, ${TCC.hard.toFixed(2)}, hard)) discard;
    erCov = mix(erCov, 1.0, hard);
  }
}
`;

const FRAG_BODY = (): string => /* glsl */ `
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
  float below = erBelow;
  float crownT = step(2.5, vCard.z);
  // Needle sprays and crown tiers (both coniferous needle mass); leaf cards are kind 2.
  float needle = step(0.5, vCard.z) * (1.0 - step(1.5, vCard.z) * (1.0 - crownT));
  float tipT = erN.x;
  if (part > 0.5 && part < 1.5) {
    vec3 base = mix(uBase, uNearBase, uNear);
    vec3 tip = mix(uTip, uNearTip, uNear);
    vec3 inner = mix(uInner, uNearBase * 0.75, uNear);
    alb = mix(inner, base, rimK);
    alb = mix(alb, tip, (smoothstep(0.55, 1.0, hh) * 0.6 + rimK * 0.25) * (1.0 - 0.6 * crownT));
    float sunK = ndl * (0.5 + 0.5 * rimK);
    alb = mix(alb, mix(uSunlit, tip, uNear), sunK * 0.55 * uSunK);
    // M4.95: the core cone, leader and spray tubes now show between needle cards; keep them shadowed.
    if (vCard.z < 0.5) alb = mix(alb, inner, 0.55);
    if (crownT > 0.5) {
      // Crown tier: darker toward the trunk axis and right under the tier above (the layered whorl edge),
      // per-tooth value; a low rim (a silhouette mass, never a pale cut-out).
      alb *= 1.0 + ${(2 * TCN.valJit).toFixed(2)} * (erN.y - 0.5);
      alb *= mix(${CR.inner.toFixed(2)}, 1.0, tipT);
      alb *= mix(${CR.shade[0].toFixed(2)}, 1.0, 1.0 - smoothstep(${CR.shade[1].toFixed(2)}, 1.0, vCard.y));
      erRimM = ${CR.rim.toFixed(2)} * tipT;
    } else if (needle > 0.5) {
      // M4.95 §8.2: per-needle value, root shade, new-growth tips, the dark twig, a darker underside.
      alb *= 1.0 + ${(2 * TCN.valJit).toFixed(2)} * (erN.y - 0.5);
      alb *= mix(${TCN.rootShade.toFixed(2)}, 1.0, tipT);
      alb = mix(alb, tip, ${TCN.tipLift.toFixed(2)} * tipT * tipT);
      alb = mix(alb, ${g3(TCN.twig)}, ${TCN.twigK.toFixed(2)} * step(0.0, erN.z));
      if (!gl_FrontFacing) alb *= ${TCN.under.toFixed(2)};
      erRimM = (${TREE_ART.TREE_CARDS.rimMask[0].toFixed(2)} + ${TREE_ART.TREE_CARDS.rimMask[1].toFixed(2)} * tipT) * (0.85 + 0.3 * erN.y);
    } else if (vCard.z > 1.5) {
      erRimM = smoothstep(0.0, 0.2, erLf.y);
    }
    // M4.5 W9 scorch: one wide, soft bottom-up wipe (rims lead slightly) to a muted brown; inner faces
    // stay darker so whorls read as volume, never as orange/black stripes.
    // M4.5 T-fix W9: the front is pure world height (y / treeH, no rim lead) with a 0.35 smoothstep,
    // and the scorch colour has no per-rim multiply, so whorls can never band.
    float front = scorch * 1.3;
    // M4.95: needle tips brown first.
    float sw = (1.0 - smoothstep(front - 0.35, front, hh - 0.08 * tipT * needle)) * step(0.001, scorch);
    vec3 sc = mix(uSc0, uSc1, smoothstep(0.0, 1.0, hh / max(0.05, front)) * 0.7);
    sc = erSatCap(sc * 0.85, ${TREE_ART.ASPEN.scorchSat.toFixed(2)});
    float g = luma(alb);
    alb = mix(alb, vec3(g), 0.4 * scorch * (1.0 - sw));
    alb = mix(alb, sc, sw * clamp(scorch * 1.4, 0.0, 1.0));
    // Burning: the ignition wipe climbs to the charring colour; outer tips char first (dark edges).
    #ifdef ER_ASPEN
      alb = mix(alb, mix(uBurn, uAspBurnt, max(burn, rimK * 0.75)), below);
    #else
      alb = mix(alb, mix(uBurn, uChar, max(burn, rimK * 0.75)), below);
    #endif
    alb *= 1.0 - 0.45 * below;
    #ifdef ER_ASPEN
    {
      // M4.95 §5.3 leaves: per-cluster and per-leaf value, yellower and darker leaves, midrib, edge shade,
      // petioles, pale undersides; each leaf browns before it drops; survivors shrivel to charred clumps.
      float surv = step(9.5, vPart.w);
      alb *= 0.88 + 0.24 * erHash(vec2(vPart.w, 3.1));
      float hl = erLeafHash(erLf.x);
      float bm = smoothstep(-0.05, 0.0, erLf.y);
      alb *= ${TCL.valJit[0].toFixed(2)} + ${TCL.valJit[1].toFixed(2)} * hl;
      alb = mix(alb, ${g3(TCL.yellow[1])}, ${TCL.yellow[2].toFixed(2)} * step(fract(hl * 3.7), ${TCL.yellow[0].toFixed(2)}) * (1.0 - scorch));
      alb *= mix(1.0, ${TCL.dark[1].toFixed(2)}, step(fract(hl * 5.3), ${TCL.dark[0].toFixed(2)}));
      alb *= 1.0 + 0.08 * step(erLf.z, 0.06) * step(6.0, ${TCL.R.toFixed(2)} / erW) * bm;
      alb *= mix(0.92, 1.0, smoothstep(0.0, 0.25, erLf.y));
      alb = mix(alb, ${g3(TCL.petioleCol)}, ${TCL.petioleK.toFixed(2)} * (1.0 - bm));
      if (!gl_FrontFacing) alb = mix(alb, ${g3(TCL.under)}, ${TCL.underK.toFixed(2)});
      alb = mix(alb, uAspBurnt * (0.8 + 0.4 * hl), max(erLf.w, collapse * surv));
    }
    #endif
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
    // M4.5 W4: charcoal with alligator texture and a grey ash patina (up-facing and in cooled streaks);
    // only a thin, broken vertical crack network glows (≤ ~15% hot, ≤ ~5% nearly cooled).
    vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    float upF = clamp(dot(normal, upV), 0.0, 1.0);
    float gator = erNoise(vBark * vec2(46.0, 5.0));
    vec3 charC = uCharA * (0.75 + 0.5 * gator) * mix(1.0, 1.35, step(0.35, ndl));
    float ashK = smoothstep(0.25, 0.8, upF) * 0.7 + smoothstep(0.6, 0.85, erFbm(vBark * vec2(9.0, 1.4))) * 0.45 * (1.0 - clamp(crack, 0.0, 1.0));
    charC = mix(charC, uAsh, clamp(ashK, 0.0, 0.8));
    alb = mix(alb, charC, ch);
    float crN = erNoise(vec2(vBark.x * 60.0, vBark.y * 1.5));
    float ridge = 1.0 - abs(2.0 * crN - 1.0);
    float thr = mix(0.95, 0.84, clamp(crack / 1.6, 0.0, 1.0));
    crackMask = smoothstep(thr, thr + 0.03, ridge) * smoothstep(0.35, 0.55, erNoise(vBark * vec2(7.0, 0.7))) * 2.2;
  }
  // Understorey: darkest at the base (protects the fox band, §B.6).
  alb *= mix(0.55, 1.0, smoothstep(0.0, 2.6, vYm));
  // Per-tree value jitter (instanceColor). The fragment stage only sees USE_COLOR in three r18x.
  #if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)
    alb *= vColor.rgb;
  #endif
  {
    // M4.5 W5: far backdrop rows step toward a dark aerial silhouette (B2 one step, B3 two) so the
    // far forest reads as layered blue-grey/plum silhouettes rather than pale fogged cut-outs.
    float dV = length(vViewPosition);
    float far = 0.45 * smoothstep(30.0, 42.0, dV) + 0.55 * smoothstep(50.0, 62.0, dV); // M4.5 T-fix3 P0-1: mid rows (30–48 m) too
    alb *= mix(1.0, ${SKY_ART.IMPOSTOR_CALM_L.toFixed(2)}, far); // M4.5 T-fix W5: far rows −25% L
    alb = mix(alb, mix(uImpC, uImpF, uNear) * 0.42, far * ${SKY_ART.IMPOSTOR.aerialK.toFixed(2)});
  }
  diffuseColor.rgb = alb;
  diffuseColor.a = erCov;
  if (part > 0.5 && part < 1.5) {
    // Glow from inside the crown: strongest toward the trunk, fading to charred outer tips; capped so
    // stacked burning crowns stay orange instead of blooming to cream.
    float inside = mix(1.0, 0.0, smoothstep(0.0, 0.55, rimK));
    float flick = 0.7 + 0.6 * erNoise(vec2(hh * 9.0 + vPart.w, uTime * 3.0));
    // Patchy: glowing pockets between charred needle masses, never a uniformly lit plate.
    // M4.5 T-fix F2: pockets on a coarse noise in height (not per whorl) and a lower cap, so the inner
    // whorl skirts glow as embers instead of reading as stacked teardrop candles.
    float glowPk = smoothstep(0.5, 0.8, erNoise(vec2(vBark.x * 12.0, hh * 7.0 - uTime * 0.4)));
    // M4.95 §10.2: needle bases and twigs glow, tips go black; on leaves only the remaining bases glow.
    float cg = needle > 0.5 ? ${TCN.glowBase.toFixed(2)} + ${(1 - TCN.glowBase).toFixed(2)} * (1.0 - tipT) : 1.0;
    if (vCard.z > 1.5 && vCard.z < 2.5) cg = smoothstep(-0.05, 0.0, erLf.y) * (1.0 - 0.6 * clamp(erLf.y, 0.0, 1.0));
    totalEmissiveRadiance += min(vEm.rgb, vec3(0.42, 0.11, 0.025)) * below * inside * flick * (0.15 + 0.85 * glowPk) * cg;
    // M4.5 T-fix W9: a thin (0.08 high) ember rim rides the scorch front while it climbs.
    // T-fix2: the front height is noise-broken and the rim glows only in sparse pockets, so it never
    // reads as a lit horizontal disc at one whorl.
    float scF = scorch * 1.3 - 0.12 + 0.1 * (erNoise(vec2(vBark.x * 6.0, hh * 3.0)) - 0.5);
    float scRim = smoothstep(scF - 0.08, scF - 0.02, hh) * (1.0 - smoothstep(scF - 0.02, scF + 0.02, hh));
    scRim *= smoothstep(0.55, 0.8, erNoise(vec2(vBark.x * 14.0, hh * 10.0 - uTime * 0.3)));
    totalEmissiveRadiance += vec3(1.0, 0.25, 0.05) * 0.35 * scRim * clamp(4.0 * scorch * (1.0 - scorch), 0.0, 1.0) * (1.0 - below);
    // Sun rim / backlight (owner refs): warm yellow-green on silhouette edges facing the sun's side,
    // strongest at the branch tips; the rim is what sells the needles as light-catching volume.
    {
      vec3 V = normalize(vViewPosition);
      float edge = pow(1.0 - clamp(abs(dot(normal, V)), 0.0, 1.0), 2.0);
      float sunSide = clamp(dot(normal, sunV) * 0.6 + 0.5, 0.0, 1.0);
      float back = clamp(-sunV.z * 0.5 + 0.5, 0.0, 1.0);
      #ifdef ER_ASPEN
        // M4.95 §8.4: light through the leaves toward the painted sun (replaces the M4.5 edge rim, which haloed).
        vec3 Lb = normalize((viewMatrix * vec4(normalize(vec3(uSunDir.x, uSunDir.y, ${BL.backZ.toFixed(2)})), 0.0)).xyz);
        float sb = smoothstep(-0.1, 0.5, dot(-V, Lb));
        float sideB = clamp(dot(normalize(normal.xy + vec2(1e-5)), normalize(Lb.xy)) * 0.5 + 0.5, 0.0, 1.0);
        float bmB = vCard.z > 1.5 ? smoothstep(-0.05, 0.0, erLf.y) : 0.0;
        float tr = uAspTrans * uSunK * sb * mix(0.35, 1.0, sideB) * mix(1.0, 0.45, ndl) * bmB * (1.0 - uNear) * (1.0 - below) * (1.0 - scorch) * (1.0 - collapse) * (1.0 - step(9.5, vPart.w));
        totalEmissiveRadiance += min(tr, ${BL.cap.toFixed(2)}) * uAspBack;
      #else
      totalEmissiveRadiance += uSunlit * uSunK * (1.0 - uNear) * edge * sunSide * (0.35 + 0.65 * back) * rimK * 0.42 * (1.0 - below) * (1.0 - scorch) * erRimM;
      #endif
    }
    if (uTrans > 0.0) {
      vec3 V = normalize(vViewPosition);
      float tr = erTrans(uFireL0, V, normal) + erTrans(uFireL1, V, normal);
      totalEmissiveRadiance += uFireCol * tr * 0.22 * rimK * uTrans * (1.0 - collapse) * (1.0 - below) * (1.0 - 0.6 * scorch);
    }
  } else {
    totalEmissiveRadiance += min(vEm.rgb, vec3(1.6)) * crackMask * min(crack, 1.0);
    // Faint fire-side rim on charred trunks so they read against the glow.
    if (uTrans > 0.0) {
      vec3 V = normalize(vViewPosition);
      totalEmissiveRadiance += uFireCol * erTrans(uFireL0, V, normal) * 0.12 * step(0.001, burn);
    }
  }
}
`;

const RIM = SKY_ART.SKY_ANCHOR.rim;
const RIM_COL = liveColor(() => RIM.col);
/**
 * M4.94 W15 rim (design spec §3): a warm, albedo-tinted Fresnel edge on the sun side of near crowns (gameplay
 * row and B1), capped at `cap` and at a share of the pixel's direct sun light (so never in shadow or on the
 * shaded half), off in fire and while burning. Added after the lights, before the outgoing sum.
 */
const RIM_BODY = (): string => /* glsl */ `
#include <aomap_fragment>
if (uRimK > 0.0 && vPart.x > 0.5 && vPart.x < 1.5) {
  vec3 erV = normalize(vViewPosition);
  vec3 erLh = normalize((viewMatrix * vec4(normalize(vec3(uSunDir.x, 0.5 * uSunDir.y, 0.0)), 0.0)).xyz);
  float erFr = pow(1.0 - clamp(abs(dot(normal, erV)), 0.0, 1.0), ${RIM.pow.toFixed(1)});
  float erFade = (1.0 - uNear) * (1.0 - smoothstep(16.0, 24.0, vErDepth)) * (1.0 - vT0.x) * step(vEm.w, 0.001);
  vec3 erRim = vec3(${RIM_COL().r.toFixed(4)}, ${RIM_COL().g.toFixed(4)}, ${RIM_COL().b.toFixed(4)}) * (0.5 + 0.5 * diffuseColor.rgb) * uRimK * erFr * clamp(dot(normal, erLh), 0.0, 1.0) * erFade;
  float erCap = min(${RIM.cap.toFixed(2)}, ${RIM.capVsSun.toFixed(2)} * luma(reflectedLight.directDiffuse));
  totalEmissiveRadiance += clamp(erRim, vec3(0.0), vec3(max(erCap, 0.0))) * erRimM;
}
`;

const DEPTH_DECL = (): string => /* glsl */ `
varying vec4 vPart;
varying vec4 vT0;
varying vec4 vCard;
${NOISE_GLSL}
${COVERAGE_GLSL}
${CARD_GLSL()}
`;

/**
 * M4.95 §11: shadow casters alpha-test the same patterns (bold-free, fixed fallback, no teeth) at coverage 0.5,
 * so needle sprays and leaf clusters cast dappled shadows instead of quads.
 */
const DEPTH_BODY = /* glsl */ `
{
  vec2 erFw = fwidth(vCard.xy);
  if (vCard.z > 0.5 && vPart.x > 0.5 && vPart.x < 1.5) {
    float sd, w;
    if (vCard.z < 1.5) {
      vec3 n;
      w = max(erFw.y, erFw.x * ER_NA);
      sd = erNeedleSD(vCard.xy, vCard.w, 1.0, vec2(${TCN.fallback.a2c[0].toFixed(2)}, ${TCN.fallback.a2c[1].toFixed(2)}), erFw.y * ER_NR, 1.0 - ${TCN.burnShrink[1].toFixed(2)} * vT0.z, vec2(erFw.y, ${TCN.fallbackTeeth.px[1].toFixed(1)}), n);
      if (vT0.z > 0.95) sd = -1.0;
    } else if (vCard.z > 2.5) {
      vec3 n;
      w = 1.0;
      sd = erCrownSD(vCard.xy, vCard.w, erFw, ${CR.teethPx[1].toFixed(1)}, 1.0 - ${CR.burnShrink[1].toFixed(2)} * vT0.z, n);
      if (vT0.z > 0.95) sd = -1.0;
    } else {
      vec4 lf;
      w = max(erFw.x, erFw.y);
      float burnK = max(max(vT0.x * ${TCB.scorchK.toFixed(2)}, vT0.y), vT0.z * 1.8);
      #ifdef ER_ASPEN
        burnK = mix(burnK, min(burnK, 0.37), step(9.5, vPart.w));
      #endif
      sd = erLeafSD(vCard.xy, vCard.w, burnK, 0.0, 1.0, lf);
    }
    if (erCoverageW(sd, w) < ${TCC.shadow.toFixed(2)}) discard;
  }
}
`;

const NORMAL_BEGIN = /* glsl */ `
float faceDirection = 1.0;
vec3 normal = normalize(vNormal);
// Crown tiers face the camera: shade them as a cone (lateral fraction → view x, a little up-tilt).
if (vCard.z > 2.5) {
  float erS = sign(vCard.x - 0.5) * erN.x;
  normal = normalize(vec3(erS, ${CR.normalUp.toFixed(2)}, sqrt(max(1.0 - erS * erS, 0.0)) + 0.05));
}
vec3 nonPerturbedNormal = normal;
`;

/** Patch a tree program's vertex stage (shared by the colour and the shadow-depth materials). */
function patchVertex(shader: WebGLProgramParametersWithUniforms, s: TreeShared): void {
  shader.uniforms.uTime = s.uTime;
  shader.uniforms.uWind = s.uWind;
  shader.uniforms.uGust = s.uGust;
  shader.uniforms.uSwayZ = s.uSwayZ;
  shader.uniforms.uFlutter = s.uFlutter;
  shader.uniforms.uA2C = s.uA2C;
  shader.vertexShader = VERT_DECL + shader.vertexShader.replace('#include <begin_vertex>', VERT_BODY());
}

const lin = (hex: number): Color => new Color(hex);

/** The tree rows' far fog cut on a depth-fogged fragment shader (M96-6: the far floor shares it, so it is never fogged more than its trees). */
export const farFogCut = (frag: string): string =>
  frag.replace('float erF = min(', `float erF = (1.0 - ${TREE_MATERIAL_3D.TREE_FAR_FOG_CUT.toFixed(2)} * smoothstep(30.0, 62.0, vErDepth)) * min(`);

export function treeMaterial(fog: FogUniforms, species: Species, s: TreeShared): MeshLambertMaterial {
  const sp = TREE_ART.TREE[species];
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
    uChar: { value: lin(TREE_ART.TREE.char) },
    uBurn: { value: lin(0x3a2418) },
    uAspBurnt: { value: lin(TREE_ART.ASPEN.burnt) },
    uAspBack: { value: lin(TREE_ART.ASPEN.backlit) },
    uCharA: { value: lin(GROUND_ART.CHAR.albedo) },
    uAsh: { value: lin(GROUND_ART.CHAR.ash) },
    uImpC: { value: lin(SKY_ART.IMPOSTOR.aerialCalm) },
    uImpF: { value: lin(SKY_ART.IMPOSTOR.aerialFire) },
  };
  m.onBeforeCompile = (shader) => {
    applyDepthFog(shader, fog);
    // M4.5 T-fix3 P0-1: mid/far rows take less depth fog (−TREE_FAR_FOG_CUT by 62 m) so they stay
    // darker than the unfogged ridge silhouettes behind them (no pale paper cut-outs at 30–48 m).
    shader.fragmentShader = farFogCut(shader.fragmentShader);
    patchVertex(shader, s);
    Object.assign(shader.uniforms, u);
    shader.uniforms.uNear = s.uNear;
    shader.uniforms.uBark = s.uBark;
    shader.uniforms.uTrans = s.uTrans;
    shader.uniforms.uSunK = s.uSunK;
    shader.uniforms.uSunDir = s.uSunDir;
    shader.uniforms.uRimK = s.uRimK;
    shader.uniforms.uFireL0 = s.uFireL0;
    shader.uniforms.uFireL1 = s.uFireL1;
    shader.uniforms.uFireCol = s.uFireCol;
    shader.uniforms.uAspTrans = s.uAspTrans;
    shader.vertexShader = define + shader.vertexShader;
    shader.fragmentShader = define + shader.fragmentShader.replace('#include <normal_fragment_begin>', NORMAL_BEGIN).replace('#include <logdepthbuf_fragment>', CARD_BODY).replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${FRAG_DECL()}`).replace('#include <emissivemap_fragment>', FRAG_BODY()).replace('#include <aomap_fragment>', RIM_BODY());
  };
  m.customProgramCacheKey = () => `er-tree-m495-${species}`;
  return m;
}

/** Shadow-map depth material with the same sway / collapse / stub deformation. */
export function treeDepthMaterial(species: Species, s: TreeShared): MeshDepthMaterial {
  const m = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide });
  const define = species === 'aspen' ? '#define ER_ASPEN\n' : '';
  m.onBeforeCompile = (shader) => {
    patchVertex(shader, s);
    shader.vertexShader = define + shader.vertexShader;
    shader.fragmentShader = define + shader.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${DEPTH_DECL()}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${DEPTH_BODY}`);
  };
  m.customProgramCacheKey = () => `er-tree-depth-m495-${species}`;
  return m;
}

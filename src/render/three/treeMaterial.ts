import { Color, DoubleSide, MeshDepthMaterial, MeshLambertMaterial, RGBADepthPacking, Vector3, Vector4, type WebGLProgramParametersWithUniforms } from 'three';
import { ART } from '../../config';
import { LUMA_GLSL } from './colorMath';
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
  /** M4.94 W15: sun-side rim strength on near crowns (tier: High 0.28, Medium 0.18, Low 0). */
  uRimK: { value: number };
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
    uSunDir: { value: new Vector3(...ART.LIGHT.dir).normalize() },
    uSunK: { value: 1 },
    uRimK: { value: 0 },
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
varying vec3 vLp;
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
${NOISE_GLSL}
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
  // M4.5 T-fix: a soft, noise-broken ignition front (a hard 0.06 edge read as a flat orange slab).
  float below = (1.0 - smoothstep(vEm.w - 0.2, vEm.w + 0.02, hh + 0.12 * (erNoise(vec2(vBark.x * 9.0, hh * 5.0)) - 0.5))) * step(0.001, vEm.w);
  if (part > 0.5 && part < 1.5) {
    vec3 base = mix(uBase, uNearBase, uNear);
    vec3 tip = mix(uTip, uNearTip, uNear);
    vec3 inner = mix(uInner, uNearBase * 0.75, uNear);
    alb = mix(inner, base, rimK);
    alb = mix(alb, tip, smoothstep(0.55, 1.0, hh) * 0.6 + rimK * 0.25);
    float sunK = ndl * (0.5 + 0.5 * rimK);
    alb = mix(alb, mix(uSunlit, tip, uNear), sunK * 0.55 * uSunK);
    // M4.5 W9 scorch: one wide, soft bottom-up wipe (rims lead slightly) to a muted brown; inner faces
    // stay darker so whorls read as volume, never as orange/black stripes.
    // M4.5 T-fix W9: the front is pure world height (y / treeH, no rim lead) with a 0.35 smoothstep,
    // and the scorch colour has no per-rim multiply, so whorls can never band.
    float front = scorch * 1.3;
    float sw = (1.0 - smoothstep(front - 0.35, front, hh)) * step(0.001, scorch);
    vec3 sc = mix(uSc0, uSc1, smoothstep(0.0, 1.0, hh / max(0.05, front)) * 0.7);
    sc = erSatCap(sc * 0.85, ${ART.ASPEN.scorchSat.toFixed(2)});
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
      // M4.5 W3: leafy lobes: per-lobe value, leaf flecks, and silhouette erosion that eats the lobes
      // as they burn (survivors keep their shape and turn to shrivelled charred clumps).
      float surv = step(9.5, vPart.w);
      alb *= 0.88 + 0.24 * erHash(vec2(vPart.w, 3.1));
      float lf = erNoise(vLp.xy * 90.0 + vLp.z * 53.0);
      alb *= 0.84 + 0.32 * lf;
      vec3 V = normalize(vViewPosition);
      float ed = 1.0 - abs(dot(normal, V));
      float burnE = max(burn * below, collapse) * (1.0 - surv);
      float ln = erNoise(vLp.xy * 60.0 + vLp.z * 37.0);
      if (ed * ed * (0.55 + ln) > mix(1.0 - ${ART.ASPEN.edge.toFixed(2)}, 0.08, burnE)) discard;
      alb = mix(alb, uAspBurnt * (0.8 + 0.4 * lf), collapse * surv);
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
    alb *= mix(1.0, ${ART.IMPOSTOR_CALM_L.toFixed(2)}, far); // M4.5 T-fix W5: far rows −25% L
    alb = mix(alb, mix(uImpC, uImpF, uNear) * 0.42, far * ${ART.IMPOSTOR.aerialK.toFixed(2)});
  }
  diffuseColor.rgb = alb;
  if (part > 0.5 && part < 1.5) {
    // Glow from inside the crown: strongest toward the trunk, fading to charred outer tips; capped so
    // stacked burning crowns stay orange instead of blooming to cream.
    float inside = mix(1.0, 0.0, smoothstep(0.0, 0.55, rimK));
    float flick = 0.7 + 0.6 * erNoise(vec2(hh * 9.0 + vPart.w, uTime * 3.0));
    // Patchy: glowing pockets between charred needle masses, never a uniformly lit plate.
    // M4.5 T-fix F2: pockets on a coarse noise in height (not per whorl) and a lower cap, so the inner
    // whorl skirts glow as embers instead of reading as stacked teardrop candles.
    float glowPk = smoothstep(0.5, 0.8, erNoise(vec2(vBark.x * 12.0, hh * 7.0 - uTime * 0.4)));
    totalEmissiveRadiance += min(vEm.rgb, vec3(0.42, 0.11, 0.025)) * below * inside * flick * (0.15 + 0.85 * glowPk);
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
        // M4.5 W3: aspen leaves are thin; the backlit rim is stronger and warmer.
        totalEmissiveRadiance += uAspBack * uSunK * (1.0 - uNear) * edge * sunSide * (0.35 + 0.65 * back) * (0.3 + rimK) * 0.42 * ${ART.ASPEN.backK.toFixed(2)} * (1.0 - below) * (1.0 - scorch) * (1.0 - collapse);
      #else
      totalEmissiveRadiance += uSunlit * uSunK * (1.0 - uNear) * edge * sunSide * (0.35 + 0.65 * back) * rimK * 0.42 * (1.0 - below) * (1.0 - scorch);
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

const RIM = ART.SKY_ANCHOR.rim;
const RIM_COL = new Color(RIM.col);
/**
 * M4.94 W15 rim (design spec §3): a warm, albedo-tinted Fresnel edge on the sun side of near crowns (gameplay
 * row and B1), capped at `cap` and at a share of the pixel's direct sun light (so never in shadow or on the
 * shaded half), off in fire and while burning. Added after the lights, before the outgoing sum.
 */
const RIM_BODY = /* glsl */ `
#include <aomap_fragment>
if (uRimK > 0.0 && vPart.x > 0.5 && vPart.x < 1.5) {
  vec3 erV = normalize(vViewPosition);
  vec3 erLh = normalize((viewMatrix * vec4(normalize(vec3(uSunDir.x, 0.5 * uSunDir.y, 0.0)), 0.0)).xyz);
  float erFr = pow(1.0 - clamp(abs(dot(normal, erV)), 0.0, 1.0), ${RIM.pow.toFixed(1)});
  float erFade = (1.0 - uNear) * (1.0 - smoothstep(16.0, 24.0, vErDepth)) * (1.0 - vT0.x) * step(vEm.w, 0.001);
  vec3 erRim = vec3(${RIM_COL.r.toFixed(4)}, ${RIM_COL.g.toFixed(4)}, ${RIM_COL.b.toFixed(4)}) * (0.5 + 0.5 * diffuseColor.rgb) * uRimK * erFr * clamp(dot(normal, erLh), 0.0, 1.0) * erFade;
  float erCap = min(${RIM.cap.toFixed(2)}, ${RIM.capVsSun.toFixed(2)} * luma(reflectedLight.directDiffuse));
  totalEmissiveRadiance += clamp(erRim, vec3(0.0), vec3(max(erCap, 0.0)));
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

/** Share of depth fog removed from tree rows beyond ~62 m (value stays below the ridges). */
const TREE_FAR_FOG_CUT = 0.6;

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
    uAspBurnt: { value: lin(ART.ASPEN.burnt) },
    uAspBack: { value: lin(ART.ASPEN.backlit) },
    uCharA: { value: lin(ART.CHAR.albedo) },
    uAsh: { value: lin(ART.CHAR.ash) },
    uImpC: { value: lin(ART.IMPOSTOR.aerialCalm) },
    uImpF: { value: lin(ART.IMPOSTOR.aerialFire) },
  };
  m.onBeforeCompile = (shader) => {
    applyDepthFog(shader, fog);
    // M4.5 T-fix3 P0-1: mid/far rows take less depth fog (−TREE_FAR_FOG_CUT by 62 m) so they stay
    // darker than the unfogged ridge silhouettes behind them (no pale paper cut-outs at 30–48 m).
    shader.fragmentShader = shader.fragmentShader.replace(
      'float erF = min(',
      `float erF = (1.0 - ${TREE_FAR_FOG_CUT.toFixed(2)} * smoothstep(30.0, 62.0, vErDepth)) * min(`,
    );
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
    shader.vertexShader = define + shader.vertexShader;
    shader.fragmentShader = define + shader.fragmentShader.replace('#include <normal_fragment_begin>', NORMAL_BEGIN).replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${FRAG_DECL}`).replace('#include <emissivemap_fragment>', FRAG_BODY).replace('#include <aomap_fragment>', RIM_BODY);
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

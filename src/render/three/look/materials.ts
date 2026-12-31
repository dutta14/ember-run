import { BackSide, Color, MeshBasicMaterial, MeshLambertMaterial, Vector2, Vector3 } from 'three';
import { ACTOR_ART } from '../../../config/look/actors/shared';
import { applyDepthFog, type ActorUniforms, type FogUniforms } from '../materials';
import { hexLin, LUMA_GLSL } from '../colorMath';
import type { ActorLook, LookSpec, LookUniforms } from './types';

/**
 * ActorLook materials (spec §2): the lit body (warm and cool Fresnel rims, adaptive backlit edge, capped
 * lift) and the coat-tinted contour hull whose width is in screen pixels, so it never fattens with zoom.
 */

/** Clip-space units per CSS px (2 / CSS size), shared by every contour; the renderer sets it on resize. */
const LOOK_VIEW = { uPxToClip: { value: new Vector2(2 / 1280, 2 / 720) } };
export function setLookViewport(cssW: number, cssH: number): void {
  LOOK_VIEW.uPxToClip.value.set(2 / Math.max(1, cssW), 2 / Math.max(1, cssH));
}

const lin = (hex: number): Color => {
  const c = hexLin(hex);
  return new Color(c[0], c[1], c[2]);
};

function createUniforms(spec: LookSpec): LookUniforms {
  const G = ACTOR_ART.LOOK.leg;
  return {
    uWarmCol: { value: lin(ACTOR_ART.LOOK.warm.col[0]) },
    uWarmPow: { value: 3 },
    uWarmI: { value: 0 },
    uCoolCol: { value: lin(ACTOR_ART.LOOK.cool.col[0]) },
    uCoolPow: { value: 3 },
    uCoolI: { value: 0 },
    uFireDirV: { value: new Vector3(-1, 0.2, 0).normalize() },
    uBacklit: { value: 0 },
    uLift: { value: ACTOR_ART.LOOK.lift[0] },
    uSoak: { value: 0 },
    uContourPx: { value: ACTOR_ART.LOOK.contour.px[0] },
    uContourA: { value: ACTOR_ART.LOOK.contour.alpha[0] },
    uContourK: { value: ACTOR_ART.LOOK.contour.k[0] },
    uLegCol: { value: lin(G.col) },
    uLegPow: { value: G.pow },
    uLegI: { value: 0 },
    uLegH: { value: new Vector2(G.h[0] * spec.length, G.h[1] * spec.length) },
    uErFeet: { value: new Vector2(0, 1) },
  };
}

const LIT_DECL = /* glsl */ `
uniform vec3 uWarmCol;
uniform float uWarmPow;
uniform float uWarmI;
uniform vec3 uCoolCol;
uniform float uCoolPow;
uniform float uCoolI;
uniform vec3 uFireDirV;
uniform float uBacklit;
uniform vec3 uBacklitCol;
uniform float uLift;
uniform float uSoak;
uniform vec4 uEmber;
uniform vec3 uEmberCol;
uniform vec3 uSoakCol;
uniform vec3 uLegCol;
uniform float uLegPow;
uniform float uLegI;
uniform vec2 uLegH;
varying float vErLeg;
`;
// Height above the feet in animal-local units, for the lower-leg rim (after skinning and instancing).
const LIT_VERT_DECL = /* glsl */ `
varying float vErLeg;
#ifdef USE_INSTANCING
attribute vec2 aErFeet;
#else
uniform vec2 uErFeet;
#endif
`;
const LIT_VERT_BODY = /* glsl */ `
#include <project_vertex>
{
  vec4 erW = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  erW = modelMatrix * instanceMatrix * erW;
  vErLeg = (erW.y - aErFeet.x) / max(aErFeet.y, 1e-3);
#else
  erW = modelMatrix * erW;
  vErLeg = (erW.y - uErFeet.x) / max(uErFeet.y, 1e-3);
#endif
}
`;
// R2 warm rim toward the fire, R3 cool rim toward the sky, R5a backlit edge; the rim sum is clamped to
// luminance 0.85 pre-tone-map so no animal glows or blooms (spec §4).
/**
 * The rim, ember and contour values the actor shaders inline (P16, M9.985 decision 25): read when a material is patched,
 * not when this module loads, so a rebuilt look draws the live value. They join the program key, so a changed value
 * compiles its own program instead of reusing one with the old text.
 */
function inlined(): { sheenPow: string; sheenI: string; emberR: string; emberI: string; maxL: string } {
  const L = ACTOR_ART.LOOK;
  return { sheenPow: L.soak.sheenPow.toFixed(2), sheenI: L.soak.sheenI.toFixed(3), emberR: L.ember.r.toFixed(3), emberI: L.ember.i.toFixed(3), maxL: L.contour.maxL.toFixed(3) };
}

const litBody = (v: ReturnType<typeof inlined>): string => /* glsl */ `
#include <emissivemap_fragment>
{
  vec3 erV = normalize(vViewPosition);
  float erFres = 1.0 - clamp(dot(normal, erV), 0.0, 1.0);
  vec3 erUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float erNu = dot(normal, erUp);
  // A1 fix round: no rim on down-facing surfaces (the pale stroke on bellies and legs at 2x); sky light
  // only reaches up-facing edges, fire light anything not facing the ground.
  float erWarm = pow(erFres, uWarmPow) * clamp(dot(normal, uFireDirV) * 0.7 + 0.3, 0.0, 1.0) * smoothstep(-0.55, 0.05, erNu);
  float erCool = pow(erFres, uCoolPow) * smoothstep(-0.3, 0.6, erNu);
  vec3 erRim = uWarmCol * erWarm * uWarmI + uCoolCol * erCool * uCoolI + uBacklitCol * pow(erFres, 4.0) * uBacklit;
  erRim += uSoakCol * pow(erFres, ${v.sheenPow}) * ${v.sheenI} * uSoak;
  // A1-16: a cool rim on the lower legs in fire (legs, not paw soles), so dark legs part from orange ground.
  erRim += uLegCol * pow(erFres, uLegPow) * uLegI * (1.0 - smoothstep(uLegH.x, uLegH.y, vErLeg)) * smoothstep(-0.9, -0.3, erNu);
  erRim *= min(1.0, 0.85 / max(luma(erRim), 1e-4));
  totalEmissiveRadiance += erRim + diffuseColor.rgb * uLift;
  float erD = length(-vViewPosition - (viewMatrix * vec4(uEmber.xyz, 1.0)).xyz);
  float erE = 1.0 - clamp(erD / ${v.emberR}, 0.0, 1.0);
  totalEmissiveRadiance += uEmberCol * ${v.emberI} * erE * erE * uEmber.w;
}
`;

export type Ember = Pick<ActorUniforms, 'uEmber' | 'uEmberCol'>;

/** Give `m` the actor lit patch (fog, rims, lift, soak, ember, leg rim) on `u`; also used for adapted authored materials. */
export function patchLit(m: MeshLambertMaterial, fog: FogUniforms, u: LookUniforms, ember: Ember, key: string): MeshLambertMaterial {
  const backlitCol = { value: lin(ACTOR_ART.LOOK.backlit.col) };
  const soakCol = { value: lin(ACTOR_ART.LOOK.soak.cool) };
  const v = inlined();
  const body = litBody(v);
  m.onBeforeCompile = (shader) => {
    // Actors take a third of the depth/smoke fog and a quarter of the veil (decision 6, spec §4).
    applyDepthFog(shader, fog, 0.35, 0.25);
    Object.assign(shader.uniforms, u, { uBacklitCol: backlitCol, uSoakCol: soakCol, uEmber: ember.uEmber, uEmberCol: ember.uEmberCol });
    shader.vertexShader = LIT_VERT_DECL + shader.vertexShader.replace('#include <project_vertex>', LIT_VERT_BODY);
    shader.fragmentShader =
      LUMA_GLSL +
      LIT_DECL +
      shader.fragmentShader
        .replace('#include <emissivemap_fragment>', body)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - 0.28 * uSoak;');
  };
  m.customProgramCacheKey = () => `er-actor2-${key}|${v.sheenPow},${v.sheenI},${v.emberR},${v.emberI}`;
  return m;
}

function litMaterial(fog: FogUniforms, u: LookUniforms, ember: Ember, key: string): MeshLambertMaterial {
  return patchLit(new MeshLambertMaterial({ flatShading: true, vertexColors: true }), fog, u, ember, key);
}

// R1: offset the projected hull by `uContourPx` CSS px along the clip-space smoothed normal (DPR built in).
const CONTOUR_VERT_DECL = /* glsl */ `
uniform float uContourPx;
uniform vec2 uPxToClip;
attribute vec3 outlineNormal;
`;
const CONTOUR_VERT_BODY = /* glsl */ `
#include <project_vertex>
{
  vec3 erN = outlineNormal;
#ifdef USE_SKINNING
  // A2-7: bend the offset direction with the bone, or bent legs and the tail tip get a displaced line.
  erN = (skinMatrix * vec4(erN, 0.0)).xyz;
#endif
#ifdef USE_INSTANCING
  // Inverse-transpose: legs are non-uniformly scaled parts, and a plain mat3 skews the offset off the edge.
  erN = transpose(inverse(mat3(instanceMatrix))) * erN;
#endif
  vec3 erNV = normalMatrix * erN;
  vec2 erNC = (projectionMatrix * vec4(erNV, 0.0)).xy;
  float erL = length(erNC);
  if (erL > 1e-5) gl_Position.xy += (erNC / erL) * uContourPx * uPxToClip * gl_Position.w;
}
`;
// Coat-tinted, never black: coat × k, its luminance clamped to maxL; calm softens toward the coat's own shade.
const contourFrag = (maxL: string): string => /* glsl */ `
#include <color_fragment>
{
  vec3 erC = diffuseColor.rgb * uContourK;
  erC *= min(1.0, ${maxL} / max(luma(erC), 1e-4));
  diffuseColor.rgb = mix(diffuseColor.rgb * 0.42, erC, uContourA);
}
`;

/** Give `m` (a back-face basic material) the screen-px contour patch on `u`; also used for adapted authored materials. */
export function patchContour(m: MeshBasicMaterial, u: LookUniforms, key: string): MeshBasicMaterial {
  const { maxL } = inlined();
  const frag = contourFrag(maxL);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uContourPx = u.uContourPx;
    shader.uniforms.uContourA = u.uContourA;
    shader.uniforms.uContourK = u.uContourK;
    shader.uniforms.uPxToClip = LOOK_VIEW.uPxToClip;
    shader.vertexShader = CONTOUR_VERT_DECL + shader.vertexShader.replace('#include <project_vertex>', CONTOUR_VERT_BODY);
    shader.fragmentShader = LUMA_GLSL + 'uniform float uContourA;\nuniform float uContourK;\n' + shader.fragmentShader.replace('#include <color_fragment>', frag);
  };
  m.customProgramCacheKey = () => `er-contour-${key}|${maxL}`;
  return m;
}

function contourMaterial(u: LookUniforms, key: string): MeshBasicMaterial {
  return patchContour(new MeshBasicMaterial({ color: 0xffffff, vertexColors: true, side: BackSide, fog: false }), u, key);
}

/** One family's look. `contour: false` for families drawn with no line (the decorative parent owl). */
export function createActorLook(fog: FogUniforms, spec: LookSpec, ember: Ember, key: string, contour = true): ActorLook {
  const uniforms = createUniforms(spec);
  const lit = litMaterial(fog, uniforms, ember, key);
  const line = contour ? contourMaterial(uniforms, key) : null;
  return {
    key,
    spec,
    uniforms,
    lit,
    contour: line,
    backdropA: 0,
    backdropOn: false,
    backlit: 0,
    shadowA: ACTOR_ART.LOOK.shadow.a[0],
    smokeK: 0,
    dispose() {
      lit.dispose();
      line?.dispose();
    },
  };
}

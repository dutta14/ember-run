import { DoubleSide, MeshLambertMaterial } from 'three';
import { ROCK_OUTCROP_3D, ROCK_OUTCROP_COLORS_3D } from '../../../config/look/three/refuges';
import { applyDepthFog, type FogUniforms } from '../materials';
import { liveColor } from '../liveColor';

/** The shader detail's lichen speckle (the same colour as the outcrop's pinned `C_LICHEN[0]`). */
const LICHEN = liveColor(() => ROCK_OUTCROP_COLORS_3D.lichen.yellow);

/**
 * The rock refuge's material (M9.98 decision 67): smooth-shaded Lambert over the vertex paint, with `aEm` self-light
 * and, with `detail` (High and Medium), procedural stone detail from 3D value noise in world space (the rock is built
 * in world metres, so it never swims): fine grain and speckle, lichen patches on bare rock, mottling inside the moss
 * mask (`aEm.w`) and a small normal bump from the same noise. No textures. On Low it is the vertex paint alone.
 */
const f = (v: number): string => v.toFixed(3);

const VERT_DECL = /* glsl */ `
attribute vec4 aEm;
varying vec4 vEm;
varying vec3 vRockP;
`;
const VERT_BODY = /* glsl */ `
#include <begin_vertex>
vEm = aEm;
vRockP = position;
`;

function fragDecl(detail: boolean): string {
  const decl = /* glsl */ `
varying vec4 vEm;
varying vec3 vRockP;
`;
  if (!detail) return decl;
  return (
    decl +
    /* glsl */ `
uniform vec3 uLichen;
float rkHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float rkNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 u = fract(x);
  u = u * u * (3.0 - 2.0 * u);
  return mix(
    mix(mix(rkHash(i), rkHash(i + vec3(1, 0, 0)), u.x), mix(rkHash(i + vec3(0, 1, 0)), rkHash(i + vec3(1, 1, 0)), u.x), u.y),
    mix(mix(rkHash(i + vec3(0, 0, 1)), rkHash(i + vec3(1, 0, 1)), u.x), mix(rkHash(i + vec3(0, 1, 1)), rkHash(i + vec3(1, 1, 1)), u.x), u.y),
    u.z);
}
`
  );
}

function colorBody(): string {
  const O = ROCK_OUTCROP_3D;
  return /* glsl */ `
#include <color_fragment>
{
  // Bright enough to be outside the dark interior: the detail never lights the mouth.
  float rkLit = smoothstep(0.01, 0.05, dot(diffuseColor.rgb, vec3(0.333)));
  vec3 q = vRockP * ${f(O.GRAIN_FREQ)};
  float g = 0.6 * rkNoise(q) + 0.4 * rkNoise(q * 2.3 + 5.1);
  diffuseColor.rgb *= 1.0 + ${f(O.GRAIN_K)} * (g - 0.5) * 2.0 * rkLit;
  float sp = smoothstep(0.8, 0.86, rkNoise(q * 4.1 + 1.7));
  diffuseColor.rgb *= 1.0 - ${f(O.SPECK_K)} * sp * rkLit;
  float rock = (1.0 - vEm.w) * rkLit;
  float li = smoothstep(0.64, 0.78, rkNoise(vRockP * ${f(O.LICHEN_FREQ)} + 7.3));
  diffuseColor.rgb = mix(diffuseColor.rgb, uLichen * (0.75 + 0.5 * g) * 0.45, ${f(O.LICHEN_K)} * li * rock);
  float mo = smoothstep(0.3, 0.75, rkNoise(q * 0.7 + 3.1));
  diffuseColor.rgb *= 1.0 + vEm.w * (mo - 0.5) * 0.35;
}
`;
}

function bumpBody(): string {
  const O = ROCK_OUTCROP_3D;
  return /* glsl */ `
#include <normal_fragment_maps>
{
  // A slight facet hint: the triangle's own normal blended in, so the rounded stone keeps a chiselled edge.
  vec3 rkF = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
  if (dot(rkF, normal) < 0.0) rkF = -rkF;
  normal = normalize(mix(normal, rkF, ${f(O.FACET_K)}));
  // The bump's height is one noise read, differentiated in screen space (decision 71: was four reads per pixel).
  float rkH = ${f((O.BUMP_K * 0.25) / O.BUMP_FREQ)} * (1.0 - 0.6 * vEm.w) * rkNoise(vRockP * ${f(O.BUMP_FREQ)});
  vec3 rkSx = dFdx(-vViewPosition);
  vec3 rkSy = dFdy(-vViewPosition);
  vec3 rkR1 = cross(rkSy, normal);
  vec3 rkR2 = cross(normal, rkSx);
  float rkDet = dot(rkSx, rkR1);
  vec3 rkG = sign(rkDet) * (dFdx(rkH) * rkR1 + dFdy(rkH) * rkR2);
  normal = normalize(abs(rkDet) * normal - rkG);
}
`;
}

const EM_BODY = /* glsl */ `
#include <emissivemap_fragment>
totalEmissiveRadiance += vEm.rgb;
`;

/** The rock material on a tier: with shader `detail` (High, Medium) or the vertex paint alone (Low). */
export function rockMaterial(fog: FogUniforms, detail: boolean): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, flatShading: false });
  const lichen = { value: LICHEN() };
  m.onBeforeCompile = (shader) => {
    applyDepthFog(shader, fog);
    shader.uniforms.uLichen = lichen;
    shader.vertexShader = VERT_DECL + shader.vertexShader.replace('#include <begin_vertex>', VERT_BODY);
    let frag = shader.fragmentShader.replace('#include <emissivemap_fragment>', EM_BODY);
    if (detail)
      frag = frag
        .replace('#include <color_fragment>', colorBody())
        .replace('#include <normal_fragment_maps>', bumpBody());
    shader.fragmentShader = fragDecl(detail) + frag;
  };
  m.customProgramCacheKey = () => `er-rock-${detail ? 'detail' : 'plain'}`;
  return m;
}

import { BufferGeometry, Color, ConeGeometry, CylinderGeometry, type Camera, MeshLambertMaterial, Vector3 } from 'three';
import { ART } from '../../config';
import { mergeOwned } from './geometry';
import { applyDepthFog, NOISE_GLSL, type FogUniforms } from './materials';

/**
 * Foreground trunks (owner bug, M3.5): near trees framing the shot, never a slab across it.
 *
 * Clearance is in SCREEN space: a trunk may only live in the outer band at each side of the
 * frame (|NDC x| ≥ FG_BAND), thinning smoothly to nothing as its inner edge approaches the
 * central band, and it also clears the fox wherever the fox is on screen.
 */

/** Inner edge of the central keep-out band in NDC (|x| < 0.64 = the central 64% of the width). */
export const FG_BAND = 0.66;
/** NDC over which a trunk grows from nothing to full width outside the band. */
export const FG_BAND_RAMP = 0.12;
/** Fox keep-out (NDC from the fox's screen x to the trunk's near edge) and its ramp. */
export const FG_FOX_NDC = 0.14;
export const FG_FOX_NDC_RAMP = 0.1;

function smooth01(a: number, b: number, x: number): number {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
}

/**
 * Width scale 0..1 for a trunk whose silhouette centre is at NDC `cx` with full half-width
 * `hw` (NDC), given the fox at NDC `foxX`. Thinning only narrows the trunk about its centre,
 * so whenever the result is > 0 the drawn inner edge is at least FG_BAND from the centre.
 */
export function fgTrunkScreenScale(cx: number, hw: number, foxX: number): number {
  const inner = Math.abs(cx) - hw;
  const band = smooth01(FG_BAND, FG_BAND + FG_BAND_RAMP, inner);
  const fox = smooth01(FG_FOX_NDC, FG_FOX_NDC + FG_FOX_NDC_RAMP, Math.abs(cx - foxX) - hw);
  return Math.min(band, fox);
}

const FT = ART.FG_TRUNK;
/** M96-9: opacity by width scale, 0 at the cull scale → 1 at FG_TRUNK.fadeTo, so a thinning trunk is invisible before it is thin. */
export function fgTrunkOpacity(scale: number): number {
  return smooth01(FT.cullScale, FT.fadeTo, scale);
}
/**
 * M96-9: final instance opacity for width scale `scale` drawn `px` css px wide; 0 (culled) below the cull scale or
 * FG_TRUNK.minPx, and it also fades in over minPx … 2·minPx so the cull never pops (no hairline trunk).
 */
export function fgTrunkAlpha(scale: number, px: number): number {
  if (scale < FT.cullScale || px < FT.minPx) return 0;
  return fgTrunkOpacity(scale) * smooth01(FT.minPx, 2 * FT.minPx, px);
}

/** Narrow/portrait frames (aspect < 1) have no room for edge framing: trunks fade out by aspect 1.0. */
export const FG_ASPECT_OFF = 1.0;
export const FG_ASPECT_FULL = 1.15;
export function fgAspectScale(aspect: number): number {
  return smooth01(FG_ASPECT_OFF, FG_ASPECT_FULL, aspect);
}

/**
 * Trunk height above its ground point (m) and the root run below it (m). The root run sinks far below
 * any pulled-back frame bottom, so a trunk never ends in mid-air over lower visible ground (owner bug).
 */
export const FG_TRUNK_H = 70;
export const FG_TRUNK_ROOT = 45;
export function fgTrunkRadius(y: number): number {
  const yy = Math.max(0, y);
  const t = Math.min(1, yy / FG_TRUNK_H);
  const flare = 0.12 * Math.exp(-yy / 0.8);
  return 0.42 * (1 - 0.62 * t) + flare;
}

/** Branch stubs (local +x, so the trunk is yawed to point them away from the screen centre). */
const BRANCHES = [
  { y: 5.2, len: 2.4, r: 0.085, up: 0.35, yaw: 0.25 },
  { y: 8.4, len: 1.8, r: 0.07, up: 0.2, yaw: -0.35 },
  { y: 3.1, len: 0.7, r: 0.06, up: 0.5, yaw: 0.6 },
] as const;

/** Tapered trunk with bark-ready normals and a few self-pruned branch stubs (metres). */
export function fgTrunkGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const rings = [-FG_TRUNK_ROOT, 0, 0.4, 1.2, 3, 6, 10, 16, 24, 40, FG_TRUNK_H];
  for (let i = 0; i < rings.length - 1; i++) {
    const y0 = rings[i] as number;
    const y1 = rings[i + 1] as number;
    const c = new CylinderGeometry(fgTrunkRadius(y1), fgTrunkRadius(y0), y1 - y0, 14, 1, true);
    c.translate(0, (y0 + y1) / 2, 0);
    parts.push(c);
  }
  for (const b of BRANCHES) {
    const r0 = fgTrunkRadius(b.y);
    const c = new ConeGeometry(b.r, b.len, 6, 1, true);
    // Cone points +y; lay it along +x, tilt up, yaw a little toward/away from the camera.
    c.translate(0, b.len / 2, 0);
    c.rotateZ(-Math.PI / 2 + b.up);
    c.rotateY(b.yaw);
    c.translate(r0 * 0.8, b.y, 0);
    parts.push(c);
  }
  return mergeOwned(parts);
}

export interface FgUniforms {
  /** Fire rim colour × strength (linear, 0 = off). */
  uFgRim: { value: Color };
  /** Haze toward the fog colour (lower contrast: reads as out of focus). */
  uFgHaze: { value: number };
}

export function createFgUniforms(): FgUniforms {
  return { uFgRim: { value: new Color(0, 0, 0) }, uFgHaze: { value: ART.FG.haze } };
}

const vec3 = (hex: number): string => {
  const c = new Color(hex);
  return `vec3(${c.r.toFixed(5)}, ${c.g.toFixed(5)}, ${c.b.toFixed(5)})`;
};

const VERT_DECL = /* glsl */ `
attribute float aFgA;
varying vec3 vFgP;
varying float vFgA;
`;
const VERT_BODY = /* glsl */ `
#include <begin_vertex>
vFgP = position;
vFgA = aFgA;
`;
const FRAG_DECL = /* glsl */ `
uniform vec3 uFgRim;
uniform float uFgHaze;
varying vec3 vFgP;
varying float vFgA;
${NOISE_GLSL}
`;
// Pine bark (§B.4 style): plates with dark grooves, a band every 2.5 m, darker at the root.
const FRAG_BARK = /* glsl */ `
#include <color_fragment>
{
  float ang = atan(vFgP.z, vFgP.x);
  vec2 bp = vec2(ang * 2.2, vFgP.y * 0.55);
  float plate = erNoise(bp + vec2(0.0, floor(vFgP.y / 2.5) * 3.7));
  float groove = smoothstep(0.32, 0.12, abs(erNoise(vec2(ang * 4.0, vFgP.y * 0.18)) - 0.5));
  vec3 bark = mix(${vec3(ART.FG.plate)}, ${vec3(ART.FG.litPlate)}, smoothstep(0.35, 0.8, plate));
  bark = mix(bark, ${vec3(ART.FG.groove)}, groove * 0.85);
  bark *= 0.7 + 0.3 * smoothstep(0.0, 2.0, vFgP.y);
  diffuseColor.rgb = bark;
}
`;
const FRAG_RIM = /* glsl */ `
#include <emissivemap_fragment>
{
  vec3 V = normalize(vViewPosition);
  float facing = abs(dot(normal, V));
  totalEmissiveRadiance += uFgRim * pow(1.0 - facing, 3.0);
}
`;
const FRAG_SOFT = /* glsl */ `
#include <fog_fragment>
{
  vec3 V = normalize(vViewPosition);
  float facing = abs(dot(normal, V));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColor, uFgHaze);
  // Soft silhouette: the grazing rim fades out, like a near trunk slightly out of focus.
  gl_FragColor.a *= smoothstep(0.02, 0.4, facing) * vFgA;
  gl_FragColor.rgb *= gl_FragColor.a;
}
`;

/** Lambert-lit (sun, hemisphere and firelight) bark with a fire rim, haze and a soft edge. */
export function fgTrunkMaterial(fog: FogUniforms, u: FgUniforms): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ color: 0xffffff, transparent: true, premultipliedAlpha: true, depthWrite: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uFgRim = u.uFgRim;
    shader.uniforms.uFgHaze = u.uFgHaze;
    shader.vertexShader = VERT_DECL + shader.vertexShader.replace('#include <begin_vertex>', VERT_BODY);
    shader.fragmentShader = FRAG_DECL + shader.fragmentShader.replace('#include <color_fragment>', FRAG_BARK).replace('#include <emissivemap_fragment>', FRAG_RIM);
    applyDepthFog(shader, fog);
    // After the depth fog patch replaced <fog_fragment>, append the haze + soft edge at the end of main().
    shader.fragmentShader = shader.fragmentShader.replace(/\}\s*$/, `${FRAG_SOFT.replace('#include <fog_fragment>', '')}\n}\n`);
  };
  m.customProgramCacheKey = () => 'er-fg-trunk';
  return m;
}

const P = new Vector3();

/** Trunk anchors sit this far below the floor; the visible base is where the floor (drawn nearer) covers it. */
export const FG_SINK = 0.5;
/** The ground contact must project at least this far below the frame bottom (NDC). */
export const FG_BASE_MARGIN = 0.04;

/**
 * Owner rule (no floating trunk): the depth at which a trunk at world x meets the floor BELOW the frame.
 * Starts from the preferred depth `z0` and moves toward the camera only as far as needed (continuous in
 * the camera, so no popping). `ground(z)` is the floor height at that depth. Null when even the nearest
 * allowed depth still shows the contact (the trunk is then not drawn).
 */
export function fgGroundedZ(camera: Camera, x: number, z0: number, ground: (z: number) => number): number | null {
  const below = (z: number): boolean => P.set(x, ground(z), z).project(camera).y < -1 - FG_BASE_MARGIN;
  if (below(z0)) return z0;
  let hi = camera.position.z - 2;
  if (hi <= z0 || !below(hi)) return null;
  let lo = z0;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (below(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

/**
 * Debug/QA: true when a trunk anchored at world (x, y, z) meets the floor (y + FG_SINK) below the bottom
 * of the frame and runs past the top (no floating base, no visible cut top).
 */
export function fgSpansFrame(camera: Camera, x: number, y: number, z: number): boolean {
  P.set(x, y + FG_SINK, z).project(camera);
  const bottom = P.y;
  P.set(x, y + FG_TRUNK_H, z).project(camera);
  return bottom < -1 && P.y > 1;
}

/**
 * Debug/QA: the NDC distance from the screen centre to the inner edge of a trunk at world
 * (x, y, z) with width scale `w`, sampled over its on-screen height (0 if it crosses the
 * centre line, Infinity if not on screen). Independent of the gating maths.
 */
export function fgInnerEdgeNdc(camera: Camera, x: number, y: number, z: number, w: number): number {
  let inner = Infinity;
  for (let h = -FG_TRUNK_ROOT; h <= FG_TRUNK_H; h += 0.5) {
    const r = fgTrunkRadius(h) * w;
    P.set(x - r, y + h, z).project(camera);
    if (P.z > 1 || P.y < -1 || P.y > 1) continue;
    const l = P.x;
    P.set(x + r, y + h, z).project(camera);
    const rr = P.x;
    if ((l <= 0 && rr >= 0) || (l >= 0 && rr <= 0)) return 0;
    if (Math.min(l, rr) > 1 || Math.max(l, rr) < -1) continue;
    inner = Math.min(inner, Math.abs(l), Math.abs(rr));
  }
  return inner;
}

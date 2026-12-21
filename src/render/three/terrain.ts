import {
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  DynamicDrawUsage,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CELL_BURNING, CELL_BURNT, type FireGrid } from '../../sim/fire';
import { REFUGE_RULES } from '../../sim/refugeKinds';
import { ART, LAYER } from '../../config';
import { FIXED } from '../shared/palette';
import { h01, type Frame } from './frame';
import { emissiveLambert, lambert, NOISE_GLSL, type FogUniforms } from './materials';

/** Ground grid rows (z, m): back floor −70…−3, gameplay strip −3…+3, front apron +3…+20. */
export const ROWS_Z = [-70, -52, -38, -27, -19, -13, -8.5, -5, -3, -1.5, 0, 1.5, 3, 7, 12, 20] as const;
const NR = ROWS_Z.length;
/** Max columns the ground grid covers (1 m each). */
export const GRID_COLS = 440;

/** Sideways drift of the stream channels with depth so the back floor doesn't look extruded. */
export function meander(z: number): number {
  if (z >= -3) return 0;
  return 2.5 * Math.sin(z * 0.07 + 0.4) * Math.min(1, (-z - 3) / 12);
}

/** Rolling hills on the back floor, growing with depth. */
function hills(x: number, z: number): number {
  const d = -z - 3;
  if (d <= 0) return 0;
  return (Math.sin(x * 0.045 + z * 0.11) * 1.4 + Math.sin(x * 0.013 - z * 0.05) * 2.6 + 0.8) * Math.min(1, d / 40);
}

/** Height offset of the floor at depth z relative to the sim height at the (meandered) column. */
export function floorOffset(x: number, z: number): number {
  if (z > 3) return -(z - 3) / 17;
  if (z >= -3) return 0;
  return 0.04 * (-z - 3) + hills(x, z);
}

export interface HeightSource {
  heightAt(x: number): number;
}

/** World height of the 3D floor at (x, z). */
export function floorY(t: HeightSource, x: number, z: number): number {
  return t.heightAt(x - meander(z)) + floorOffset(x, z);
}

const C_ASH_TOP = new Color(FIXED.ashTop);
const C_ASH_FLOOR = new Color(FIXED.ashFloor);
const C_STUBBLE = new Color(FIXED.stubble);
const C_SPECK = new Color(FIXED.ashSpeck);
const C_SCORCH = new Color(0x4a2c1c);
const C_BANK = new Color(0x2c2620);
const C_SMOLDER = new Color(FIXED.smolder);
const C_CHAR = new Color(FIXED.charcoal);
const C_EMBER = new Color(0xff5a1e);
const C_MEADOW = new Color(ART.GROUND.meadow);
const C_PATCH = new Color(ART.GROUND.patch);
const C_SOIL = new Color(ART.GROUND.soil[0]);
// M4 A1 trample (design spec §1): darker, flattened brown, never ash-light.
const C_TRAMPLE = new Color(ART.GROUND.litter[0]);
const TRAMPLE_TINT = 0.35;
const TRAMPLE_FLAT = 0.35;
const TRAMPLE_TILT = 55 * (Math.PI / 180);
/** Trampled path weight by depth: the gameplay strip the deer run along, fading off to either side. */
const trampleK = (z: number): number => Math.min(1, Math.max(0, (2.4 - Math.abs(z + 0.6)) / 1.2));

// ── M3.7 B: near-ground detail ──
/** Ground surface kind per vertex, written one-hot into `aSurf` (grass, ash, burning); bank = none. */
export const SURF_GRASS = 0;
export const SURF_ASH = 1;
export const SURF_BURN = 2;
export const SURF_BANK = 3;
export type SurfKind = typeof SURF_GRASS | typeof SURF_ASH | typeof SURF_BURN | typeof SURF_BANK;
/**
 * One-hot surface weights. Vertices are shared between columns, so the GPU interpolates these
 * linearly: a fragment between two kinds gets only those two kinds' weights, never a third
 * (a scalar kind id would pass through "ash" between grass and burning).
 */
export function writeSurf(arr: Float32Array, v: number, kind: SurfKind): void {
  arr[v * 3] = kind === SURF_GRASS ? 1 : 0;
  arr[v * 3 + 1] = kind === SURF_ASH ? 1 : 0;
  arr[v * 3 + 2] = kind === SURF_BURN ? 1 : 0;
}
const GROUND_DETAIL_VERT = /* glsl */ `
attribute vec3 aSurf;
varying vec3 vSurf;
`;
const GROUND_DETAIL_DECL = /* glsl */ `
varying vec3 vSurf;
uniform float uGdDetail;
uniform float uGdTime;
uniform vec3 uGdLitter;
uniform vec3 uGdSoil;
`;
/**
 * Per-fragment litter, needles, soil and ash detail (world xz; the ground mesh sits at the
 * origin). Fades with depth so the back floor does not shimmer. Multiplicative over the CPU
 * vertex colour, so the ash strip, its charred rim and the meadow drifts all survive.
 */
const GROUND_DETAIL_COLOR = /* glsl */ `
#include <color_fragment>
float gdPatch = 0.0;
{
  vec2 gp = vLocalP.xz;
  float near = smoothstep(-34.0, -6.0, gp.y) * (1.0 - smoothstep(6.0, 16.0, gp.y));
  float kGrass = vSurf.x * near;
  float kAsh = vSurf.y * near;
  // Burning ground: sparse smouldering patches over darker char (shared with the emissive below).
  if (vSurf.z > 0.01) {
    float pn = erFbm(gp * vec2(0.7, 1.4) + vec2(uGdTime * 0.25, -uGdTime * 0.15));
    gdPatch = smoothstep(0.52, 0.82, pn);
    diffuseColor.rgb *= mix(1.0, 0.55 + 0.45 * gdPatch, vSurf.z);
  }
  if (uGdDetail > 0.5 && kGrass > 0.01) {
    // Grass: brown litter drifts, bare soil pockets, needle flecks and blade-scale value noise.
    float lit = erFbm(gp * vec2(0.9, 1.7));
    vec3 g = diffuseColor.rgb * (0.93 + 0.14 * erNoise(gp * 6.5));
    g = mix(g, uGdLitter, smoothstep(0.6, 0.8, lit) * 0.45);
    g = mix(g, uGdSoil, smoothstep(0.66, 0.84, lit + 0.25 * erNoise(gp * 0.45 + 7.0)) * smoothstep(0.55, 0.75, erNoise(gp * 3.1)) * 0.55);
    if (uGdDetail > 1.5) {
      float nd = erNoise(vec2(gp.x * 15.0 + gp.y * 6.0, gp.y * 4.0 - gp.x * 7.0));
      g = mix(g, uGdLitter * 1.25, smoothstep(0.78, 0.9, nd) * 0.5);
    }
    diffuseColor.rgb = mix(diffuseColor.rgb, g, kGrass);
  } else if (uGdDetail > 0.5 && kAsh > 0.01) {
    // Ash: grey mottling, charcoal stubble specks and a few pale flecks.
    vec3 a = diffuseColor.rgb * (1.0 - 0.16 * erNoise(gp * 3.0 + 3.1));
    a *= 1.0 - 0.5 * smoothstep(0.86, 0.93, erNoise(gp * 14.0));
    a *= 1.0 + 0.12 * smoothstep(0.9, 0.97, erNoise(gp * 9.0 + 41.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, a, kAsh);
  }
}
`;
/** Burning ground glows in irregular, flickering patches, not a solid band. */
const GROUND_DETAIL_EMISSIVE = /* glsl */ `
// Low-contrast smoulder: a dim base glow with a gentle lift in the sparse patches (peak 1.05×),
// fading toward the camera so the near ground never reads as molten.
float gdNear = 1.0 - 0.45 * smoothstep(2.0, 12.0, vLocalP.z);
float gdK = mix(1.0, (0.45 + 0.6 * gdPatch) * gdNear, vSurf.z);
totalEmissiveRadiance += vEm.rgb * gdK;
`;

/** Smooth 1D value noise over columns (meadow patches). */
function patchNoise(x: number, seed: number): number {
  const i = Math.floor(x);
  const u = x - i;
  const s = u * u * (3 - 2 * u);
  return h01(i, seed) + (h01(i + 1, seed) - h01(i, seed)) * s;
}

const WATER_VERT = /* glsl */ `
attribute float aFail;
varying vec2 vUv;
varying vec3 vW;
varying float vFail;
varying float vDepth;
void main() {
  vUv = uv;
  vFail = aFail;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vDepth = max(0.0, -w.z - 2.0);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const WATER_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uBase;
uniform vec3 uDeep;
uniform vec3 uRefl;
uniform vec3 uFoam;
uniform vec3 uFailC;
uniform vec3 uFire;
uniform float uFireX;
uniform float uFireK;
uniform float uLight;
uniform vec3 uFogColor;
uniform float uFogK;
uniform float uFogMax;
varying vec2 vUv;
varying vec3 vW;
varying float vFail;
varying float vDepth;
${NOISE_GLSL}
void main() {
  float flow = uTime * 0.5;
  // Ripples: two scrolling noise octaves perturb a flat normal.
  vec2 q = vec2(vW.x * 1.6, vW.z * 0.9 - flow);
  float r0 = erFbm(q);
  float rx = erFbm(q + vec2(0.35, 0.0)) - r0;
  float rz = erFbm(q + vec2(0.0, 0.35)) - r0;
  vec3 nrm = normalize(vec3(-rx * 2.2, 1.0, -rz * 2.2));
  vec3 viewDir = normalize(cameraPosition - vW);
  float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(nrm, viewDir), 0.0, 1.0), 5.0);
  // Deep in the middle of the channel, lighter toward the banks.
  float edge = min(vUv.x, 1.0 - vUv.x);
  vec3 body = mix(uBase, uDeep, smoothstep(0.05, 0.45, edge));
  vec3 c = mix(body, uRefl, clamp(fres * 0.55, 0.0, 0.5));
  // Fire glow on the water: strongest near the burning front, keeps the hue cool overall.
  float fk = uFireK * exp(-abs(vW.x - uFireX) / 14.0);
  c += uFire * fk * (0.1 + 0.45 * fres) * (0.7 + 0.6 * r0);
  // Glints and a thin foam line at the banks.
  float glint = smoothstep(0.82, 0.95, erNoise(vec2(vW.x * 2.6 + rx * 4.0, vW.z * 0.5 - flow * 1.3)));
  c += mix(uFoam, uFire, clamp(fk * 2.0, 0.0, 1.0)) * glint * 0.35;
  float foam = 1.0 - smoothstep(0.0, 0.07, edge + (r0 - 0.5) * 0.05);
  c = mix(c, uFoam * 0.8, foam * 0.35);
  c = mix(c, uFailC, vFail * 0.7);
  c *= uLight;
  float f = min(uFogMax, 1.0 - exp(-uFogK * vDepth));
  c = mix(c, uFogColor, f);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const WATER_ROWS = 22;
/** Fire warms the grass this many columns either side of a burning column. */
const WARM_R = 7;
const WATER_CAP = 6;

/**
 * The ground (one dynamic grid, vertex-coloured, smoulder emissive), the stream ribbons
 * (one draw call for every visible stream), shrubs and grass tufts.
 */
export class TerrainView {
  readonly ground: Mesh<BufferGeometry, MeshLambertMaterial>;
  readonly water: Mesh<BufferGeometry, ShaderMaterial>;
  readonly shrubs: InstancedMesh;
  readonly tufts: InstancedMesh;
  private readonly gPos: Float32Array;
  private readonly gCol: Float32Array;
  private readonly gEm: Float32Array;
  private readonly gSurf: Float32Array;
  /** Per-column fire warmth (0..1) on the ground near burning columns. */
  private readonly warm = new Float32Array(GRID_COLS + 1);
  // ── M3.7 B: near-ground detail uniforms ──
  private readonly gdU = { uGdDetail: { value: 2 }, uGdTime: { value: 0 }, uGdLitter: { value: new Color(ART.GROUND.litter[0]) }, uGdSoil: { value: new Color(ART.GROUND.soil[0]) } };
  private readonly wPos: Float32Array;
  private readonly wUv: Float32Array;
  private readonly wFail: Float32Array;
  private readonly shrubEm: Float32Array;
  private readonly shrubEmAttr: InstancedBufferAttribute;
  readonly waterU: {
    uTime: { value: number };
    uBase: { value: Color };
    uDeep: { value: Color };
    uFire: { value: Color };
    uFireX: { value: number };
    uFireK: { value: number };
    uRefl: { value: Color };
    uFoam: { value: Color };
    uFailC: { value: Color };
    /** Scene light level (the water is unlit): dims with the fire's smoke. */
    uLight: { value: number };
  };
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly q2 = new Quaternion();
  private readonly v = new Vector3();
  private readonly s = new Vector3();
  private readonly e = new Vector3(0, 0, 1);
  private readonly c = new Color();
  private readonly tmp = new Color();
  /** Columns that hold water in the current window (for the inset & rabbits). */
  waterCount = 0;

  constructor(fog: FogUniforms) {
    // ── ground grid ──
    const nv = (GRID_COLS + 1) * NR;
    this.gPos = new Float32Array(nv * 3);
    this.gCol = new Float32Array(nv * 3);
    this.gEm = new Float32Array(nv * 4);
    this.gSurf = new Float32Array(nv * 3);
    const idx = new Uint32Array(GRID_COLS * (NR - 1) * 6);
    let k = 0;
    for (let i = 0; i < GRID_COLS; i++) {
      for (let r = 0; r < NR - 1; r++) {
        const a = i * NR + r;
        const b = (i + 1) * NR + r;
        idx[k++] = a;
        idx[k++] = a + 1;
        idx[k++] = b;
        idx[k++] = b;
        idx[k++] = a + 1;
        idx[k++] = b + 1;
      }
    }
    const g = new BufferGeometry();
    const pa = new BufferAttribute(this.gPos, 3).setUsage(DynamicDrawUsage);
    const ca = new BufferAttribute(this.gCol, 3).setUsage(DynamicDrawUsage);
    const ea = new BufferAttribute(this.gEm, 4).setUsage(DynamicDrawUsage);
    g.setAttribute('position', pa);
    g.setAttribute('color', ca);
    g.setAttribute('aEm', ea);
    g.setAttribute('aSurf', new BufferAttribute(this.gSurf, 3).setUsage(DynamicDrawUsage));
    g.setIndex(new BufferAttribute(idx, 1));
    this.ground = new Mesh(g, this.groundDetail(emissiveLambert(fog, { vertexColors: true }, 'plain')));
    this.ground.frustumCulled = false;

    // ── water ──
    const wv = WATER_CAP * WATER_ROWS * 2;
    this.wPos = new Float32Array(wv * 3);
    this.wUv = new Float32Array(wv * 2);
    this.wFail = new Float32Array(wv);
    const widx = new Uint16Array(WATER_CAP * (WATER_ROWS - 1) * 6);
    k = 0;
    for (let s = 0; s < WATER_CAP; s++) {
      for (let r = 0; r < WATER_ROWS - 1; r++) {
        const a = (s * WATER_ROWS + r) * 2;
        widx[k++] = a;
        widx[k++] = a + 2;
        widx[k++] = a + 1;
        widx[k++] = a + 1;
        widx[k++] = a + 2;
        widx[k++] = a + 3;
      }
    }
    const wg = new BufferGeometry();
    wg.setAttribute('position', new BufferAttribute(this.wPos, 3).setUsage(DynamicDrawUsage));
    wg.setAttribute('uv', new BufferAttribute(this.wUv, 2).setUsage(DynamicDrawUsage));
    wg.setAttribute('aFail', new BufferAttribute(this.wFail, 1).setUsage(DynamicDrawUsage));
    wg.setIndex(new BufferAttribute(widx, 1));
    this.waterU = {
      uTime: { value: 0 },
      uBase: { value: new Color(0x2f6f80) },
      uDeep: { value: new Color(0x173f4c) },
      uFire: { value: new Color(0xff8a3d) },
      uFireX: { value: 0 },
      uFireK: { value: 0 },
      uRefl: { value: new Color(0x9fc8c8) },
      uFoam: { value: new Color(0xbfeaf0) },
      uFailC: { value: new Color(0x6f7a7c) },
      uLight: { value: 1 },
    };
    const wm = new ShaderMaterial({
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      uniforms: { ...this.waterU, uFogColor: fog.uFogColor, uFogK: fog.uFogK, uFogMax: fog.uFogMax },
    });
    this.water = new Mesh(wg, wm);
    this.water.frustumCulled = false;
    this.water.renderOrder = 1;

    // ── shrubs ──
    const sg = new IcosahedronGeometry(1, 0);
    sg.translate(0, 0.55, 0);
    sg.scale(1, 0.75, 0.8);
    this.shrubEm = new Float32Array(GRID_COLS * 4);
    this.shrubEmAttr = new InstancedBufferAttribute(this.shrubEm, 4).setUsage(DynamicDrawUsage);
    sg.setAttribute('aEm', this.shrubEmAttr);
    this.shrubs = new InstancedMesh(sg, emissiveLambert(fog, {}, 'crown'), GRID_COLS);
    this.shrubs.instanceMatrix.setUsage(DynamicDrawUsage);
    this.shrubs.frustumCulled = false;
    this.shrubs.count = 0;

    // ── tufts: three thin blades ──
    const blades: BufferGeometry[] = [];
    for (let b = 0; b < 3; b++) {
      const cg = new ConeGeometry(0.06, 0.55 - b * 0.1, 3);
      cg.translate(0, (0.55 - b * 0.1) / 2, 0);
      cg.rotateZ((b - 1) * 0.35);
      cg.translate((b - 1) * 0.08, 0, (b % 2) * 0.05);
      blades.push(cg.toNonIndexed());
      cg.dispose();
    }
    const tg = mergeGeometries(blades) ?? new ConeGeometry(0.06, 0.5, 3);
    for (const b of blades) b.dispose();
    this.tufts = new InstancedMesh(tg, lambert(fog, {}, 'er-fog-tuft'), GRID_COLS * 8);
    this.tufts.instanceMatrix.setUsage(DynamicDrawUsage);
    this.tufts.frustumCulled = false;
    this.tufts.count = 0;
  }

  /** M3.7 B: chain the near-ground detail patch after the shared emissive/fog patch. */
  private groundDetail(m: MeshLambertMaterial): MeshLambertMaterial {
    const base = m.onBeforeCompile.bind(m);
    const key = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (shader, r) => {
      base(shader, r);
      Object.assign(shader.uniforms, this.gdU);
      shader.vertexShader = GROUND_DETAIL_VERT + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf;');
      shader.fragmentShader =
        GROUND_DETAIL_DECL +
        (shader.fragmentShader.includes('float erFbm') ? '' : NOISE_GLSL) +
        shader.fragmentShader.replace('#include <color_fragment>', GROUND_DETAIL_COLOR).replace('totalEmissiveRadiance += vEm.rgb;', GROUND_DETAIL_EMISSIVE);
    };
    m.customProgramCacheKey = () => `${key()}-gd`;
    return m;
  }

  update(f: Frame): void {
    this.updateGround(f);
    this.updateWater(f);
    this.updateShrubs(f);
    this.updateTufts(f);
  }

  private updateGround(f: Frame): void {
    const t = f.world.terrain;
    const fire = f.title ? null : f.world.fire;
    const c0 = f.c0;
    const ncols = Math.min(GRID_COLS, f.c1 - c0);
    const P = this.gPos;
    const C = this.gCol;
    const E = this.gEm;
    const grass = f.colors.grass;
    const body = f.colors.groundBody;
    const time = f.time;
    const W = this.warm;
    W.fill(0);
    if (fire && fire.burningCount > 0) {
      const lo = Math.max(c0, fire.activeMin);
      const hi = Math.min(c0 + ncols, fire.activeMax);
      for (let col = lo; col <= hi; col++) {
        const I = fire.colIntensity[col - fire.minCol] ?? 0;
        if (I <= 0) continue;
        for (let d = -WARM_R; d <= WARM_R; d++) {
          const i = col + d - c0;
          if (i < 0 || i > GRID_COLS) continue;
          const k = Math.min(1, I) * (1 - Math.abs(d) / (WARM_R + 1));
          if (k > (W[i] ?? 0)) W[i] = k;
        }
      }
    }
    for (let i = 0; i <= GRID_COLS; i++) {
      const x = c0 + Math.min(i, ncols);
      for (let r = 0; r < NR; r++) {
        const z = ROWS_Z[r] ?? 0;
        const v = i * NR + r;
        const m = meander(z);
        // Under a slab the floor stays at the base ground: the outcrop mesh (RefugeGround) is the rock.
        const slab = t.refugeSurface(Math.floor(x - m)) === 'slab' || t.refugeSurface(Math.ceil(x - m)) === 'slab';
        const y = (slab ? t.baseHeight(x - m) : t.heightAt(x - m)) + floorOffset(x, z);
        P[v * 3] = x;
        P[v * 3 + 1] = y;
        P[v * 3 + 2] = z;
        const col = Math.floor(x - m);
        const back = z < -3;
        const depthK = back ? Math.min(1, (-z - 3) / 30) : 0;
        let er = 0;
        let eg = 0;
        let eb = 0;
        const c = this.c;
        let surf: SurfKind = SURF_BANK;
        if (t.isWater(col) || t.isWater(col - 1)) {
          c.copy(C_BANK);
        } else {
          const gs = fire ? fire.cellState(col, LAYER.GROUND) : 0;
          if (gs === CELL_BURNT) {
            surf = SURF_ASH;
            c.copy(back ? C_ASH_FLOOR : C_ASH_TOP);
            const hs = h01(col, r * 31 + 7);
            if (hs > 0.82) c.lerp(C_SPECK, 0.5);
            else if (hs < 0.12) c.lerp(C_CHAR, 0.45);
            // A charred rim where the ash meets live grass, so the strip's width reads at a glance.
            if (!back && fire && (this.liveEdge(fire, t, col - 1) || this.liveEdge(fire, t, col + 1))) c.lerp(C_CHAR, 0.8);
            // Faint self-light: the ash stays pale in the dark (fire-near grade, reduced flash).
            // Slightly cool, so it still reads as grey-white under the orange fire-near grade.
            const sl = back ? 0.12 : 0.32;
            er = c.r * sl * 0.9;
            eg = c.g * sl * 0.97;
            eb = c.b * sl * 1.1;
            const bt = fire ? (fire.burntAt[t.idx(col)] ?? -1) : -1;
            const age = bt >= 0 && fire ? fire.time - bt : 99;
            if (age < 6) {
              const fl = 0.7 + 0.3 * Math.sin(time * 5 + col * 1.7 + r);
              const k = (1 - age / 6) * (1 - age / 6) * 0.9 * fl * (hs > 0.4 ? 1 : 0.35);
              er += C_SMOLDER.r * k;
              eg += C_SMOLDER.g * k;
              eb += C_SMOLDER.b * k;
            }
          } else if (gs === CELL_BURNING && fire) {
            const I = fire.layerIntensity(col, LAYER.GROUND);
            surf = SURF_BURN;
            c.copy(C_SCORCH);
            // M3.7 B: the back floor glows less (it read as a hard diagonal band); the shader breaks it up.
            const k = (0.35 + 0.8 * I) * (1 - 0.75 * Math.min(1, (-z - 3) / 12) * (back ? 1 : 0));
            er = C_EMBER.r * k;
            eg = C_EMBER.g * k;
            eb = C_EMBER.b * k;
          } else {
            surf = SURF_GRASS;
            c.copy(grass);
            // Owner ref #1 meadow: golden dry-grass drifts, greener patches and bare soil/needle
            // litter, fading with the fire mood (n) so the M3 fire-near ground is unchanged.
            const calm = 1 - f.n;
            if (calm > 0 && z <= 3) {
              const zx = z * 0.37;
              const dry = patchNoise(x / 11 + zx, 811 + r) * 0.65 + patchNoise(x / 3.5 - zx, 821) * 0.35;
              const mk = (dry - 0.45) / 0.3;
              const kd = Math.min(1, Math.max(0, mk)) * calm * (back ? 0.75 : 0.5);
              if (kd > 0) c.lerp(C_MEADOW, kd);
              const kg = Math.min(1, Math.max(0, (0.38 - dry) / 0.2)) * calm * 0.5;
              if (kg > 0) c.lerp(C_PATCH, kg);
              if (h01(col, 830 + r) > 0.9) c.lerp(C_SOIL, 0.45 * calm);
            }
            if (back) c.lerp(body, 0.25 + 0.4 * depthK);
            else if (z > 3) c.lerp(body, 0.25);
            const hv = h01(col, r) - 0.5;
            c.offsetHSL(hv * 0.015, 0, hv * 0.06);
            if (fire?.isTrampled(col)) c.lerp(C_TRAMPLE, TRAMPLE_TINT * trampleK(z));
            // Fire light pooling on the grass near the flames (gameplay strip and just behind).
            const wk = (W[Math.min(i, ncols)] ?? 0) * (z > -14 && z < 7 ? (1 - Math.max(0, -z - 3) / 11) * (1 - Math.max(0, z - 3) / 4) : 0) * 0.35;
            if (wk > 0) {
              er = C_EMBER.r * wk;
              eg = C_EMBER.g * wk * 0.8;
              eb = C_EMBER.b * wk;
            }
          }
        }
        C[v * 3] = c.r;
        C[v * 3 + 1] = c.g;
        C[v * 3 + 2] = c.b;
        E[v * 4] = er;
        E[v * 4 + 1] = eg;
        E[v * 4 + 2] = eb;
        writeSurf(this.gSurf, v, surf);
      }
    }
    const gu = this.gdU;
    gu.uGdDetail.value = f.art.litter;
    gu.uGdTime.value = f.flags.reducedMotion ? 0 : time;
    gu.uGdLitter.value.setHex(ART.GROUND.litter[0]).lerp(this.c.setHex(ART.GROUND.litter[1]), f.n);
    gu.uGdSoil.value.setHex(ART.GROUND.soil[0]).lerp(this.c.setHex(ART.GROUND.soil[1]), f.n);
    const g = this.ground.geometry;
    (g.getAttribute('position') as BufferAttribute).needsUpdate = true;
    (g.getAttribute('color') as BufferAttribute).needsUpdate = true;
    (g.getAttribute('aEm') as BufferAttribute).needsUpdate = true;
    (g.getAttribute('aSurf') as BufferAttribute).needsUpdate = true;
    g.setDrawRange(0, Math.max(0, ncols) * (NR - 1) * 6);
  }

  /** True when `col` is live (unburnt) land, i.e. a burnt neighbour sits on the strip's edge. */
  private liveEdge(fire: FireGrid, t: Frame['world']['terrain'], col: number): boolean {
    return t.inRange(col) && !t.isWater(col) && fire.cellState(col, LAYER.GROUND) === 0;
  }

  private updateWater(f: Frame): void {
    const u = this.waterU;
    u.uTime.value = f.time;
    u.uBase.value.setHex(0x3f8fa0).lerp(f.colors.water, 0.3);
    u.uDeep.value.setHex(0x1a4a58);
    const fire = f.title ? null : f.world.fire;
    u.uFireX.value = f.frontX ?? -1e4;
    u.uFireK.value = fire ? Math.min(0.55, fire.burningCount / 40) : 0;
    let s = 0;
    for (const ref of f.world.refuges) {
      const d = ref.def;
      if (!REFUGE_RULES[d.kind].soaks || d.x1 < f.c0 - 8 || d.x0 > f.c1 + 8) continue;
      if (s >= WATER_CAP) break;
      const fail = ref.state === 'failed' ? 1 : 0;
      const xc = (d.x0 + d.x1) / 2;
      for (let r = 0; r < WATER_ROWS; r++) {
        const z = -40 + (60 * r) / (WATER_ROWS - 1);
        const m = meander(z);
        const y = d.waterY + floorOffset(xc + m, z);
        const narrow = z < -6 ? 1 - 0.4 * Math.min(1, (-z - 6) / 34) : 1;
        const half = ((d.x1 - d.x0) / 2 + 0.15) * narrow;
        const v = (s * WATER_ROWS + r) * 2;
        this.wPos[v * 3] = xc + m - half;
        this.wPos[v * 3 + 1] = y;
        this.wPos[v * 3 + 2] = z;
        this.wPos[v * 3 + 3] = xc + m + half;
        this.wPos[v * 3 + 4] = y;
        this.wPos[v * 3 + 5] = z;
        this.wUv[v * 2] = 0;
        this.wUv[v * 2 + 1] = z;
        this.wUv[v * 2 + 2] = 1;
        this.wUv[v * 2 + 3] = z;
        this.wFail[v] = fail;
        this.wFail[v + 1] = fail;
      }
      s++;
    }
    this.waterCount = s;
    const g = this.water.geometry;
    (g.getAttribute('position') as BufferAttribute).needsUpdate = true;
    (g.getAttribute('uv') as BufferAttribute).needsUpdate = true;
    (g.getAttribute('aFail') as BufferAttribute).needsUpdate = true;
    g.setDrawRange(0, s * (WATER_ROWS - 1) * 6);
    this.water.visible = s > 0;
  }

  private updateShrubs(f: Frame): void {
    const t = f.world.terrain;
    const fire = f.title ? null : f.world.fire;
    let n = 0;
    const col = this.c;
    // Step from an even world column so the sampled set doesn't flip between even and odd
    // columns as the visible range scrolls, which made every shrub blink in and out.
    for (let c = Math.ceil(f.c0 / 2) * 2; c <= f.c1 && n < GRID_COLS; c += 2) {
      if (!t.inRange(c)) continue;
      const fuel0 = t.shrubFuel[t.idx(c)] ?? 0;
      if (fuel0 < 0.08 || t.isWater(c)) continue;
      const st = fire ? fire.cellState(c, LAYER.SHRUB) : 0;
      const hs = h01(c, 91);
      const x = c + 0.5 + (hs - 0.5) * 0.8;
      const z = -0.6 + (h01(c, 92) - 0.5) * 0.5;
      const sz = 0.45 + 0.6 * fuel0 + 0.2 * hs;
      let k = 1;
      let ky = 1;
      let er = 0;
      let eg = 0;
      let eb = 0;
      if (st === CELL_BURNT) {
        // §4.1b: a small charred stump instead of vanishing.
        k = 0.32;
        ky = 0.7;
        col.copy(C_CHAR);
      } else if (st === CELL_BURNING && fire) {
        const I = fire.layerIntensity(c, LAYER.SHRUB);
        const left = fire.cellFuel(c, LAYER.SHRUB) / (fire.cellFuel0(c, LAYER.SHRUB) || 1);
        k = 0.55 + 0.45 * left;
        col.copy(C_CHAR).lerp(this.tmp.setHex(0x3a2418), left);
        const e = 1.2 + 2 * I;
        er = C_EMBER.r * e;
        eg = C_EMBER.g * e;
        eb = C_EMBER.b * e;
      } else {
        col.copy(f.colors.shrub);
        col.offsetHSL(0, 0, (hs - 0.5) * 0.04);
        if (fire?.isTrampled(c)) {
          ky = TRAMPLE_FLAT;
          col.lerp(C_TRAMPLE, TRAMPLE_TINT);
        }
      }
      this.v.set(x, t.heightAt(x) - 0.05, z);
      this.q.setFromAxisAngle(this.e.set(0, 1, 0), hs * 6.28);
      this.s.set(sz * k, sz * k * ky * (0.8 + 0.3 * hs), sz * k);
      this.m.compose(this.v, this.q, this.s);
      this.shrubs.setMatrixAt(n, this.m);
      this.shrubs.setColorAt(n, col);
      this.shrubEm[n * 4] = er;
      this.shrubEm[n * 4 + 1] = eg;
      this.shrubEm[n * 4 + 2] = eb;
      this.shrubEm[n * 4 + 3] = 2;
      n++;
    }
    this.shrubs.count = n;
    this.shrubs.instanceMatrix.needsUpdate = true;
    if (this.shrubs.instanceColor) this.shrubs.instanceColor.needsUpdate = true;
    this.shrubEmAttr.needsUpdate = true;
  }

  private static readonly TUFT_Z = [-2.2, -1.0, 0.4, 1.6, 2.6] as const;

  private updateTufts(f: Frame): void {
    const t = f.world.terrain;
    const fire = f.title ? null : f.world.fire;
    const rows = Math.min(TerrainView.TUFT_Z.length, f.caps.tufts);
    const cap = this.tufts.instanceMatrix.count;
    const sway = f.flags.reducedMotion ? 0 : 1;
    // M4 A10: tufts lean downwind ahead of and through a gust (shared/weather).
    const lean0 = sway * Math.sign(f.wind || 1) * f.weather.grassLean;
    let n = 0;
    const col = this.c;
    for (let c = Math.max(f.c0, Math.floor(f.viewL) - 4); c <= Math.min(f.c1, Math.ceil(f.viewR) + 4); c++) {
      if (t.isWater(c) || t.isWater(c - 1) || t.isWater(c + 1)) continue;
      // No tufts through the rock outcrop (it carries its own in the cracks).
      if (t.refugeSurface(c) === 'slab' || t.refugeSurface(c + 1) === 'slab') continue;
      const gs = fire ? fire.cellState(c, LAYER.GROUND) : 0;
      if (gs === CELL_BURNING) continue;
      // §4.1b: burnt grass leaves short black stubble tufts on the ash.
      const burnt = gs === CELL_BURNT;
      // M3.7 B: denser, more varied grass (a second tuft per row on tiers with litter detail).
      const per = burnt ? 1 : f.art.litter >= 1 ? 2 : 1;
      for (let q = 0; q < rows * per && n < cap; q++) {
        const r = q % rows;
        const j = q >= rows ? 1000 : 0;
        const hs = h01(c, 200 + r + j);
        if (hs < (j ? 0.45 : 0.2)) continue;
        const x = c + h01(c, 300 + r + j);
        const z = (TerrainView.TUFT_Z[r] ?? 0) + (h01(c, 400 + r + j) - 0.5) * (j ? 0.9 : 0.4);
        const y = t.heightAt(x);
        const sc = (0.55 + 1.15 * hs * hs) * (burnt ? 0.55 : 1) * (j ? 0.75 : 1);
        this.v.set(x, y - 0.03, z);
        const flat = !burnt && fire !== null && fire.isTrampled(c) ? trampleK(z) : 0;
        const lean = (burnt ? 0.08 * (hs - 0.5) : sway * 0.12 * Math.sin(f.time * 1.6 + x * 0.6 + r) + 0.01 * f.weather.windVis + lean0) * (1 - flat) + TRAMPLE_TILT * flat;
        this.q.setFromAxisAngle(this.e.set(0, 0, 1), -lean);
        this.q2.setFromAxisAngle(this.e.set(0, 1, 0), hs * 9);
        this.q.multiply(this.q2);
        this.s.set(sc, sc * (burnt ? 0.35 : 0.75 + 0.7 * h01(c, 500 + r + j)) * (1 - (1 - TRAMPLE_FLAT) * flat), sc);
        this.m.compose(this.v, this.q, this.s);
        this.tufts.setMatrixAt(n, this.m);
        if (burnt) col.copy(C_STUBBLE);
        else {
          col.copy(f.colors.grass).offsetHSL((hs - 0.5) * 0.03, 0, (h01(c, 600 + r + j) - 0.5) * 0.1);
          // Calm meadow: some tufts are dry gold, some fresh green (fades with the fire mood).
          const dk = h01(c, 700 + r + j);
          if (dk > 0.7) col.lerp(C_MEADOW, (dk - 0.7) * 2.2 * (1 - f.n));
          else if (dk < 0.18) col.lerp(C_PATCH, 0.5 * (1 - f.n));
          if (flat > 0) col.lerp(C_TRAMPLE, TRAMPLE_TINT * flat);
        }
        this.tufts.setColorAt(n, col);
        n++;
      }
    }
    this.tufts.count = n;
    this.tufts.instanceMatrix.needsUpdate = true;
    if (this.tufts.instanceColor) this.tufts.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.ground.geometry.dispose();
    this.ground.material.dispose();
    this.water.geometry.dispose();
    this.water.material.dispose();
    this.shrubs.geometry.dispose();
    (this.shrubs.material as MeshLambertMaterial).dispose();
    this.shrubs.dispose();
    this.tufts.geometry.dispose();
    (this.tufts.material as MeshLambertMaterial).dispose();
    this.tufts.dispose();
  }
}

export { C_CHAR };

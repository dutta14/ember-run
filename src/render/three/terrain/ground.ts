import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Mesh, MeshLambertMaterial, Vector2, Vector3, Vector4 } from 'three';
import { PINE_PRESENTATION } from '../../../biomes/pine/presentation';
import { GROUND_ART } from '../../../config/look/ground';
import { SKY_ART } from '../../../config/look/sky';
import { LAYER } from '../../../config/rules/engine';
import { CELL_BURNING, CELL_BURNT, type FireGrid } from '../../../sim/fire';
import { REFUGE_RULES } from '../../../sim/refugeKinds';
import { LUMA_GLSL, smoothstep } from '../colorMath';
import { h01, type Frame } from '../frame';
import { emissiveLambert, NOISE_GLSL, type FogUniforms } from '../materials';
import { farFogCut } from '../treeMaterial';
import { C_CHAR, C_EMBER, C_MEADOW, C_PATCH, C_TRAMPLE, floorOffset, setGroundLook, glf, GRID_COLS, meander, trampleK, type StreamSpan } from './shared';
import { bankWeight, easeBank } from './water';
import { GROUND_3D, TERRAIN_SHARED_3D, GROUND_COLORS_3D } from '../../../config/look/three/terrain';
import { PALETTE } from '../../../config/look/palette';
import { liveColor } from '../liveColor';
import { REFUGE_KINDS } from '../../../config/rules/animals';
import { ROCK_APRON_3D } from '../../../config/look/three/refuges';
import { rockApronAt, rockNear } from '../../shared/rockShelter';

/** M9.98: the bare grus of a rock's apron. */
const C_GRUS = liveColor(() => ROCK_APRON_3D.C_GRUS);

/** Ground grid rows (z, m): back floor −70…−3, gameplay strip −3…+3, front apron +3…+24 (W fix3 P1-3: +4 m so no pale clear-colour sliver shows at the frame bottom;
 * denser apron rows so the jittered burn edge bends every ≤4 m instead of running straight for 12 m). */
export const rowsZ = (): readonly number[] => [-70, -52, -38, -27, -19, -13, -8.5, -5, -3, -1.5, 0, 1.5, 3, 5, 7, 9.5, 12, 16, 20, 24, ...GROUND_ART.GROUND_APRON_Z];

const B = GROUND_ART.EMBER_BED;
const E = GROUND_ART.EDGE;
// M4.5 W8: neutral ash (GROUND_ART.ASH), not the warm M3 greys that graded pink under the fire LUT.
const C_ASH_TOP = liveColor(() => GROUND_ART.ASH.base);
const C_ASH_FLOOR = liveColor(() => GROUND_ART.ASH.floor);
const A = GROUND_ART.ASH;
// M96-1: ember warmth on ash near still-burning cells (colour mix and a steady emissive).
const C_ASH_EMBER = liveColor(() => A.ember);
export const C_ASH_WARM = liveColor(() => GROUND_COLORS_3D.ashWarm, () => A.warmEmit);
export const C_SCORCH = liveColor(() => GROUND_3D.C_SCORCH);
// M4.5 W1: stream beds are wet mud; the bank above the wet band is dry dirt (ground litter), never near-black.
const C_BANK = liveColor(() => GROUND_ART.WATER.mud);
const C_BANK_DRY = new Color(PINE_PRESENTATION.GROUND.litter[0]);
const C_SMOLDER = liveColor(() => PALETTE.FIXED.smolder);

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
attribute float aWet;
varying vec3 vSurf;
varying float vWet;
`;
const GROUND_DETAIL_DECL = /* glsl */ `
varying vec3 vSurf;
varying float vWet;
uniform float uGdDetail;
uniform float uGdTime;
uniform vec3 uGdLitter;
uniform vec3 uGdSoil;
uniform vec3 uGdMud;
uniform vec3 uGdAshChar;
uniform vec3 uGdAshFleck;
uniform vec3 uGdAshDark;
uniform vec3 uGdAshPatch;
uniform vec3 uGdAerial;
uniform vec2 uGdMottle;
uniform vec2 uGdMudK;
uniform vec3 uGdLane;
uniform vec4 uGdBed;
uniform float uGdBedChar;
`;
/** No stream near this ground vertex: `aWet` (height above the local water surface, m) far above the band. */
const DRY = 99;
/**
 * Per-fragment litter, needles, soil and ash detail (world xz; the ground mesh sits at the
 * origin). Fades with depth so the back floor does not shimmer. Multiplicative over the CPU
 * vertex colour, so the ash strip, its charred rim and the meadow drifts all survive.
 */
const GROUND_DETAIL_COLOR = (): string => /* glsl */ `
#include <color_fragment>
float gdPatch = 0.0;
{
  vec2 gp = vLocalP.xz;
  float near = smoothstep(-34.0, -6.0, gp.y) * (1.0 - smoothstep(6.0, 16.0, gp.y));
  float kGrass = vSurf.x * near;
  float kAsh = vSurf.y * near;
  // Burning ground (W fix2 ember bed, GROUND_ART.EMBER_BED): dark char with sparse hot spots (shared with the emissive below).
  if (vSurf.z > 0.01) {
    float pn = erFbm(gp * vec2(${glf(B.scale[0])}, ${glf(B.scale[1])}) + uGdTime * vec2(${glf(B.drift[0])}, ${glf(B.drift[1])})) * 0.75 + erNoise(gp * 4.3 + 17.0) * 0.25;
    gdPatch = smoothstep(uGdBed.y, uGdBed.z, pn);
    diffuseColor.rgb *= mix(1.0, uGdBedChar + ${glf(B.lift)} * gdPatch, vSurf.z);
  }
  if (uGdDetail > 0.5 && kGrass > 0.01) {
    // Grass: brown litter drifts, bare soil pockets, needle flecks and blade-scale value noise.
    float lit = erFbm(gp * vec2(0.9, 1.7));
    // M4.5 W10: drift/soil blotch contrast −40%, plus a third, 0.2 m litter frequency.
    vec3 g = diffuseColor.rgb * (0.93 + 0.14 * erNoise(gp * 6.5));
    g = mix(g, uGdLitter, smoothstep(0.6, 0.8, lit) * 0.27);
    g = mix(g, uGdSoil, smoothstep(0.66, 0.84, lit + 0.25 * erNoise(gp * 0.45 + 7.0)) * smoothstep(0.55, 0.75, erNoise(gp * 3.1)) * 0.33);
    g = mix(g, uGdLitter * 1.15, smoothstep(0.72, 0.86, erNoise(gp * 5.0 + 19.0)) * 0.3);
    if (uGdDetail > 1.5) {
      float nd = erNoise(vec2(gp.x * 15.0 + gp.y * 6.0, gp.y * 4.0 - gp.x * 7.0));
      g = mix(g, uGdLitter * 1.25, smoothstep(0.78, 0.9, nd) * 0.5);
    }
    diffuseColor.rgb = mix(diffuseColor.rgb, g, kGrass);
  } else if (uGdDetail > 0.5 && kAsh > 0.01) {
    // M4.5 W8 ash: neutral mottling at 0.6 m and 0.15 m, charcoal stem specks, white-ash flecks.
    float m1 = erFbm(gp / uGdMottle.y + 3.1);
    float m2 = erNoise(gp / uGdMottle.x + 11.7);
    // M96-1: the mottle runs between GROUND_ART.ASH.dark and the vertex ash (charcoal), sparse soft mid-grey patches, few dim flecks.
    vec3 a = mix(uGdAshDark, diffuseColor.rgb, smoothstep(0.72, 1.08, (0.8 + 0.3 * m1) * (0.9 + 0.16 * m2)));
    a = mix(a, uGdAshPatch, smoothstep(${glf(A.patchLo)}, ${glf(A.patchHi)}, erNoise(gp * ${glf(A.patchFreq)} + 17.0)) * ${glf(A.patchK)});
    a = mix(a, uGdAshChar, smoothstep(0.8, 0.9, erNoise(gp * 11.0 + 5.3)) * 0.8);
    a = mix(a, uGdAshFleck, smoothstep(${glf(A.fleckLo)}, ${glf(A.fleckHi)}, erNoise(gp * 8.0 + 41.0)) * ${glf(A.fleckK)});
    float aL = luma(a);
    a = mix(vec3(aL), a, 0.4);
    diffuseColor.rgb = mix(diffuseColor.rgb, a, kAsh);
  }
  // M4.5 W1 wet bank: a mud band above the waterline, darkest at the water; the bed under it is mud.
  if (vWet < uGdMudK.x + 0.1) {
    float wn = (erNoise(gp * 3.5 + 2.0) - 0.5) * 0.1;
    float wk = 1.0 - smoothstep(0.0, uGdMudK.x, vWet + wn);
    vec3 mud = uGdMud * (1.0 - uGdMudK.y * (1.0 - smoothstep(0.0, 0.1, vWet)));
    diffuseColor.rgb = mix(diffuseColor.rgb, mud, wk);
  }
  // ── M4.5 W fix3 (P0-2): break the burnt/live transition band with world-space char blotches, so the
  // feathered edge wanders instead of running as a straight line along z. ──
  float gdEdge = clamp(4.0 * max(vSurf.x * (1.0 - vSurf.x), vSurf.z * (1.0 - vSurf.z)), 0.0, 1.0) * near;
  if (gdEdge > 0.01) diffuseColor.rgb *= 1.0 - ${glf(E.charK)} * gdEdge * smoothstep(${glf(E.charLo)}, ${glf(E.charHi)}, erFbm(gp * vec2(0.8, 0.55) + 23.0));
  // ── M4.5 W fix: actor-lane contact zone, a darker stage under the light actors in fire (GROUND_ART.LANE) ──
  diffuseColor.rgb *= 1.0 - uGdLane.x * (1.0 - smoothstep(uGdLane.y, uGdLane.y + uGdLane.z, abs(gp.y)));
}
{
  // M96-6: the far floor steps toward the dark aerial tint with the impostor rows' depth curve (never a pale band).
  float dV = length(vViewPosition);
  // Back floor only (world depth behind the strip), so the actor lane never takes the tint at any zoom.
  float far = (0.45 * smoothstep(30.0, 42.0, dV) + 0.55 * smoothstep(50.0, 62.0, dV)) * smoothstep(3.0, 8.0, vErDepth);
  diffuseColor.rgb = mix(diffuseColor.rgb, uGdAerial * 0.42, far * ${glf(SKY_ART.IMPOSTOR.aerialK)});
}
`;
/** Burning ground glows in irregular, flickering patches, not a solid band. */
const GROUND_DETAIL_EMISSIVE = (): string => /* glsl */ `
// W fix2 ember bed: a dim base glow with sparse hot spots, fading toward the camera so the near
// ground never reads as molten (T's under-fire carries the flame light).
float gdNear = 1.0 - ${glf(B.nearK)} * smoothstep(${glf(B.nearZ[0])}, ${glf(B.nearZ[1])}, vLocalP.z);
float gdK = mix(1.0, (uGdBed.x + uGdBed.w * gdPatch) * gdNear, vSurf.z);
// W fix3: ember glow along the burnt/live edge broken into irregular patches (never a lit seam).
float gdE = clamp(4.0 * vSurf.z * (1.0 - vSurf.z), 0.0, 1.0);
gdK *= mix(1.0, ${glf(E.glowFloor)} + ${glf(E.glowRange)} * erNoise(vLocalP.xz * vec2(0.9, 0.6) + 61.0), gdE);
totalEmissiveRadiance += vEm.rgb * gdK;
`;

/** Smooth 1D value noise over columns (meadow patches). */
function patchNoise(x: number, seed: number): number {
  const i = Math.floor(x);
  const u = x - i;
  const s = u * u * (3 - 2 * u);
  return h01(i, seed) + (h01(i + 1, seed) - h01(i, seed)) * s;
}

/** M4.5 W fix3: depth-varying x offset (m) of the burnt/live boundary lookup, fbm along z. */
function edgeJitter(z: number): number {
  const n = 0.65 * patchNoise(z * 0.25, 977) + 0.35 * patchNoise(z * 0.6 + 3.7, 983);
  return GROUND_ART.EDGE.jitter * (2 * n - 1);
}

/** Starts as pine's calm horizon; `GroundView.update` sets the frame's biome each frame. */
const C_HZ_CALM = new Color(PINE_PRESENTATION.SKY.horizon[0]);
const C_HZ_FIRE = liveColor(() => SKY_ART.SKY_FIRE.horizon);
/** M96-6: the far floor's aerial tint at fire grade `n` (linear out): the sky horizon stop (calm → fire) × FLOOR_FAR.aerialK in sRGB (calm → #918977). */
export function floorAerial(n: number, out: Color): Color {
  return out.copy(C_HZ_CALM).lerp(C_HZ_FIRE(), Math.min(1, Math.max(0, n))).convertLinearToSRGB().multiplyScalar(GROUND_ART.FLOOR_FAR.aerialK).convertSRGBToLinear();
}

/** M96-1 ember warmth weight on ash at `d` m (columns) from the nearest still-burning cell: 1 at ≤ warmNear, 0 by warmFar. */
export function ashWarmth(d: number): number {
  return 1 - smoothstep(A.warmNear, A.warmFar, d);
}
/** The ground: one dynamic grid, vertex-coloured (grass, ash, ember bed, bank), with a per-fragment detail patch. */
export class GroundView {
  readonly mesh: Mesh<BufferGeometry, MeshLambertMaterial>;
  private readonly gPos: Float32Array;
  private readonly gCol: Float32Array;
  private readonly gEm: Float32Array;
  private readonly gSurf: Float32Array;
  private readonly gWet: Float32Array;
  /** Per-column fire warmth (0..1) on the ground near burning columns. */
  private readonly warm = new Float32Array(GRID_COLS + 1);
  /** Grid row depths (z) and their count, read at construction. */
  private readonly rowsZ = rowsZ();
  private readonly nr = this.rowsZ.length;
  /** Columns searched either side for a burning cell (≥ warmFar). */
  private readonly warmR = Math.ceil(A.warmFar) + 1;
  /** M96-1: nearest burning ground column at or left / right of each column (from c0 − warmR); ∓1e9 = none. */
  private readonly burnL = new Float64Array(GRID_COLS + 2 * this.warmR + 2);
  private readonly burnR = new Float64Array(GRID_COLS + 2 * this.warmR + 2);
  /** W fix3: per-vertex surface weights (grass, ash, burn, bank) accumulated over the edge-feather taps. */
  private readonly surfW = new Float32Array(4);
  /** Streams near the view this frame (bank easing and the wet band). */
  private readonly streams: StreamSpan[] = [];
  private readonly c = new Color();
  // ── M3.7 B: near-ground detail uniforms ──
  private readonly uniforms = {
    uGdDetail: { value: 2 },
    uGdTime: { value: 0 },
    uGdLitter: { value: new Color(PINE_PRESENTATION.GROUND.litter[0]) },
    uGdSoil: { value: new Color(PINE_PRESENTATION.GROUND.soil[0]) },
    uGdMud: { value: new Color(GROUND_ART.WATER.mud) },
    uGdAshChar: { value: new Color(GROUND_ART.ASH.char) },
    uGdAshFleck: { value: new Color(GROUND_ART.ASH.fleck) },
    uGdAshDark: { value: new Color(A.dark) },
    uGdAshPatch: { value: new Color(A.patch) },
    uGdAerial: { value: floorAerial(0, new Color()) },
    uGdMottle: { value: new Vector2(GROUND_ART.ASH.mottle[0], GROUND_ART.ASH.mottle[1]) },
    uGdMudK: { value: new Vector2(GROUND_ART.WATER.mudM, GROUND_ART.WATER.mudDark) },
    uGdLane: { value: new Vector3(0, GROUND_ART.LANE.half, GROUND_ART.LANE.feather) },
    uGdBed: { value: new Vector4(B.base, B.hotLo, B.hotHi, B.hotK) },
    uGdBedChar: { value: B.char },
  };

  constructor(fog: FogUniforms) {
    // ── ground grid ──
    const nv = (GRID_COLS + 1) * this.nr;
    this.gPos = new Float32Array(nv * 3);
    this.gCol = new Float32Array(nv * 3);
    this.gEm = new Float32Array(nv * 4);
    this.gSurf = new Float32Array(nv * 3);
    this.gWet = new Float32Array(nv).fill(DRY);
    const idx = new Uint32Array(GRID_COLS * (this.nr - 1) * 6);
    let k = 0;
    for (let i = 0; i < GRID_COLS; i++) {
      for (let r = 0; r < this.nr - 1; r++) {
        const a = i * this.nr + r;
        const b = (i + 1) * this.nr + r;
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
    g.setAttribute('aWet', new BufferAttribute(this.gWet, 1).setUsage(DynamicDrawUsage));
    g.setIndex(new BufferAttribute(idx, 1));
    // W fix2: smooth-shaded ground. Flat shading lit each 1 m × (1.5–8 m) sliver triangle separately, so the
    // per-column height bumps became long facet stripes along z that fanned out in perspective (T-10).
    this.mesh = new Mesh(g, this.groundDetail(emissiveLambert(fog, { vertexColors: true, flatShading: false }, 'plain')));
    this.mesh.frustumCulled = false;
  }

  /** M3.7 B: chain the near-ground detail patch after the shared emissive/fog patch. */
  private groundDetail(m: MeshLambertMaterial): MeshLambertMaterial {
    const base = m.onBeforeCompile.bind(m);
    const key = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (shader, r) => {
      base(shader, r);
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = GROUND_DETAIL_VERT + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf;\nvWet = aWet;');
      shader.fragmentShader =
        GROUND_DETAIL_DECL +
        (shader.fragmentShader.includes('float erFbm') ? '' : NOISE_GLSL) +
        (shader.fragmentShader.includes('float luma(') ? '' : LUMA_GLSL) +
        farFogCut(shader.fragmentShader.replace('#include <color_fragment>', GROUND_DETAIL_COLOR()).replace('totalEmissiveRadiance += vEm.rgb;', GROUND_DETAIL_EMISSIVE()));
    };
    m.customProgramCacheKey = () => `${key()}-gd`;
    return m;
  }

  update(f: Frame): void {
    const G = f.look.GROUND;
    setGroundLook(G);
    C_BANK_DRY.setHex(G.litter[0]);
    C_HZ_CALM.setHex(f.look.SKY.horizon[0]);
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
        for (let d = -GROUND_3D.WARM_R; d <= GROUND_3D.WARM_R; d++) {
          const i = col + d - c0;
          if (i < 0 || i > GRID_COLS) continue;
          const k = Math.min(1, I) * (1 - Math.abs(d) / (GROUND_3D.WARM_R + 1));
          if (k > (W[i] ?? 0)) W[i] = k;
        }
      }
    }
    // M96-1: nearest burning ground cell either side of each column (steady; distance → ash ember warmth).
    const nbL = this.burnL;
    const nbR = this.burnR;
    const nb = nbL.length;
    const cb = c0 - this.warmR;
    let last = -1e9;
    for (let k = 0; k < nb; k++) {
      if (fire && fire.burningCount > 0 && fire.cellState(cb + k, LAYER.GROUND) === CELL_BURNING) last = cb + k;
      nbL[k] = last;
    }
    last = 1e9;
    for (let k = nb - 1; k >= 0; k--) {
      if (fire && fire.burningCount > 0 && fire.cellState(cb + k, LAYER.GROUND) === CELL_BURNING) last = cb + k;
      nbR[k] = last;
    }
    const nOff = 1 - f.n;
    // M4.5 W1: streams near the view, for the wet-bank height (aWet) of each ground vertex.
    const st = this.streams;
    st.length = 0;
    for (const ref of f.world.refuges) {
      const d = ref.def;
      if (REFUGE_RULES[d.kind].soaks && d.x1 >= c0 - 3 && d.x0 <= c0 + ncols + 3) st.push(d);
    }
    const Wet = this.gWet;
    for (let i = 0; i <= GRID_COLS; i++) {
      const x = c0 + Math.min(i, ncols);
      for (let r = 0; r < this.nr; r++) {
        const z = this.rowsZ[r] ?? 0;
        const v = i * this.nr + r;
        const m = meander(z);
        // Under a slab the floor stays at the base ground: the outcrop mesh (RefugeGround) is the rock.
        const slab = t.refugeSurface(Math.floor(x - m)) === 'slab' || t.refugeSurface(Math.ceil(x - m)) === 'slab';
        let y = (slab ? t.baseHeight(x - m) : t.heightAt(x - m)) + floorOffset(x, z);
        if (!slab) y = easeBank(y, x - m, z, floorOffset(x, z), st);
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
        let blend = false;
        let wet = DRY;
        for (const d of st) if (col >= d.x0 - 2 && col <= d.x1 + 1) wet = Math.min(wet, y - (d.waterY + floorOffset(x, z)));
        Wet[v] = wet;
        if (t.isWater(col) || t.isWater(col - 1)) {
          c.copy(wet > GROUND_ART.WATER.mudM ? C_BANK_DRY : C_BANK());
        } else {
          // ── M4.5 W fix3 (P0-2 seam): the burnt/live boundary is looked up at a depth-jittered x
          // (±EDGE.jitter m, fbm along z) and feathered over EDGE.feather m (3 taps), so it never runs as a
          // ruler-straight line along z; ember glow is halved where a vertex straddles the edge. No y change. ──
          const jit = edgeJitter(z);
          let ar = 0;
          let ag = 0;
          let ab = 0;
          let oR = 0;
          let oG = 0;
          let oB = 0;
          let bR = 0;
          let bG = 0;
          let bB = 0;
          const sw = this.surfW;
          sw.fill(0);
          const rock = rockNear(t.refuges, x - m, REFUGE_KINDS.rock.APRON_M + 1);
          for (let tp = 0; tp < 3; tp++) {
            const tw = tp === 1 ? 0.5 : 0.25;
            const dx = jit + (tp - 1) * GROUND_ART.EDGE.feather * 0.5;
            const col = Math.floor(x - m + dx);
            const iw = Math.min(ncols, Math.max(0, Math.round(i + dx)));
            er = 0;
            eg = 0;
            eb = 0;
            const gs = fire ? fire.cellState(col, LAYER.GROUND) : 0;
            if (gs === CELL_BURNT) {
              surf = SURF_ASH;
              c.copy(back ? C_ASH_FLOOR() : C_ASH_TOP());
              // W fix2: no per-vertex speck/char hashes here: rows sit 1.5–8 m apart in z, so a per-vertex value
              // stretched into a long spike along z that fanned out in perspective (the "diagonal stripes").
              // The fragment shader's ash mottling/char/flecks carry that detail in world space.
              const hs = patchNoise(x / 2.7 + 0.13 * z, 431);
              // A charred rim where the ash meets live grass, so the strip's width reads at a glance.
              if (!back && fire && (this.liveEdge(fire, t, col - 1) || this.liveEdge(fire, t, col + 1))) c.lerp(C_CHAR(), 0.8);
              // Faint self-light, slightly cool. M96-1: it fades with the fire grade (0 at n = 1, the ash goes dark in fire).
              const sl = (back ? A.selfLight[1] : A.selfLight[0]) * nOff;
              er = c.r * sl * 0.9;
              eg = c.g * sl * 0.97;
              eb = c.b * sl * 1.1;
              // M96-1 §2.3: steady ember warmth within warmFar m of a still-burning cell (distance to that cell's span).
              const px = x - m + dx;
              const kk = Math.min(nb - 1, Math.max(0, Math.floor(px) - cb));
              const wd = ashWarmth(Math.max(0, Math.min(px - ((nbL[kk] ?? -1e9) + 1), (nbR[kk] ?? 1e9) - px)));
              if (wd > 0) {
                c.lerp(C_ASH_EMBER(), A.warmMix * wd);
                er += C_ASH_WARM().r * wd;
                eg += C_ASH_WARM().g * wd;
                eb += C_ASH_WARM().b * wd;
              }
              const bt = fire ? (fire.burntAt[t.idx(col)] ?? -1) : -1;
              const age = bt >= 0 && fire ? fire.time - bt : 99;
              if (age < 6) {
                // W fix2: flicker phase and hot/cool gating vary smoothly in world x/z (not per column/vertex).
                // M96-1: steady at its mean under reduced flash.
                const fl = f.flags.reducedFlash ? 0.7 : 0.7 + 0.3 * Math.sin(time * 5 + x * 0.45 + z * 0.3);
                const k = (1 - age / 6) * (1 - age / 6) * 0.5 * fl * (0.35 + 0.65 * smoothstep(0.3, 0.6, hs));
                er += C_SMOLDER().r * k;
                eg += C_SMOLDER().g * k;
                eb += C_SMOLDER().b * k;
              }
            } else if (gs === CELL_BURNING && fire) {
              // W fix2: 1-2-1 blur of the column intensity, so neighbouring columns don't glow as separate stripes.
              const I = (fire.layerIntensity(col - 1, LAYER.GROUND) + 2 * fire.layerIntensity(col, LAYER.GROUND) + fire.layerIntensity(col + 1, LAYER.GROUND)) / 4;
              surf = SURF_BURN;
              c.copy(C_SCORCH());
              // M3.7 B: the back floor glows less (it read as a hard diagonal band); the shader breaks it up.
              const k = (0.35 + 0.8 * I) * (1 - 0.75 * Math.min(1, (-z - 3) / 12) * (back ? 1 : 0));
              er = C_EMBER().r * k;
              eg = C_EMBER().g * k;
              eb = C_EMBER().b * k;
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
                // M4.5 W10: blotch contrast −40% (they read as stains).
                const kd = Math.min(1, Math.max(0, mk)) * calm * (back ? 0.45 : 0.3);
                if (kd > 0) c.lerp(C_MEADOW, kd);
                const kg = Math.min(1, Math.max(0, (0.38 - dry) / 0.2)) * calm * 0.3;
                if (kg > 0) c.lerp(C_PATCH, kg);
              }
              // M9.98: a rock's apron is drawn thin: bare columns go to grus, sparse ones half, the rest dry.
              const apron = rock ? rockApronAt(rock, col) : 'none';
              if (apron === 'bare') c.lerp(C_GRUS(), ROCK_APRON_3D.BARE_K);
              else if (apron === 'sparse') c.lerp(C_GRUS(), ROCK_APRON_3D.BARE_K * 0.5);
              else if (apron === 'vegetated') c.lerp(C_MEADOW, ROCK_APRON_3D.DRY_K);
              if (back) c.lerp(body, GROUND_ART.FLOOR_FAR.bodyLerp[0] + GROUND_ART.FLOOR_FAR.bodyLerp[1] * depthK);
              else if (z > 3) c.lerp(body, 0.25);
              // W fix2: the per-vertex soil hash and ±3% HSL jitter are gone (long z spikes = fanning stripes);
              // the fragment shader's blade-scale value noise and soil pockets replace them in world space.
              if (fire?.isTrampled(col)) c.lerp(C_TRAMPLE, TERRAIN_SHARED_3D.TRAMPLE_TINT * trampleK(z));
              // Fire light pooling on the grass near the flames (gameplay strip and just behind).
              const wk = (W[iw] ?? 0) * (z > -14 && z < 7 ? (1 - Math.max(0, -z - 3) / 11) * (1 - Math.max(0, z - 3) / 4) : 0) * GROUND_ART.EMBER_BED.warm;
              if (wk > 0) {
                er = C_EMBER().r * wk;
                eg = C_EMBER().g * wk * 0.8;
                eb = C_EMBER().b * wk;
              }
            }
            ar += c.r * tw;
            ag += c.g * tw;
            ab += c.b * tw;
            if (surf === SURF_BURN) {
              bR += er * tw;
              bG += eg * tw;
              bB += eb * tw;
            } else {
              oR += er * tw;
              oG += eg * tw;
              oB += eb * tw;
            }
            sw[surf] = (sw[surf] ?? 0) + tw;
          }
          const bk = (sw[SURF_BURN] ?? 0) > 0 && (sw[SURF_BURN] ?? 0) < 1 ? GROUND_ART.EDGE.emberK : 1;
          c.setRGB(ar, ag, ab);
          er = oR + bR * bk;
          eg = oG + bG * bk;
          eb = oB + bB * bk;
          blend = true;
          // ── Gate 3 P1: off the run lane the bank top fades into dry bank dirt (no pale ash ledge at the brink) ──
          const bw = bankWeight(x - m, z, st) * GROUND_ART.WATER.bankTint;
          if (bw > 0) {
            c.lerp(C_BANK_DRY, bw);
            er *= 1 - bw;
            eg *= 1 - bw;
            eb *= 1 - bw;
            for (let q = 0; q < 3; q++) sw[q] = (sw[q] ?? 0) * (1 - bw);
          }
        }
        C[v * 3] = c.r;
        C[v * 3 + 1] = c.g;
        C[v * 3 + 2] = c.b;
        E[v * 4] = er;
        E[v * 4 + 1] = eg;
        E[v * 4 + 2] = eb;
        if (blend) {
          this.gSurf[v * 3] = this.surfW[SURF_GRASS] ?? 0;
          this.gSurf[v * 3 + 1] = this.surfW[SURF_ASH] ?? 0;
          this.gSurf[v * 3 + 2] = this.surfW[SURF_BURN] ?? 0;
        } else writeSurf(this.gSurf, v, surf);
      }
    }
    const gu = this.uniforms;
    gu.uGdDetail.value = f.art.litter;
    gu.uGdTime.value = f.flags.reducedMotion ? 0 : time;
    gu.uGdLitter.value.setHex(G.litter[0]).lerp(this.c.setHex(G.litter[1]), f.n);
    gu.uGdSoil.value.setHex(G.soil[0]).lerp(this.c.setHex(G.soil[1]), f.n);
    gu.uGdLane.value.x = f.title ? 0 : GROUND_ART.LANE.k * f.n;
    floorAerial(f.n, gu.uGdAerial.value);
    const g = this.mesh.geometry;
    (g.getAttribute('position') as BufferAttribute).needsUpdate = true;
    (g.getAttribute('color') as BufferAttribute).needsUpdate = true;
    (g.getAttribute('aEm') as BufferAttribute).needsUpdate = true;
    (g.getAttribute('aSurf') as BufferAttribute).needsUpdate = true;
    (g.getAttribute('aWet') as BufferAttribute).needsUpdate = true;
    g.computeVertexNormals();
    g.setDrawRange(0, Math.max(0, ncols) * (this.nr - 1) * 6);
  }

  /** True when `col` is live (unburnt) land, i.e. a burnt neighbour sits on the strip's edge. */
  private liveEdge(fire: FireGrid, t: Frame['world']['terrain'], col: number): boolean {
    return t.inRange(col) && !t.isWater(col) && fire.cellState(col, LAYER.GROUND) === 0;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

import {
  type BufferGeometry,
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshDepthMaterial,
  type MeshLambertMaterial,
  Quaternion,
  RGBADepthPacking,
  ShaderChunk,
  Vector3,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { GROUND_ART } from '../../config/look/ground';
import { LAYER } from '../../config/rules/engine';
import { FIRE_FX } from '../../config/look/fire';
import { CELL_BURNING, CELL_BURNT } from '../../sim/fire';
import { LUMA_GLSL, luminance } from './colorMath';
import { h01, halfWidthAt, type Frame } from './frame';
import { emissiveLambert, type FogUniforms } from './materials';
import { packProps, PROP_IDS, type PropHandle, type PropId } from './propPack';
import { boulderVariant, KIND_ATTR, PROP_BOULDER, PROP_LOG, PROP_STUMP, type PropKind } from './propKinds';
import { floorY, meander } from './terrain';
import { PROPS_3D } from '../../config/look/three/scene';
import { liveColor } from './liveColor';

/**
 * §C.7 props: boulders, rock clusters, fallen logs and stumps, placed deterministically per 64 m
 * chunk and never on the run line. All three shapes live in ONE instanced mesh (per-instance kind;
 * the other kinds' vertices collapse to a point), so props cost one draw (+1 shadow caster).
 */
const P = GROUND_ART.PROPS;

export interface PropSpec {
  kind: PropKind;
  x: number;
  z: number;
  /** Boulder: diameter (m). Log: length (m). Stump: height (m). */
  size: number;
  /** Log / stump radius (m); boulder height squash. */
  r: number;
  yaw: number;
  /** 0..1 hash: tier density cut and colour jitter. */
  h: number;
}

/** Readability guardrail (§C.7): nothing on the run line, so a prop can never read as "jump this". */
export function inRunBand(z: number): boolean {
  return z >= P.runBand[0] && z <= P.runBand[1];
}

/** Jittered stepping along a chunk: first offset in [0, max), then steps in [min, max]. */
function stepRow(chunk: number, seed: number, salt: number, min: number, max: number, emit: (x: number, k: number) => void): void {
  const x0 = chunk * P.chunkM;
  let x = x0 + h01(chunk * 131 + seed, salt) * max;
  for (let k = 0; x < x0 + P.chunkM && k < 64; k++) {
    emit(x, k);
    x += min + (max - min) * h01(chunk * 977 + k * 31 + seed, salt + 1);
  }
}

/**
 * Pure, deterministic prop candidates for one 64 m chunk (same chunk + seed → same list).
 * Terrain-dependent rules (water, refuges) are applied by `propAllowed`.
 */
export function chunkProps(chunk: number, seed: number, out: PropSpec[] = []): PropSpec[] {
  out.length = 0;
  const j = (k: number, s: number): number => h01(chunk * 4099 + k * 37 + seed * 7, s);
  const push = (kind: PropKind, x: number, z: number, size: number, r: number, yaw: number, h: number): void => {
    if (inRunBand(z)) return;
    // The whole footprint stays off the run line: back-side props are nudged back to clear it.
    const reach = kind === PROP_LOG ? Math.abs(Math.sin(yaw)) * size * 0.5 + r : kind === PROP_BOULDER ? size * 0.5 : r;
    if (z < P.runBand[0]) z = Math.min(z, P.runBand[0] - reach - 0.05);
    else if (z - reach <= P.runBand[1]) return;
    out.push({ kind, x, z, size, r, yaw, h });
  };
  const B = P.boulder;
  // Boulders on the back strip and the back floor.
  stepRow(chunk, seed, 11, B.stripStep[0], B.stripStep[1], (x, k) => {
    push(PROP_BOULDER, x, B.stripZ[0] + (B.stripZ[1] - B.stripZ[0]) * j(k, 12), B.stripSize[0] + (B.stripSize[1] - B.stripSize[0]) * j(k, 13), 0.55 + 0.15 * j(k, 14), j(k, 15) * 6.283, j(k, 16));
  });
  stepRow(chunk, seed, 21, B.floorStep[0], B.floorStep[1], (x, k) => {
    push(PROP_BOULDER, x, B.floorZ[0] + (B.floorZ[1] - B.floorZ[0]) * j(k, 22), B.floorSize[0] + (B.floorSize[1] - B.floorSize[0]) * j(k, 23), 0.5 + 0.2 * j(k, 24), j(k, 25) * 6.283, j(k, 26));
  });
  // Rock clusters: 3–5 small boulders within 1.5 m, back floor only.
  stepRow(chunk, seed, 31, B.clusterStep[0], B.clusterStep[1], (x, k) => {
    const cz = B.floorZ[0] + (B.floorZ[1] - B.floorZ[0]) * (0.15 + 0.7 * j(k, 32));
    const n = 3 + Math.floor(j(k, 33) * 2.99);
    for (let i = 0; i < n; i++) {
      const a = j(k * 8 + i, 34) * 6.283;
      const d = 1.5 * Math.sqrt(j(k * 8 + i, 35));
      push(PROP_BOULDER, x + Math.cos(a) * d, cz + Math.sin(a) * d, 0.35 + 0.45 * j(k * 8 + i, 36), 0.5 + 0.2 * j(k * 8 + i, 37), a * 3, j(k * 8 + i, 38));
    }
  });
  const L = P.log;
  const logYaw = (k: number, s: number): number => (j(k, s) - 0.5) * 2 * L.yawMax + (j(k, s + 1) < 0.5 ? 0 : Math.PI);
  stepRow(chunk, seed, 41, L.stripStep[0], L.stripStep[1], (x, k) => {
    push(PROP_LOG, x, L.stripZ[0] + (L.stripZ[1] - L.stripZ[0]) * j(k, 42), L.len[0] + (L.len[1] - L.len[0]) * j(k, 43), L.r[0] + (L.r[1] - L.r[0]) * j(k, 44), logYaw(k, 45), j(k, 47));
  });
  stepRow(chunk, seed, 51, L.floorStep[0], L.floorStep[1], (x, k) => {
    push(PROP_LOG, x, B.floorZ[0] + (B.floorZ[1] - B.floorZ[0]) * j(k, 52), L.len[0] + (L.len[1] - L.len[0]) * j(k, 53), L.r[0] + (L.r[1] - L.r[0]) * j(k, 54), logYaw(k, 55), j(k, 57));
  });
  const S = P.stump;
  stepRow(chunk, seed, 61, S.step[0], S.step[1], (x, k) => {
    // Half on the back strip, half on the floor.
    const z = j(k, 62) < 0.5 ? B.stripZ[0] + (B.stripZ[1] - B.stripZ[0]) * j(k, 63) : B.floorZ[0] + (B.floorZ[1] - B.floorZ[0]) * j(k, 63);
    push(PROP_STUMP, x, z, S.h[0] + (S.h[1] - S.h[0]) * j(k, 64), S.r[0] + (S.r[1] - S.r[0]) * j(k, 65), j(k, 66) * 6.283, j(k, 67));
  });
  return out;
}

export interface PropTerrain {
  inRange(col: number): boolean;
  isWater(col: number): boolean;
  refuges: readonly { x0: number; x1: number }[];
}

/** World-dependent rules: dry generated land, ≥ 6 m from a refuge span, logs ≥ 10 m from a stream bank. */
export function propAllowed(p: PropSpec, t: PropTerrain): boolean {
  const col = Math.floor(p.x - meander(p.z));
  const reach = Math.ceil(p.kind === PROP_LOG ? P.logWaterM + p.size / 2 : p.size / 2 + 1);
  for (let c = col - reach; c <= col + reach; c++) {
    if (!t.inRange(c)) return false;
    if (t.isWater(c)) return false;
  }
  for (const r of t.refuges) if (p.x > r.x0 - P.refugeM && p.x < r.x1 + P.refugeM) return false;
  return true;
}

/** Collapse the vertices of the other prop kinds (instanced `iKind` vs per-vertex `aKind`). */
function patchKind(shader: WebGLProgramParametersWithUniforms): void {
  shader.vertexShader =
    `attribute float ${KIND_ATTR};\nattribute float iKind;\n` +
    shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nif (abs(${KIND_ATTR} - iKind) > 0.5) transformed = vec3(0.0);`);
}

const C_CHAR = liveColor(() => P.colors.char);
const C_FIRE_TINT = liveColor(() => P.colors.fireTint);
export const C_EMBER = liveColor(() => PROPS_3D.C_EMBER);
const C_ROCK_FIRE = liveColor(() => GROUND_ART.ROCK_FIRE.tint);
const C_ROCK_SOOT = liveColor(() => GROUND_ART.ROCK_FIRE.soot);
const PF = GROUND_ART.PROP_FIRE;
const pf = (v: number): string => v.toFixed(3);
/**
 * M96-5: fire light on props is a rim, not a face: point-light diffuse × lightK × smoothstep(rimLo, rimHi, N·L),
 * and the lit colour's luminance is capped (hue kept) below the bloom threshold. Emissive cracks are not capped.
 */
export function patchPropLight(frag: string): string {
  return (
    (frag.includes('float luma(') ? '' : LUMA_GLSL) +
    frag
      .replace('#include <lights_fragment_begin>', ShaderChunk.lights_fragment_begin.replace(
        'getPointLightInfo( pointLight, geometryPosition, directLight );',
        `getPointLightInfo( pointLight, geometryPosition, directLight );\n\t\tdirectLight.color *= ${pf(PF.lightK)} * smoothstep(${pf(PF.rimLo)}, ${pf(PF.rimHi)}, dot(geometryNormal, directLight.direction));`,
      ))
      .replace(
        'vec3 outgoingLight = reflectedLight.directDiffuse',
        `{ float erL = luma(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse); if (erL > ${pf(PF.lumaCap)}) { float erS = ${pf(PF.lumaCap)} / erL; reflectedLight.directDiffuse *= erS; reflectedLight.indirectDiffuse *= erS; } }\n\tvec3 outgoingLight = reflectedLight.directDiffuse`,
      )
  );
}
/** M96-5: CPU mirror of the lit-colour cap (linear RGB, Rec. 709 luminance ≤ lumaCap, hue kept). */
export function capPropLuma(c: Color): Color {
  const L = luminance([c.r, c.g, c.b]);
  return L > PF.lumaCap ? c.multiplyScalar(PF.lumaCap / L) : c;
}
const WHITE = new Color(1, 1, 1);

/** Instanced props view: one draw call for every visible boulder, log and stump. */
export class PropsView {
  readonly mesh: InstancedMesh;
  private readonly kindArr: Float32Array;
  private readonly kindAttr: InstancedBufferAttribute;
  private readonly em: Float32Array;
  private readonly emAttr: InstancedBufferAttribute;
  private readonly chunks = new Map<number, PropSpec[]>();
  private seed = Number.NaN;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly v = new Vector3();
  private readonly s = new Vector3();
  private readonly up = new Vector3(0, 1, 0);
  private readonly c = new Color();
  /** Instance capacity (P.cap at construction). */
  private readonly cap: number = P.cap;

  constructor(
    fog: FogUniforms,
    private handles: Readonly<Record<PropId, PropHandle>>,
  ) {
    this.kindArr = new Float32Array(this.cap);
    this.kindAttr = new InstancedBufferAttribute(this.kindArr, 1).setUsage(DynamicDrawUsage);
    this.em = new Float32Array(this.cap * 4);
    this.emAttr = new InstancedBufferAttribute(this.em, 4).setUsage(DynamicDrawUsage);
    const g = this.pack();
    // 'crack' emissive: burning/cooling logs show the M2 glowing cracks; rocks never do.
    const mat = emissiveLambert(fog, { vertexColors: true }, 'crack');
    const base = mat.onBeforeCompile.bind(mat);
    mat.onBeforeCompile = (shader, r) => {
      base(shader, r);
      patchKind(shader);
      shader.fragmentShader = patchPropLight(shader.fragmentShader);
    };
    mat.customProgramCacheKey = () => 'er-props';
    this.mesh = new InstancedMesh(g, mat, this.cap);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(this.cap * 3).fill(1), 3).setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.name = 'props';
    // Shadow caster for Engineer A's shadow pass (its setup decides whether it's used).
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
    depth.onBeforeCompile = patchKind;
    depth.customProgramCacheKey = () => 'er-props-depth';
    this.mesh.customDepthMaterial = depth;
  }

  /** The packed pieces with the per-instance kind and emissive attributes. */
  private pack(): BufferGeometry {
    const g = packProps(this.handles);
    g.setAttribute('iKind', this.kindAttr);
    g.setAttribute('aEm', this.emAttr);
    return g;
  }

  /** An authored prop's tier swap: the pack is rebuilt with `id` drawing `h`, then the old geometry freed. */
  redraw(id: PropId, h: PropHandle): void {
    this.handles = { ...this.handles, [id]: h };
    const old = this.mesh.geometry;
    this.mesh.geometry = this.pack();
    old.dispose();
  }

  /** Copies of `id` drawn this frame; a boulder counts each variant (debug `content.drawn`). */
  drawnOf(id: PropId): number {
    const kind = PROP_IDS.indexOf(id);
    let n = 0;
    for (let i = 0; i < this.mesh.count; i++) {
      const k = this.kindArr[i];
      if (k === kind || (kind === PROP_BOULDER && k !== PROP_LOG && k !== PROP_STUMP)) n++;
    }
    return n;
  }

  /** Cached chunk candidates; far chunks are evicted so memory stays flat over long runs. */
  private chunk(k: number, seed: number): PropSpec[] {
    let list = this.chunks.get(k);
    if (!list) {
      list = chunkProps(k, seed);
      this.chunks.set(k, list);
    }
    return list;
  }

  update(f: Frame): void {
    const t = f.world.terrain;
    const seed = f.world.seed;
    if (seed !== this.seed) {
      this.chunks.clear();
      this.seed = seed;
    }
    const dens = f.art.props;
    const fire = f.title ? null : f.world.fire;
    const half = halfWidthAt(f, P.floorZFar, 1.15);
    const k0 = Math.floor((f.camX - half) / P.chunkM);
    const k1 = Math.floor((f.camX + half) / P.chunkM);
    for (const k of this.chunks.keys()) if (k < k0 - 2 || k > k1 + 2) this.chunks.delete(k);
    const n1 = f.n;
    let n = 0;
    for (let k = k0; k <= k1 && n < this.cap; k++) {
      for (const p of this.chunk(k, seed)) {
        if (n >= this.cap) break;
        if (p.h > dens) continue;
        if (Math.abs(p.x - f.camX) > halfWidthAt(f, p.z, 1.1)) continue;
        if (!propAllowed(p, t)) continue;
        const col = Math.floor(p.x - meander(p.z));
        let char = 0;
        let crack = 0;
        if (fire && p.kind === PROP_LOG) {
          // Logs share the column burn state: burning glows, burnt goes charcoal with cooling cracks.
          const gs = fire.cellState(col, LAYER.GROUND);
          if (gs === CELL_BURNING) {
            char = 1;
            crack = 1;
          } else if (gs === CELL_BURNT) {
            char = 1;
            const bt = fire.burntAt[t.idx(col)] ?? -1;
            const age = bt >= 0 ? fire.time - bt : 99;
            crack = Math.max(0, 1 - age / FIRE_FX.CRACK_COOL_S);
          }
        }
        const y = floorY(t, p.x, p.z);
        this.q.setFromAxisAngle(this.up, p.yaw);
        if (p.kind === PROP_BOULDER) {
          // W7: seated on the lowest floor point under its footprint and sunk 15% (no floating edge on slopes).
          const rr = p.size * 0.45;
          const ym = Math.min(y, floorY(t, p.x - rr, p.z), floorY(t, p.x + rr, p.z), floorY(t, p.x, p.z - rr), floorY(t, p.x, p.z + rr));
          this.v.set(p.x, ym - 0.05 - 0.15 * p.size * 0.6 * p.r * 1.6, p.z);
          this.s.set(p.size, p.size * p.r * 1.6, p.size * (0.85 + 0.3 * p.h));
        } else if (p.kind === PROP_LOG) {
          // Bedded 40% into the litter.
          this.v.set(p.x, y + p.r * 0.6, p.z);
          this.s.set(p.size, p.r, p.r);
        } else {
          this.v.set(p.x, y - 0.05, p.z);
          this.s.set(p.r, p.size, p.r);
        }
        this.m.compose(this.v, this.q, this.s);
        this.mesh.setMatrixAt(n, this.m);
        // Fire mood darkens and warms the calm palette (§C.7 calm → n = 1); charred logs go to charcoal.
        this.c.copy(WHITE).lerp(C_FIRE_TINT(), n1);
        if (char > 0) this.c.copy(C_CHAR());
        // ── M4.5 W fix3 (P1-4): stone beside the fire reads as lit stone, not a salmon glow: the fire lights hit a
        // darker, warm-brown albedo (blend capped at GROUND_ART.ROCK_FIRE.k), soot-dark once the ground has burnt. ──
        if (fire && p.kind !== PROP_LOG) {
          let heat = 0;
          for (let dc = -3; dc <= 3; dc++) heat = Math.max(heat, fire.layerIntensity(col + dc, LAYER.GROUND) * (1 - Math.abs(dc) / 4));
          const burnt = fire.cellState(col, LAYER.GROUND) === CELL_BURNT;
          if (burnt) heat = Math.max(heat, 0.6);
          if (heat > 0) this.c.lerp(burnt ? C_ROCK_SOOT() : C_ROCK_FIRE(), Math.min(GROUND_ART.ROCK_FIRE.k, heat) / GROUND_ART.ROCK_FIRE.k * GROUND_ART.ROCK_FIRE.mix);
        }
        this.c.multiplyScalar(0.9 + 0.2 * p.h);
        this.mesh.setColorAt(n, this.c);
        this.kindArr[n] = p.kind === PROP_BOULDER ? boulderVariant(p.h) : p.kind;
        const e = crack * crack;
        this.em[n * 4] = C_EMBER().r * PF.crackGain * e;
        this.em[n * 4 + 1] = C_EMBER().g * PF.crackGain * e;
        this.em[n * 4 + 2] = C_EMBER().b * PF.crackGain * e;
        this.em[n * 4 + 3] = e > 0 ? 1 : 0;
        n++;
      }
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.kindAttr.needsUpdate = true;
    this.emAttr.needsUpdate = true;
  }

  reset(): void {
    this.chunks.clear();
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshLambertMaterial).dispose();
    this.mesh.customDepthMaterial?.dispose();
    this.mesh.dispose();
  }
}

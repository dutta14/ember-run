import { BufferAttribute, BufferGeometry, Color } from 'three';
import { ROCK_OUTCROP_3D } from '../../../config/look/three/refuges';
import type { RefugeDefOf } from '../../../sim/terrain';
import { openingEdge, openingTaper, type RockOpening } from '../../shared/rockShelter';
import { h01 } from '../frame';
import { liveColor } from '../liveColor';
import { buildShrubGeometry, buildTuftGeometry } from '../terrain/understoreyGeometry';

/**
 * The rock's code-owned dressing (M9.98, kept by M9.982 architecture §3): the dark veils inside the opening, the worn
 * dirt patch at the mouth, and the plants' sizes. Shared by the procedural outcrop (`rockOutcrop.ts`) and the authored
 * kit rock (`rockKit.ts`, `refugeGround.ts`), so both dress the same opening the same way.
 */

/** A plant on the rock: the forest's tuft or shrub kit (`s` its height scale). */
export interface RockPlant {
  kind: 'tuft' | 'shrub';
  x: number;
  y: number;
  z: number;
  s: number;
  yaw: number;
  /** 0..1: the tint's mix (tufts: olive → straw; shrubs: value). */
  tint: number;
}

/** What the dressing reads: the rock, its opening (`rockOpening`, heights over `floor`) and the drawn ground. */
export interface RockDressCtx extends RockOpening {
  def: RefugeDefOf<'rock'>;
  floor: number;
  footAt: (x: number) => number;
}

const C_WORN = liveColor(() => ROCK_OUTCROP_3D.C_SOIL);

let rises: { tuft: number; shrub: number } | null = null;

/**
 * A plant's top over its foot per unit of its scale: the forest's tuft, or a shrub's tallest leaf mass (the core,
 * lifted 0.1 and scaled 0.7 × 1.1 up, as `content/generators/rock.ts` places it).
 */
export function plantRise(kind: RockPlant['kind']): number {
  if (!rises) {
    const t = buildTuftGeometry();
    const b = buildShrubGeometry();
    t.computeBoundingBox();
    b.computeBoundingBox();
    rises = { tuft: t.boundingBox?.max.y ?? 1, shrub: 0.1 + 0.77 * (b.boundingBox?.max.y ?? 1) };
    t.dispose();
    b.dispose();
  }
  return rises[kind];
}

const tapered = { sx: 1, sy: 1 };

/** The interior's scale at `d` metres in from the face: across (sx) and up (sy); reused, read at once. */
export function taper(d: number): { sx: number; sy: number } {
  return openingTaper(d, tapered);
}

/** The opening's outline at `d` in from the face, from the left foot over the apex to the right foot. */
export function ring(x: RockDressCtx, d: number, out: [number, number][]): [number, number][] {
  const { sx, sy } = taper(d);
  out.length = 0;
  const lo = x.floor - ROCK_OUTCROP_3D.RING_DROP;
  const n = ROCK_OUTCROP_3D.RING_N;
  for (let i = 0; i <= n; i++) out.push([x.m + (openingEdge(x, -1, i / n) - x.m) * sx, lo + (x.floor + (x.apex * i) / n - lo) * sy]);
  for (let i = n - 1; i >= 0; i--) out.push([x.m + (openingEdge(x, 1, i / n) - x.m) * sx, lo + (x.floor + (x.apex * i) / n - lo) * sy]);
  return out;
}

/** The worn dirt patch: an irregular soft-edged oval on the ground in front of the mouth, running into it. */
export function worn(x: RockDressCtx): BufferGeometry {
  const O = ROCK_OUTCROP_3D;
  const N = 14;
  const cz = O.FACE_Z + O.WORN_D / 2 - 0.15;
  const rx = x.hw + O.WORN_PAD;
  const rz = O.WORN_D / 2 + 0.15;
  const pos: number[] = [];
  const col: number[] = [];
  const c = new Color().copy(C_WORN()).multiplyScalar(0.7);
  const put = (px: number, pz: number, alpha: number): void => {
    pos.push(px, x.footAt(px) + 0.03, pz);
    col.push(c.r, c.g, c.b, alpha);
  };
  put(x.m, cz, 0.6);
  for (const [k, alpha] of [
    [0.6, 0.35],
    [1, 0],
  ] as const)
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const j = 0.8 + 0.35 * h01(x.def.mass.seed + i, k === 1 ? 81 : 82);
      put(x.m + Math.cos(a) * rx * k * j, cz + Math.sin(a) * rz * k * j, alpha);
    }
  const idx: number[] = [];
  for (let i = 0; i < N; i++) {
    const a = 1 + i;
    const b = 1 + ((i + 1) % N);
    idx.push(0, b, a, a, b, b + N, a, b + N, a + N);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** One veil: the outline (x, y) at `z`, fanned from (`cx`, `cy`) inside it. */
export interface VeilRing {
  z: number;
  cx: number;
  cy: number;
  ring: readonly (readonly [number, number])[];
  /** When set (as many points as `ring`): the veil is fully dark inside this outline and fades to clear out to `ring` (the knoll's arch, decision 50). */
  core?: readonly (readonly [number, number])[];
}

/** Dark veils across the interior at `VEIL_AT` (less the first `skip`): fans of the opening's outline there. */
export function veil(x: RockDressCtx, skip: number): BufferGeometry {
  const O = ROCK_OUTCROP_3D;
  return veilOf(
    O.VEIL_AT.slice(skip).map((d) => ({
      z: O.FACE_Z - d,
      cx: x.m,
      cy: x.floor + x.apex * 0.35 * taper(d).sy,
      ring: ring(x, d, []),
    })),
  );
}

/**
 * The veils' mesh: each ring a fan from its centre (the authored rock's are measured, `rockInterior.ts`). A ring with a
 * `core` is dark to it and fades to clear at its outline: then the mesh carries an RGBA `color` (black, the alpha the
 * fade) for a vertex-coloured veil material, and `userData.cores` the cores' vertex ranges.
 */
export function veilOf(rings: readonly VeilRing[], quads: readonly (readonly (readonly [number, number, number])[])[] = []): BufferGeometry {
  const pos: number[] = [];
  const alpha: number[] = [];
  const idx: number[] = [];
  const cores: [number, number][] = [];
  for (const r of rings) {
    const i0 = pos.length / 3;
    pos.push(r.cx, r.cy, r.z);
    alpha.push(1);
    const n = r.ring.length;
    if (r.core && r.core.length === n) {
      cores.push([i0 + 1, i0 + 1 + n]);
      for (const [px, py] of r.core) {
        pos.push(px, py, r.z);
        alpha.push(1);
      }
      for (const [px, py] of r.ring) {
        pos.push(px, py, r.z);
        alpha.push(0);
      }
      for (let i = 1; i <= n; i++) {
        const j = i === n ? 1 : i + 1;
        idx.push(i0, i0 + j, i0 + i);
        idx.push(i0 + i, i0 + j, i0 + n + j, i0 + i, i0 + n + j, i0 + n + i);
      }
      continue;
    }
    for (const [px, py] of r.ring) {
      pos.push(px, py, r.z);
      alpha.push(1);
    }
    for (let i = 1; i <= n; i++) idx.push(i0, i0 + (i === n ? 1 : i + 1), i0 + i);
  }
  // Extra flat pieces (four corners each), e.g. the kit's floor veil; `userData.flatFrom` is their first vertex.
  const flatFrom = pos.length / 3;
  for (const q of quads) {
    const i0 = pos.length / 3;
    for (const [px, py, pz] of q) {
      pos.push(px, py, pz);
      alpha.push(1);
    }
    idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  if (rings.some((r) => r.core))
    g.setAttribute('color', new BufferAttribute(Float32Array.from(alpha.flatMap((a) => [0, 0, 0, a])), 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.userData.flatFrom = flatFrom;
  // The dark cores' vertex ranges [from, to): each lies inside its ring's outline.
  g.userData.cores = cores;
  return g;
}

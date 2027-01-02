import { PINE_GAMEPLAY } from '../biomes/pine/gameplay';
import { createDirector, updatePressure } from './director';
import { deriveRng } from './rng';
import { World } from './world';
import { pendingRepin } from './pendingRepin.fixture';

/**
 * M7 P3 (architecture §6): terrain parity far past GOLDEN's 350 m. Written and pinned on the untouched M6 code;
 * the pins are never edited during M7. A changed hash means a moved draw or a changed float operation order.
 * M9.98 re-pinned them once (decision 6) for the new rock defs; everything before each seed's first rock is unchanged.
 */

const SEEDS = [1, 7, 42, 1234] as const;
const TO_X = 6000;

/** Every per-column typed array on `Terrain` at kickoff. A new array fails here, so it gets added to the hash. */
const ARRAYS = ['canopyFuel', 'groundFuel', 'height', 'moisture', 'refugeKindAt', 'shrubFuel', 'treeAt', 'water'];

class Fnv {
  private h = 0x811c9dc5;
  bytes(b: Uint8Array): void {
    for (let i = 0; i < b.length; i++) {
      this.h ^= b[i] ?? 0;
      this.h = Math.imul(this.h, 0x01000193) >>> 0;
    }
  }
  f64(...xs: number[]): void {
    this.bytes(new Uint8Array(new Float64Array(xs).buffer));
  }
  str(s: string): void {
    this.bytes(new TextEncoder().encode(s));
  }
  hex(): string {
    return this.h.toString(16).padStart(8, '0');
  }
}

function terrainHash(seed: number): string {
  const t = new World({ seed }).terrain;
  t.ensure(TO_X);
  const n = t.idx(t.generatedTo);
  const h = new Fnv();
  const found = Object.keys(t)
    .filter((k) => ArrayBuffer.isView((t as unknown as Record<string, unknown>)[k]))
    .sort();
  expect(found).toEqual(ARRAYS);
  for (const k of found) {
    const a = (t as unknown as Record<string, Float32Array | Uint8Array | Int32Array>)[k];
    if (!a) continue;
    h.str(k);
    h.bytes(new Uint8Array(a.buffer, a.byteOffset, n * a.BYTES_PER_ELEMENT));
  }
  for (const r of t.refuges) {
    h.str(r.kind);
    h.f64(r.id, r.x0, r.x1, r.bedY, r.waterY);
    if (r.kind === 'rock') h.f64(r.shelter.x0, r.shelter.x1, r.mass.height, r.mass.depth, r.mass.seed);
  }
  for (const tr of t.trees) h.f64(tr.x, tr.col, tr.height, tr.trunkW);
  h.str('rabbits');
  h.f64(...t.rabbitSpawns);
  h.str('deer');
  h.f64(...t.deerSpawns);
  h.str('base');
  for (let i = 0; i < 64; i++) h.f64(t.baseHeight(-60 + i * 94.37));
  return `${t.generatedTo}:${t.refuges.length}:${t.trees.length}:${h.hex()}`;
}

describe('M7 P3: terrain parity to 6 km', () => {
  const PINS: Record<(typeof SEEDS)[number], string> = {
    1: '6084:20:1013:bee1a738',
    7: '6084:20:1021:a34ca226',
    42: '6084:20:1031:153bf05b',
    1234: '6084:21:1036:d9d23c2b',
  };
  for (const seed of SEEDS) {
    it.skipIf(pendingRepin(`terrainParity › seed ${seed}`))(`seed ${seed}: every per-column array, refuge, tree, spawn and base height is unchanged`, () => {
      expect(terrainHash(seed)).toBe(PINS[seed]);
    });
  }

  it.skipIf(pendingRepin('terrainParity › director wind and dryness'))('director wind and dryness at 0, 500, 1000 and 3000 m are unchanged', () => {
    const d = createDirector(0, deriveRng(1, 'runtime'));
    const out: string[] = [];
    for (const m of [0, 500, 1000, 3000]) {
      updatePressure(d, m, PINE_GAMEPLAY.wind.MULT);
      out.push(`${m}:${d.wind}:${d.dryness}:${d.spotScale}`);
    }
    expect(out).toEqual(['0:2.5:1:0', '500:3:0.875:1.3333333333333333', '1000:3.5:0.75:1.6666666666666665', '3000:5.5:0.4:3']);
  });
});

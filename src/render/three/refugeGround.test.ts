import { describe, expect, it } from 'vitest';
import { Group, Mesh, type BufferAttribute } from 'three';
import { World } from '../../sim/world';
import type { RefugeDefOf } from '../../sim/terrain';
import { QUALITY } from '../../config/look/quality';
import { createFogUniforms } from './materials';
import { rockModel } from './content/generators/rock';
import type { HandleOf } from './content/kit';
import type { Frame } from './frame';
import { RefugeGround } from './refugeGround';

/** A world whose terrain has planned a rock but not generated its columns yet (and one generated past it). */
function rockBeyondEdge(): { early: World; late: World; def: RefugeDefOf<'rock'> } {
  for (let seed = 1; seed <= 200; seed++) {
    const early = new World({ seed });
    for (let x = 512; x < 4000; x += 256) {
      early.terrain.ensure(x);
      const def = early.terrain.refuges.find((d): d is RefugeDefOf<'rock'> => d.kind === 'rock' && d.x0 - 4 > early.terrain.generatedTo);
      if (!def) continue;
      const late = new World({ seed });
      late.terrain.ensure(def.x1 + 64);
      return { early, late, def };
    }
  }
  throw new Error('no rock planned beyond the generated edge in seeds 1–200');
}

function positions(w: World, def: RefugeDefOf<'rock'>): Float32Array {
  const handle = rockModel({ fog: createFogUniforms() } as never) as unknown as HandleOf<'model'>;
  const g = new RefugeGround(createFogUniforms(), handle);
  g.update({ world: w, caps: QUALITY.low } as unknown as Frame, [def], def.x0 - 10, def.x1 + 10);
  let out: Float32Array | null = null;
  g.group.traverse((o) => {
    if (o instanceof Mesh && !(o instanceof Group)) out = (o.geometry.getAttribute('position') as BufferAttribute).array as Float32Array;
  });
  if (!out) throw new Error('no outcrop placed');
  return out;
}

describe('RefugeGround (M9.98 review: an outcrop is built once, maybe before its terrain is generated)', () => {
  it('seats the outcrop on the base height, the same whether or not its columns are generated yet', () => {
    const { early, late, def } = rockBeyondEdge();
    const a = positions(early, def);
    const b = positions(late, def);
    expect(a.length).toBe(b.length);
    let worst = 0;
    for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs((a[i] ?? 0) - (b[i] ?? 0)));
    expect(worst).toBeLessThan(1e-6);
    // The lowest vertex sits at or under the base height across the span (the foot is buried, never floating).
    let lo = Infinity;
    for (let i = 1; i < a.length; i += 3) lo = Math.min(lo, a[i] ?? 0);
    expect(lo).toBeLessThanOrEqual(Math.min(...[def.x0, (def.x0 + def.x1) / 2, def.x1].map((x) => early.terrain.baseHeight(x))));
  });
});

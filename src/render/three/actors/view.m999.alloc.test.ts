import { getHeapStatistics, setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { BufferGeometry, Material, Object3D, Texture } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { FOLLOWER } from '../../../config/rules/animals';
import { SIM } from '../../../config/rules/engine';
import type { Rabbit } from '../../../sim/followers';
import { animal, disposeRigs, REFUGE, rig, step, type Rig } from './view.fixture';

/**
 * M9.99 criterion 71: no growth attributable to the exit. Over cycles of 600 frames with leavers on stage throughout (two waves of
 * four, the second escaping as the first walks off), after twelve cycles have warmed the pools and the code: no object three hands an
 * id to (geometry, material, texture, object) and no heap kept after a full collection. (Bytes per frame aren't read
 * here: under the test's unoptimised code every float is a boxed heap number, so the count is the interpreter's, not
 * the exit's; the pass holds no per-frame arrays, closures or iterators by construction, decision 40.)
 */

afterEach(disposeRigs);

setFlagsFromString('--expose_gc');
const gc = runInNewContext('gc') as () => void;

const FRAMES = 600;
/** The second wave escapes as the first walks off, so leavers are on stage for all 600 frames. */
const WAVE_B = 240;
const WARM = 12;
const MEASURED = 4;
/**
 * Heap the measured cycles may keep after a full collection, bytes: V8's own code and feedback still settling (about
 * 25 kB here; a heap-snapshot diff shows no JS object growing), where keeping one leaver's record a frame would be ~1 MB.
 */
const RETAINED = 64 * 1024;

const used = (): number => getHeapStatistics().used_heap_size;

/** The next id of each three counter (every new Object3D, Material, BufferGeometry or Texture takes one). */
function ids(): number[] {
  return [new BufferGeometry().id, new Material().id, new Texture().id, new Object3D().id];
}

/**
 * One cycle from frame `i0`: eight rabbits and deer (ids from `base`) banked at the refuge; after a frame banked, four escape and four
 * `WAVE_B` frames later, and each wave leaves the sim's list `ESCAPE_S` after it escapes.
 */
function cycle(r: Rig, i0: number, base: number, each?: () => void): void {
  const a: Rabbit[] = [];
  for (let i = 0; i < 8; i++) a.push(animal(base + i, i % 2 ? 'deer' : 'rabbit', 'banked'));
  const stay = Math.round(FOLLOWER.ESCAPE_S / SIM.DT);
  let live = a;
  for (let i = 0; i < FRAMES; i++) {
    if (i === 1 || i === WAVE_B) for (const x of a.slice(i === 1 ? 0 : 4, i === 1 ? 4 : 8)) Object.assign(x, { state: 'escaping', stateT: (i0 + i) * SIM.DT });
    if (i === 1 + stay) live = a.slice(4);
    if (i === WAVE_B + stay) live = [];
    step(r, i0 + i, live, 0);
    each?.();
  }
}

describe('the exit grows nothing over 600 frames (M9.99 criterion 71)', () => {
  it('cycles of 600 frames with leavers on stage make no three objects and keep no heap', async () => {
    const r = await rig('high');
    r.stream.on = true;
    r.view.refugeBanked(REFUGE);
    // Warm-up: the pools fill (each cycle overlaps the last one's final leavers) and the code settles (V8 keeps its
    // compiled code and feedback on the heap, so early cycles grow for reasons that are not the exit's).
    for (let k = 0; k < WARM; k++) cycle(r, k * FRAMES, k % 2 ? 101 : 1);
    gc();
    const heap0 = used();
    const id0 = ids();
    let busy = 0;
    for (let k = WARM; k < WARM + MEASURED; k++) {
      cycle(r, k * FRAMES, k % 2 ? 101 : 1, () => {
        if (r.view.leavers().length > 0) busy++;
      });
    }
    const grew = ids().map((v, k) => v - (id0[k] ?? 0) - 1);
    gc();
    expect(busy, 'frames with leavers on stage').toBe(MEASURED * FRAMES);
    expect(grew, 'three ids taken (geometry, material, texture, object)').toEqual([0, 0, 0, 0]);
    expect(used() - heap0, 'heap kept after a full collection, bytes').toBeLessThanOrEqual(RETAINED);
  }, 120_000);
});

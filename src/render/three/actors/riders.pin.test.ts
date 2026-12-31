import { createHash } from 'node:crypto';
import { Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Rabbit } from '../../../sim/followers';
import type { Frame } from '../frame';
import { callPose, lookYaw, swoopPose, type CallPose } from '../species/owlMotion';
import { restPose } from '../species/types';
import type { FollowerDraw } from './followerDraw';
import type { FoxActor } from './fox';
import type { ActorParts } from './parts';
import { Riders } from './riders';

/**
 * M9.97 QA: the two paths render parity does not reach (decision 19), pinned from the untouched code at `8f6f038`:
 * the owlet look-around (`lookYaw`, also the idle look) and the carried owlets' pose (`Riders.drawRider`, the rest
 * head yaw). The call and swoop curves and the call-arc rings ride along. Never edit the hashes.
 */
/** Rounded to 1e-6: `hash3` multiplies a sine by 43,758, so a last-bit difference in `Math.sin` between CPUs (pinned on ARM, CI on x64) shows. */
const hash = (xs: readonly number[]): string => createHash('sha256').update(xs.map((x) => (Math.round(x * 1e6) / 1e6 || 0).toString()).join()).digest('hex').slice(0, 16);

/**
 * M9.985 decision 7: pins that P15 (the seat on `socket_back`, without the old bob lift) and P17 (the climb-out beat inside
 * the swoop) move on purpose, held at their old values (not re-pinned) until the owner signs off the preview. After
 * sign-off: empty this set and re-pin with `-u` in the same commit as render parity's (the README lists them).
 */
const PENDING_REPIN: ReadonlySet<'swoop' | 'carried'> = new Set(['swoop', 'carried']);
const pinned = (key: 'swoop' | 'carried'): typeof it | typeof it.skip => (PENDING_REPIN.has(key) ? it.skip : it);

describe('owlet motion pins (M9.97 QA, from 8f6f038)', () => {
  it('keeps the look-around curve', () => {
    const out: number[] = [];
    for (let salt = 0; salt < 6; salt++) for (let t = 0; t < 30; t += 0.037) out.push(lookYaw(t, salt, 0), lookYaw(t, salt, 0.4));
    expect(hash(out)).toMatchInlineSnapshot(`"5070a2e54055df1c"`);
  });

  pinned('swoop')('keeps the call and swoop curves', () => {
    const out: number[] = [];
    const cp: CallPose = { stretch: 1, lean: 0, headPitch: 0, call: 0 };
    for (let a = 0; a < 6; a += 0.021) {
      callPose(a, cp);
      out.push(cp.stretch, cp.lean, cp.headPitch, cp.call);
    }
    for (const rm of [false, true]) for (let t = 0; t < 4; t += 0.019) out.push(...Object.values(swoopPose(t, 3, rm)).map(Number));
    expect(hash(out)).toMatchInlineSnapshot(`"99e257ace8513b1d"`);
  });

  pinned('carried')('keeps the carried owlets\' pose (seat, steadying, head yaw)', () => {
    const body = new Object3D();
    const root = new Object3D();
    root.add(body);
    const fox = { root, body, back: body, backAt: new Vector3(), backRest: new Vector3(), run: 0 } as unknown as FoxActor & { run: number };
    const out: number[] = [];
    const draw = { push: (m: { elements: number[] }, lp: { headYaw: number; headPitch: number }) => out.push(...m.elements, lp.headYaw, lp.headPitch) };
    const species = { rabbit: draw, deer: draw, owlet: draw } as unknown as Record<'rabbit' | 'deer' | 'owlet', FollowerDraw>;
    const riders = new Riders(fox, species, { rabbit: null, deer: null, owlet: null }, {} as ActorParts, restPose());
    for (const reducedMotion of [false, true])
      for (let k = 0; k < 40; k++) {
        const t = k * 0.173;
        root.rotation.y = k % 2 ? Math.PI : 0.2;
        body.rotation.z = 0.15 * Math.sin(t * 3);
        body.position.y = 0.05 * Math.sin(t * 7);
        body.scale.set(1 + 0.03 * Math.sin(t), 1 - 0.04 * Math.sin(t), 1);
        (fox as { run: number }).run = (k % 5) / 4;
        const f = { time: t, flags: { reducedMotion } } as unknown as Frame;
        for (let i = 0; i < 2; i++) riders.drawRider(f, { kind: 'owlet', id: 3 + i } as unknown as Rabbit, i);
      }
    expect(out.length).toBeGreaterThan(0);
    expect(hash(out)).toMatchInlineSnapshot(`"d811d9a1c8c727a8"`);
  });

  it('keeps the call pose and its sound-arc rings', () => {
    const out: number[] = [];
    const rings = { pushC: (...a: number[]) => out.push(...a.map(Number)) };
    const riders = new Riders({} as FoxActor, {} as Record<'rabbit' | 'deer' | 'owlet', FollowerDraw>, { rabbit: null, deer: null, owlet: null }, { rings } as unknown as ActorParts, restPose());
    for (const reducedMotion of [false, true])
      for (let t = 0; t < 12; t += 0.029) {
        const f = { c0: 0, c1: 200, world: { time: t }, flags: { reducedMotion } } as unknown as Frame;
        const cp = riders.callPose(f, 100, 1.2, -0.5);
        out.push(cp.stretch, cp.lean, cp.headPitch, cp.call);
      }
    out.push(riders.callPose({ c0: 0, c1: 50, world: { time: 1 }, flags: { reducedMotion: false } } as unknown as Frame, 100, 1, 0).stretch);
    expect(hash(out)).toMatchInlineSnapshot(`"3c357f32dff6a3cd"`);
  });
});

// @vitest-environment node
import { MeshBasicMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SHAKE_3D } from '../../../config/look/actors/shake';
import { deerRig } from '../content/generators/procedural/deer/body';
import { rabbitRig } from '../content/generators/procedural/rabbit/body';
import { bindGait } from '../content/legSolver';
import { bindJoints, poseQuadruped } from '../content/poseQuadruped';
import { rigidInstance } from '../content/rigidSkin';
import { FOLLOWER_RIG } from './followerRig';
import { restShake, shakeAt, shakeSeconds, type ShakeRolls } from './followerShake';
import { FOLLOWER_MOTION } from './motion';
import { restPose } from './types';

/**
 * M9.99 WP-2: the follower shake-dry's curves (pm-spec criteria 32–34) and, on the procedural skeletons, its planted
 * feet and steady root (criterion 35). The signature test reads the tracks alone, never the species.
 */
type Kind = 'rabbit' | 'deer';
type Track = 'head' | 'body' | 'hind' | 'tail';
const DT = 1 / 600;
const DEG = 180 / Math.PI;

/** Every channel of `k`'s shake, sampled every DT over its length. */
function tracks(k: Kind): ShakeRolls[] {
  const out: ShakeRolls[] = [];
  for (let t = 0; t <= shakeSeconds(k) + 1e-9; t += DT) out.push(shakeAt(k, t, restShake()));
  return out;
}

const peak = (xs: readonly ShakeRolls[], c: keyof ShakeRolls): number => Math.max(...xs.map((x) => Math.abs(x[c]))) * DEG;
/** The time (s) of a track's largest positive peak. */
const peakAt = (xs: readonly ShakeRolls[], c: Track): number => {
  let best = 0;
  xs.forEach((x, i) => {
    if (x[c] > (xs[best]?.[c] ?? 0)) best = i;
  });
  return best * DT;
};
/** Dominant frequency (Hz) from the upward zero crossings of a track, between its first and last. */
function hz(xs: readonly ShakeRolls[], c: Track): number {
  const up: number[] = [];
  for (let i = 1; i < xs.length; i++) if ((xs[i - 1]?.[c] ?? 0) <= 0 && (xs[i]?.[c] ?? 0) > 0) up.push(i * DT);
  return (up.length - 1) / ((up[up.length - 1] ?? 0) - (up[0] ?? 0));
}
/** The lag (s) from the front of the spine chain to its back. */
const lag = (xs: readonly ShakeRolls[], front: Track, back: Track): number => {
  const a = peakAt(xs, front);
  // The back bone's nearest peak at or after the front's (a rabbit's in-phase body has one within a cycle).
  let best = Infinity;
  for (let i = Math.round(a / DT); i < xs.length - 1; i++) {
    const p = xs[i - 1]?.[back] ?? 0;
    const q = xs[i]?.[back] ?? 0;
    const r = xs[i + 1]?.[back] ?? 0;
    if (q > 0 && q >= p && q >= r) {
      best = i * DT - a;
      break;
    }
  }
  return best;
};

/** The lag (s) from the front track's largest swing either way to the back track's next swing either way (sign blind). */
function swingLag(xs: readonly ShakeRolls[], front: Track, back: Track): number {
  const abs = xs.map((x) => ({ ...x, [front]: Math.abs(x[front]), [back]: Math.abs(x[back]) }));
  return lag(abs, front, back);
}
/** The shake's signature from tracks alone: its dominant frequency and head-to-back lag. */
const signature = (xs: readonly ShakeRolls[]): { hz: number; lag: number } => ({ hz: hz(xs, 'body'), lag: swingLag(xs, 'head', 'hind') });
const classify = (s: { hz: number; lag: number }, other: { hz: number; lag: number }): 'quick' | 'wave' =>
  s.hz >= 1.6 * other.hz && other.lag >= 3 * s.lag ? 'quick' : 'wave';

describe('the follower shake-dry curves (M9.99 WP-2)', () => {
  it('shakes the rabbit whole-body at 8–12 Hz, 12–25° at the spine root, in step, with both ears flicking ≥ 20° (criterion 32)', () => {
    const r = tracks('rabbit');
    const f = hz(r, 'body');
    expect(f).toBeGreaterThanOrEqual(8);
    expect(f).toBeLessThanOrEqual(12);
    expect(peak(r, 'body')).toBeGreaterThanOrEqual(12);
    expect(peak(r, 'body')).toBeLessThanOrEqual(25);
    expect(Math.abs(lag(r, 'body', 'hind'))).toBeLessThanOrEqual(0.02);
    // The head rolls against the body, peaking as it does.
    const head = r.map((x) => ({ ...x, head: -x.head }));
    expect(Math.abs(peakAt(head, 'head') - peakAt(r, 'body'))).toBeLessThanOrEqual(0.02);
    expect(peak(r, 'earR')).toBeGreaterThanOrEqual(20);
    expect(peak(r, 'earL')).toBeGreaterThanOrEqual(20);
  });

  it('ripples the deer head to tail at 3–5.5 Hz (decision 10), 6–15° on the spine, each bone 0.03–0.08 s behind the one in front (criterion 33)', () => {
    const d = tracks('deer');
    const chain: Track[] = ['head', 'body', 'hind'];
    for (const c of chain) {
      expect(hz(d, c), c).toBeGreaterThanOrEqual(3);
      expect(hz(d, c), c).toBeLessThanOrEqual(5.5);
      expect(peak(d, c), c).toBeGreaterThanOrEqual(6);
      expect(peak(d, c), c).toBeLessThanOrEqual(15);
    }
    const chainLags = [lag(d, 'head', 'body'), lag(d, 'body', 'hind'), lag(d, 'hind', 'tail')];
    for (const l of chainLags) {
      expect(l).toBeGreaterThanOrEqual(0.03);
      expect(l).toBeLessThanOrEqual(0.08);
    }
    expect(lag(d, 'head', 'tail')).toBeGreaterThanOrEqual(0.06);
  });

  it('tells the two shakes apart from the bone tracks alone, and not if both had one signature (criterion 34)', () => {
    const r = signature(tracks('rabbit'));
    const d = signature(tracks('deer'));
    expect(r.hz).toBeGreaterThanOrEqual(1.6 * d.hz);
    expect(d.lag).toBeGreaterThanOrEqual(3 * r.lag);
    expect([classify(r, d), classify(d, r)]).toEqual(['quick', 'wave']);
    expect([classify(r, r), classify(d, d)]).toEqual(['wave', 'wave']);
  });

  it('rests every channel outside the shake, and for a species with none', () => {
    for (const k of ['rabbit', 'deer'] as const) {
      expect(shakeAt(k, -DT, restShake())).toEqual(restShake());
      expect(shakeAt(k, shakeSeconds(k) + DT, restShake())).toEqual(restShake());
    }
    expect(shakeSeconds('owlet')).toBe(0);
    expect(shakeAt('owlet', 0.2, restShake())).toEqual(restShake());
    expect(SHAKE_3D.rabbit.S).toBeLessThan(SHAKE_3D.deer.S);
  });
});

describe('the shake-dry on the skeletons (M9.99 criterion 35)', () => {
  for (const k of ['rabbit', 'deer'] as const) {
    it(`keeps the ${k}'s four feet planted and its root over its stance through the shake`, () => {
      for (const S of [1, 1.9]) {
        const inst = rigidInstance((k === 'rabbit' ? rabbitRig : deerRig)(), new MeshBasicMaterial(), []);
        const joints = bindJoints(inst);
        const bind = bindGait(inst, joints);
        const p = restPose();
        inst.root.scale.setScalar(S * FOLLOWER_MOTION[k].scale);
        const soles: Vector3[][] = [];
        const roots: Vector3[] = [];
        for (let t = 0; t <= shakeSeconds(k) + 1e-9; t += 1 / 60) {
          shakeAt(k, t, p.shake);
          poseQuadruped(p, FOLLOWER_MOTION[k], joints, FOLLOWER_RIG[k], bind);
          inst.root.updateMatrixWorld(true);
          soles.push(bind.legs.map((L) => (L ? L.lower.bone.localToWorld(L.soleLocal.clone()) : new Vector3())));
          roots.push(inst.bone('body')?.getWorldPosition(new Vector3()) ?? new Vector3());
        }
        const s0 = soles[0] ?? [];
        const drift = Math.max(...soles.flatMap((fr) => fr.map((v, i) => Math.hypot(v.x - (s0[i]?.x ?? 0), v.z - (s0[i]?.z ?? 0)))));
        const r0 = roots[0] ?? new Vector3();
        const root = Math.max(...roots.map((v) => Math.hypot(v.x - r0.x, v.z - r0.z)));
        expect(drift, `${k} S ${S} feet`).toBeLessThanOrEqual(0.01 * S);
        expect(root, `${k} S ${S} root`).toBeLessThanOrEqual(0.02 * S);
      }
    });
  }
});

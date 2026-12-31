/**
 * M9.985 criteria 28 and 29 (decision 31): no follower bone turns further between two 60 Hz frames than the limit, in
 * each state and across every state change the sim can produce. The limit is 30°; the rabbit's fast bound itself turns
 * further at speed (its short fore paw's two-bone reach, Still weak), so a rabbit frame on the fast bound is held to
 * the steady bound's own worst turn at that speed instead, solved here off the stage: a change may add nothing to it.
 */
import { describe, expect, it, vi } from 'vitest';
import { MeshBasicMaterial, Quaternion, type Bone, type Mesh, type Object3D } from 'three';

/** A state change at `at` s: the stage plays `next` from then on, with its own clock starting there. */
const swap = vi.hoisted(() => ({ at: Number.POSITIVE_INFINITY, next: '' }));

vi.mock('three', async (importOriginal) => {
  const t = await importOriginal<typeof import('three')>();
  class FakeWebGLRenderer {
    constructor() {
      const data: Record<string, unknown> = { domElement: document.createElement('canvas'), toneMappingExposure: 1, info: { programs: [] }, shadowMap: { enabled: false } };
      const impl: Record<string, (...a: never[]) => unknown> = {
        render: () => undefined,
        getContext: () => null,
      };
      return new Proxy(data, {
        get: (o, p) => (typeof p === 'symbol' ? undefined : (impl[p] ?? (p in o ? o[p] : () => undefined))),
        set: (o, p, v) => ((o[p as string] = v), true),
      });
    }
  }
  return { ...t, WebGLRenderer: FakeWebGLRenderer };
});

vi.mock('./states', async (importOriginal) => {
  const s = await importOriginal<typeof import('./states')>();
  return {
    ...s,
    sceneAt: (a: Parameters<typeof s.sceneAt>[0], st: Parameters<typeof s.sceneAt>[1], t: number, pose: Parameters<typeof s.sceneAt>[3]) => {
      if (t < swap.at) return s.sceneAt(a, st, t, pose);
      const sc = s.sceneAt(a, swap.next as typeof st, t - swap.at, pose);
      for (const r of sc.followers) r.stateT += swap.at;
      return sc;
    },
  };
});

const { createStage, disposeStage, states } = await import('./index');
const { FOX } = await import('../config/rules/fox');
const { RENDER3D } = await import('../config/look/camera');
const { EXIT_3D } = await import('../config/look/actors/exit');
const { FOLLOWERS_VIEW_3D } = await import('../config/look/actors/motion');
const { FOLLOWER_POSES_3D } = await import('../config/look/actors/stage');
const { FOLLOWER_MOTION } = await import('../render/three/species/motion');
const { FOLLOWER_RIG } = await import('../render/three/species/followerRig');
const { gaitHz, gaitTop, stepGaitMode } = await import('../render/three/species/followerGait');
const { followerStride } = await import('../render/three/species/gait');
const { restPose } = await import('../render/three/species/types');
const { bindGait } = await import('../render/three/content/legSolver');
const { bindJoints, poseQuadruped } = await import('../render/three/content/poseQuadruped');
const { rigidInstance } = await import('../render/three/content/rigidSkin');
const { rabbitRig } = await import('../render/three/content/generators/procedural/rabbit/body');

type Stage = Awaited<ReturnType<typeof createStage>>;
type StateId = Parameters<Stage['setState']>[0];
type Kind = 'rabbit' | 'deer';
type Bones = Map<string, Quaternion>;

const STEP = 1 / 60;
const LIMIT = 30;
const TAU = 2 * Math.PI;

const angle = (a: Quaternion, b: Quaternion): number => 2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))) * (180 / Math.PI);
const maxTurn = (a: Bones, b: Bones): number => Math.max(0, ...[...a].map(([n, q]) => (b.has(n) ? angle(q, b.get(n) as Quaternion) : 0)));
const bonesUnder = (root: Object3D | undefined): Bones => {
  const out: Bones = new Map();
  root?.traverse((o) => {
    if ((o as Bone).isBone) out.set(o.name, o.quaternion.clone());
  });
  return out;
};
/** The first drawn skinned copy's bones (local rotations, by name). */
const bonesOf = (stage: Stage, id: string): Bones =>
  bonesUnder((stage as unknown as { view: { drawMeshes(id: string): readonly Mesh[] } | null }).view?.drawMeshes(id).find((m) => m.parent?.visible)?.parent ?? undefined);

/** The stage's follower scale, as `states.ts` frames it. */
const Sa = (k: Kind): number => RENDER3D.ACTOR_SCALE * FOLLOWERS_VIEW_3D.update.sr * FOLLOWER_MOTION[k].scale;

/** The rabbit's steady fast bound's worst per-frame turn (°) at world speed `v` and wading depth `wade`, over many phases. */
function steadyBound(v: number, wade: number): number {
  const g = FOLLOWER_RIG.rabbit?.gait;
  if (!g) throw new Error('the rabbit has no gait');
  const inst = rigidInstance(rabbitRig(), new MeshBasicMaterial(), []);
  const joints = bindJoints(inst);
  const bind = bindGait(inst, joints);
  const s = Sa('rabbit');
  const m = { gaitFast: true, gaitMode: 1, gaitWade: wade };
  const p = restPose();
  p.speed = v / s;
  p.mode = stepGaitMode(m, g, v, STEP);
  p.top = gaitTop(g, v);
  p.wade = wade;
  p.stride = followerStride(v, 1, undefined, s);
  const dPhase = STEP * TAU * gaitHz(g, p.speed, wade);
  let worst = 0;
  for (let k = 0; k < 64; k++) {
    let prev: Bones | null = null;
    for (let f = 0; f < 120; f++) {
      p.phase = (k / 64) * dPhase + f * dPhase;
      poseQuadruped(p, FOLLOWER_MOTION.rabbit, joints, FOLLOWER_RIG.rabbit, bind);
      const now = bonesUnder(inst.root);
      if (prev) worst = Math.max(worst, maxTurn(prev, now));
      prev = now;
    }
  }
  return worst;
}

/** The per-frame limit for a state: 30°, or for the rabbit on its fast bound, that bound's own worst at the state's speed. */
function limitOf(k: Kind, st: StateId): number {
  if (k === 'deer') return LIMIT;
  switch (st) {
    case 'run':
    case 'jump':
      return Math.max(LIMIT, steadyBound(FOX.RUN_SPEED, 0));
    case 'wade':
      // The stream bed under the stage's follower sets its depth; the bound is the steady bound's worst at any depth.
      return Math.max(LIMIT, ...[0, 0.25, 0.5, 0.75, 1].map((d) => steadyBound(FOX.RUN_SPEED * FOX.WATER_SPEED_MULT, d)));
    case 'fear':
      return Math.max(LIMIT, steadyBound(Math.hypot(FOLLOWER_POSES_3D.scatter.x, FOLLOWER_POSES_3D.scatter.z), 0));
    case 'climbOut':
    case 'shakeDry':
    case 'walkOff':
      // M9.99: the climb out (which the shake and walk off start with) crosses the stream at up to the run's pace (leavers.test.ts), wading then on the bank.
      return Math.max(LIMIT, ...[0, 0.25, 0.5, 0.75, 1].map((d) => steadyBound(FOX.RUN_SPEED, d)));
    default:
      return LIMIT;
  }
}

/** The worst per-frame turn (°) from `from` to `to` s, and when it happens. */
function worstTurn(stage: Stage, k: Kind, from: number, to: number): { turn: number; at: number } {
  let prev: Bones | null = null;
  let turn = 0;
  let at = 0;
  for (let t = from; t <= to + 1e-9; t += STEP) {
    stage.setTime(t);
    stage.render();
    const now = bonesOf(stage, k);
    if (!now.size) {
      prev = null;
      continue;
    }
    if (prev) {
      const d = maxTurn(prev, now);
      if (d > turn) [turn, at] = [d, t];
    }
    prev = now;
  }
  return { turn, at };
}

/**
 * Every follower state change the sim makes (`sim/followers.ts`), as the studio states that play them: following
 * shelters, scatters, and changes speed (walk and run cross the gait switch) or wades; a shelter banks or scatters; a
 * bank escapes. The jump's take-off and landing are inside the Jump state.
 */
const CHANGES: readonly (readonly [StateId, StateId])[] = [
  ['run', 'huddle'],
  ['run', 'fear'],
  ['run', 'wade'],
  ['wade', 'run'],
  ['walk', 'run'],
  ['run', 'walk'],
  ['huddle', 'cheer'],
  ['huddle', 'fear'],
  ['cheer', 'climbOut'],
];

describe('follower pose limits per frame (M9.985 criteria 28, 29, decision 31)', () => {
  for (const k of ['rabbit', 'deer'] as const) {
    it(`keeps every ${k} state's per-frame turn within its limit, the jump's take-off and landing included`, async () => {
      swap.at = Number.POSITIVE_INFINITY;
      const stage = await createStage(document.createElement('canvas'), { animal: k });
      const over: string[] = [];
      for (const s of states(k).filter((x) => x.available)) {
        stage.setState(s.id);
        const { turn, at } = worstTurn(stage, k, STEP, s.duration);
        const limit = limitOf(k, s.id);
        if (turn > limit) over.push(`${s.id}: ${turn.toFixed(1)}° at ${at.toFixed(2)} s > ${limit.toFixed(1)}°`);
        // M9.99 criterion 31: the bank shake itself is held to 30° (the climb's and the walk's bound are either side).
        if (s.id === 'shakeDry') {
          const bank = worstTurn(stage, k, STEP + EXIT_3D.CLIMB_S, s.duration);
          if (bank.turn > LIMIT) over.push(`${s.id} on the bank: ${bank.turn.toFixed(1)}° at ${bank.at.toFixed(2)} s > ${LIMIT}°`);
        }
      }
      disposeStage(stage);
      expect(over.join('\n')).toBe('');
    }, 120_000);

    it(`keeps every ${k} state change the sim makes within the per-frame limit`, async () => {
      const stage = await createStage(document.createElement('canvas'), { animal: k });
      const over: string[] = [];
      for (const [a, b] of CHANGES) {
        swap.at = 1;
        swap.next = b;
        stage.setState(a);
        const { turn, at } = worstTurn(stage, k, STEP, 3);
        const limit = Math.max(limitOf(k, a), limitOf(k, b));
        if (turn > limit) over.push(`${a} → ${b}: ${turn.toFixed(1)}° at ${at.toFixed(2)} s > ${limit.toFixed(1)}°`);
      }
      swap.at = Number.POSITIVE_INFINITY;
      disposeStage(stage);
      expect(over.join('\n')).toBe('');
    }, 120_000);
  }
});

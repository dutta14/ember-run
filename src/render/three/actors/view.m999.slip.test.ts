import { SkinnedMesh, Vector3, type Bone } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { FOLLOWER } from '../../../config/rules/animals';
import { SIM } from '../../../config/rules/engine';
import { RENDER3D } from '../../../config/look/camera';
import type { Rabbit } from '../../../sim/followers';
import type { Species } from '../../../sim/model';
import { bindGait } from '../content/legSolver';
import { bindJoints } from '../content/poseQuadruped';
import { FOLLOWER_MOTION } from '../species/motion';
import { animal, disposeRigs, REFUGE, rig, step, type Rig } from './view.fixture';

/**
 * M9.99 criteria 11 and 12 on M9.985 criterion 18's measure: through the shake (or the reduced-motion pause), the group
 * hold and the walk-off, each leaver's planted sole travels ≤ 0.010 m × S horizontally within one stance.
 */

afterEach(disposeRigs);

const SHINS = ['fore_lower_r', 'fore_lower_l', 'hind_lower_r', 'hind_lower_l'] as const;
/** A sole this close to the ground (m × S) counts as planted. */
const PLANTED = 0.002;
const removeAt = Math.round(FOLLOWER.ESCAPE_S / SIM.DT);
const FRAMES = Math.ceil(12 / SIM.DT);

interface Foot {
  bone: Bone;
  sole: Vector3;
}

/** The sole of each lower leg in its own bone's frame, read off a fresh instance of `kind`. */
function soles(r: Rig, kind: Species): (Vector3 | null)[] {
  const h = r.loader.drawnHandles().get(kind);
  if (!h || !('instantiate' in h)) throw new Error(`no skinned ${kind}`);
  const inst = h.instantiate();
  const bind = bindGait(inst, bindJoints(inst));
  return bind.legs.map((L) => L?.soleLocal.clone() ?? null);
}

/** The drawn leaver copy of `kind` (the only one on stage) and its four feet. */
function feet(r: Rig, kind: Species, local: readonly (Vector3 | null)[]): Foot[] {
  const mesh = r.view.drawMeshes(kind).find((m) => m.parent?.visible && m instanceof SkinnedMesh);
  if (!(mesh instanceof SkinnedMesh)) return [];
  const out: Foot[] = [];
  SHINS.forEach((name, i) => {
    const bone = mesh.skeleton.bones.find((b) => b.name === name);
    const sole = local[i];
    if (bone && sole) out.push({ bone, sole });
  });
  return out;
}

/** Each foot's worst horizontal travel (m) within one planted run, over the leaver's whole exit. */
function slip(r: Rig, kind: Species): { drift: number; planted: number; phases: Set<string> } {
  const local = soles(r, kind);
  const a: Rabbit[] = [animal(1, kind, 'escaping', -1)];
  const runs = new Map<number, Vector3[]>();
  const phases = new Set<string>();
  let drift = 0;
  let planted = 0;
  const S = RENDER3D.ACTOR_SCALE * FOLLOWER_MOTION[kind].scale;
  const close = (i: number): void => {
    const xs = runs.get(i) ?? [];
    let d = 0;
    for (const p of xs) for (const q of xs) d = Math.max(d, Math.hypot(p.x - q.x, p.z - q.z));
    drift = Math.max(drift, d);
    runs.set(i, []);
  };
  for (let i = 0; i < FRAMES; i++) {
    if (i === removeAt) a.length = 0;
    step(r, i, a, 0);
    const l = r.view.leavers()[0];
    if (!l || l.phase === 'climbOut' || l.phase === 'fade') {
      for (let k = 0; k < 4; k++) close(k);
      continue;
    }
    phases.add(l.phase);
    feet(r, kind, local).forEach((ft, k) => {
      const w = ft.bone.localToWorld(ft.sole.clone());
      if (w.y - l.ground <= PLANTED * S) {
        planted++;
        runs.set(k, [...(runs.get(k) ?? []), w]);
      } else close(k);
    });
  }
  for (let k = 0; k < 4; k++) close(k);
  return { drift: drift / S, planted, phases };
}

describe('leavers keep their feet planted (M9.99 criteria 11, 12)', () => {
  for (const kind of ['rabbit', 'deer'] as const) {
    for (const reduced of [false, true]) {
      it(`a ${kind} leaver's planted soles slip ≤ 0.010 m × S through the ${reduced ? 'pause' : 'shake'} and walk-off`, async () => {
        const r = await rig('high', reduced);
        r.stream.on = true;
        r.view.refugeBanked(REFUGE);
        const out = slip(r, kind);
        expect(out.phases).toContain(reduced ? 'pause' : 'shake');
        expect(out.phases).toContain('walkOff');
        expect(out.planted, 'feet were planted').toBeGreaterThan(50);
        expect(out.drift, `${kind} worst stance slip (m × S)`).toBeLessThanOrEqual(0.01);
      });
    }
  }
});

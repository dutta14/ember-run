import { SkinnedMesh, Vector3, type Object3D } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { FOX } from '../../../config/rules/fox';
import { SIM } from '../../../config/rules/engine';
import { OWLET_RIDE_3D } from '../../../config/look/actors/owlet';
import { RENDER3D } from '../../../config/look/camera';
import type { Rabbit } from '../../../sim/followers';
import { RIDE_SEATS } from '../species/owlMotion';
import { animal, copies, disposeRigs, rig, type Rig } from './view.fixture';

/**
 * P21 (M9.99 WP-4, criteria 51, 57–60): the riders' seat spring through the real actor view. "Rigid" is the same view
 * stepped with the spring's travel at 0 (`MAX` = 0), so everything but the spring is identical.
 */

afterEach(disposeRigs);

const S0 = RENDER3D.ACTOR_SCALE;
const JUMP_VY = 9;
const G = 30;

interface Beat {
  vx: number;
  y?: number;
  vy?: number;
  grounded?: boolean;
  landImpact?: number;
  inWater?: boolean;
  soakT?: number;
}

/** One sim step at index `i` with the fox's pose set from `b` (grounded, on the flat, unless told). */
function drive(r: Rig, i: number, a: readonly Rabbit[], b: Beat, S: number = S0, rigid = false): void {
  const t = i * SIM.DT;
  r.world.time = t;
  r.world.followers.carried = a.map((x) => x.id);
  r.f.time = t;
  r.f.dt = SIM.DT;
  const p = r.pose;
  p.x += b.vx * SIM.DT;
  p.vx = b.vx;
  p.facing = b.vx < 0 ? -1 : 1;
  p.y = b.y ?? 0;
  p.vy = b.vy ?? 0;
  p.grounded = b.grounded ?? true;
  p.landImpact = b.landImpact ?? 0;
  p.inWater = b.inWater ?? false;
  p.soakT = b.soakT ?? 0;
  r.stream.on = p.inWater;
  const max = OWLET_RIDE_3D.spring.MAX;
  if (rigid) OWLET_RIDE_3D.spring.MAX = 0;
  try {
    r.view.update(r.f, { pose: p, foxVisible: true, carried: -1, scale: S, base: S }, a, r.refuges, []);
  } finally {
    OWLET_RIDE_3D.spring.MAX = max;
  }
  r.view.group.updateMatrixWorld(true);
}

/** Moving at `vx`, then a jump (take-off at `jumpAt`), landing and moving on. */
function jumpScript(jumpAt: number, vx: number = FOX.RUN_SPEED): (i: number) => Beat {
  const air = Math.round((2 * JUMP_VY) / G / SIM.DT);
  return (i) => {
    const k = i - jumpAt;
    if (k < 0 || k >= air) return { vx, landImpact: k === air ? JUMP_VY : 0 };
    const t = (k + 1) * SIM.DT;
    return { vx, y: JUMP_VY * t - (G / 2) * t * t, vy: JUMP_VY - G * t, grounded: false };
  };
}

const riders = (): Rabbit[] => RIDE_SEATS.map((_, i) => animal(1 + i, 'owlet', 'carried'));
const seatY = (r: Rig): number[] => copies(r, 'owlet').map((o) => new Vector3().setFromMatrixPosition(o.matrixWorld).y);

/** Each seat's sprung minus rigid height per step, from two rigs stepped in lockstep. */
async function offsets(n: number, script: (i: number) => Beat, reduced = false): Promise<{ off: number[][]; rigid: number[][] }> {
  const sprung = await rig('high', reduced);
  const stiff = await rig('high', reduced);
  const a = riders();
  const b = riders();
  const off: number[][] = [];
  const rigid: number[][] = [];
  for (let i = 0; i < n; i++) {
    drive(sprung, i, a, script(i));
    drive(stiff, i, b, script(i), S0, true);
    const ys = seatY(sprung);
    const yr = seatY(stiff);
    off.push(ys.map((y, k) => y - (yr[k] ?? Number.NaN)));
    rigid.push(yr);
  }
  return { off, rigid };
}

describe('P21: the riders sit on a sprung seat (M9.99 WP-4)', () => {
  it('sways a steady run: the seat moves off the rigid seat point (RMS ≥ 0.002 m × S) and lags the socket by 1–6 frames (criterion 57)', async () => {
    const { off, rigid } = await offsets(240, () => ({ vx: FOX.RUN_SPEED }));
    for (let seat = 0; seat < RIDE_SEATS.length; seat++) {
      const o = off.slice(60).map((x) => x[seat] ?? Number.NaN);
      const rms = Math.sqrt(o.reduce((s, x) => s + x * x, 0) / o.length);
      expect(rms / S0, `seat ${seat} RMS`).toBeGreaterThanOrEqual(0.002);
      // The sprung seat best matches the rigid seat some frames earlier: the lag.
      const sprung = off.map((x, i) => (x[seat] ?? 0) + (rigid[i]?.[seat] ?? 0));
      const stiff = rigid.map((x) => x[seat] ?? 0);
      let best = 0;
      let bestErr = Infinity;
      for (let lag = 0; lag <= 10; lag++) {
        let err = 0;
        for (let i = 60; i < sprung.length; i++) err += ((sprung[i] ?? 0) - (stiff[i - lag] ?? 0)) ** 2;
        if (err < bestErr) [best, bestErr] = [lag, err];
      }
      expect(best, `seat ${seat} lag`).toBeGreaterThanOrEqual(1);
      expect(best, `seat ${seat} lag`).toBeLessThanOrEqual(6);
    }
  });

  // From a stand: at a run the stride's own sway (criterion 57) never settles under 0.001 m × S.
  it('dips on landing a standing jump (≤ −0.004 m × S within 4 frames), settles within 0.5 s and overshoots at most once (criterion 58)', async () => {
    const jumpAt = 90;
    const air = Math.round((2 * JUMP_VY) / G / SIM.DT);
    const land = jumpAt + air;
    const { off } = await offsets(land + 60, jumpScript(jumpAt, 0));
    for (let seat = 0; seat < RIDE_SEATS.length; seat++) {
      const up = off.slice(jumpAt, jumpAt + 4).map((x) => x[seat] ?? Number.NaN);
      expect(Math.min(...up), `seat ${seat} take-off dip`).toBeLessThan(0);
      const after = off.slice(land).map((x) => (x[seat] ?? Number.NaN) / S0);
      expect(Math.min(...after.slice(0, 4)), `seat ${seat} dip`).toBeLessThanOrEqual(-0.004);
      const settled = after.slice(Math.round(0.5 / SIM.DT));
      for (const x of settled) expect(Math.abs(x), `seat ${seat} settled`).toBeLessThanOrEqual(0.001);
      const swings = after.filter((x) => Math.abs(x) > 0.001).map(Math.sign);
      let flips = 0;
      for (let i = 1; i < swings.length; i++) if (swings[i] !== swings[i - 1]) flips++;
      expect(flips, `seat ${seat} overshoots`).toBeLessThanOrEqual(1);
    }
  });

  it('is exactly the rigid seat on every frame under reduced motion, take-off and landing included (criterion 60)', async () => {
    const { off } = await offsets(160, jumpScript(60), true);
    for (const x of off) for (const o of x) expect(o).toBe(0);
  });

  it('replays the same seats after a reset: the spring starts at rest (criterion 60, P19)', async () => {
    const r = await rig();
    const script = jumpScript(40);
    const play = (): number[][] => {
      const a = riders();
      r.pose.x = 0;
      const out: number[][] = [];
      for (let i = 0; i < 120; i++) {
        drive(r, i, a, script(i));
        out.push(seatY(r));
      }
      return out;
    };
    const first = play();
    r.view.reset();
    expect(play()).toEqual(first);
  });
});

describe("P21: the riders' feet stay on the back in every fox pose (criteria 51, 59)", () => {
  /**
   * How far the copy's lowest point (a foot) sits below the fox's back, measured normal to the back: in socket_back's
   * frame, so a seat along a pitched back is measured against the back under it, not against the socket's height.
   */
  function feetBelow(r: Rig, root: Object3D): number {
    const fox = r.view.fox;
    fox.back.updateWorldMatrix(true, false);
    const toBack = fox.back.matrixWorld.clone().invert();
    const sy = new Vector3().setFromMatrixScale(fox.back.matrixWorld).y;
    let low = Infinity;
    const v = new Vector3();
    root.traverse((o) => {
      if (!(o instanceof SkinnedMesh)) return;
      const pos = o.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        o.getVertexPosition(i, v);
        low = Math.min(low, v.applyMatrix4(o.matrixWorld).applyMatrix4(toBack).y);
      }
    });
    return (fox.backAt.y - low) * sy;
  }

  /** Run, wade, run out wet (the shiver), jump and land, then stop on the bank wet (the standing shake). */
  function tour(i: number): Beat {
    if (i < 40) return { vx: FOX.RUN_SPEED };
    if (i < 80) return { vx: FOX.RUN_SPEED / 2, inWater: true, soakT: 3 };
    const soakT = Math.max(0, 3 - (i - 80) * SIM.DT);
    if (i < 120) return { vx: FOX.RUN_SPEED, soakT };
    if (i < 150) return { ...jumpScript(120)(i), soakT };
    return { vx: i < 160 ? FOX.RUN_SPEED : 0, soakT, landImpact: i === 150 ? JUMP_VY : 0 };
  }

  for (const S of [1, 1.9, 2.2]) {
    it(`keeps both seats' feet on the back (≤ 0.015 m × S below it, M9.985 criterion 38) at S = ${S} through run, wade, shiver, jump, landing and the standing shake`, async () => {
      const r = await rig();
      const a = riders();
      const played = new Set<string>();
      let below = 0;
      let above = 0;
      for (let i = 0; i < 260; i++) {
        drive(r, i, a, tour(i), S);
        const kind = r.view.fox.shake.playing?.kind;
        if (kind) played.add(kind);
        if (i < 10) continue;
        const roots = copies(r, 'owlet');
        expect(roots).toHaveLength(RIDE_SEATS.length);
        for (const root of roots) {
          const d = feetBelow(r, root) / S;
          below = Math.max(below, d);
          above = Math.max(above, -d);
        }
      }
      expect([...played].sort(), 'the fox shook both ways').toEqual(['run', 'stand']);
      expect(below, 'below the back').toBeLessThanOrEqual(0.015);
      expect(above, 'above the back (M9.985 criterion 38)').toBeLessThanOrEqual(0.05);
    });
  }
});

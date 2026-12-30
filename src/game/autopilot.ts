import { SIM } from '../config/rules/engine';
import { rulesOf } from '../sim/refugeKinds';
import { NO_INPUT, type Input } from '../sim/types';
import type { World } from '../sim/world';

/** Debug-only scripted player (`?debug=1` → `window.__ember.autopilot(...)`), used for visual checks. */
export type AutopilotMode = 'runOn' | 'stay';

export interface AutopilotPlan {
  /** Refuge index to shelter rabbits in; every other stream is leapt. */
  refuge: number;
  /** Drop a granted ember this many metres before the stream (null = no backburn). */
  backburnOffset: number | null;
  /** 'runOn' leaves once everyone is sheltered; 'stay' waits in the water until it resolves. */
  mode: AutopilotMode;
  /** Minimum seconds to stay in the water before running on. */
  holdS: number;
}

export type AutopilotPhase = 'approach' | 'sheltering' | 'leaving';

export class Autopilot {
  phase: AutopilotPhase = 'approach';
  private granted = false;
  private dropped = false;
  private enteredAt = -1;
  private airT = 0;
  private readonly out: Input = { ...NO_INPUT };

  constructor(readonly plan: AutopilotPlan) {}

  /** Input for the next sim step. May grant an ember (debug only). */
  next(w: World): Input {
    const o = this.out;
    Object.assign(o, NO_INPUT);
    o.right = true;
    const fox = w.fox;
    const target = w.refuges.get(this.plan.refuge);
    const def = target?.def;
    // Where the line shelters: a rock's crack mouth, any other refuge's span (M9.98 decision 12).
    const zone = def ? rulesOf(def).shelterZone(def) : { x0: 0, x1: 0 };

    if (def && this.phase === 'approach') {
      const off = this.plan.backburnOffset;
      if (off !== null && !this.dropped) {
        if (!this.granted && fox.x >= def.x0 - off - 10) {
          w.grantEmber();
          this.granted = true;
        }
        if (fox.x >= def.x0 - off) {
          o.emberPressed = true;
          this.dropped = true;
        }
      }
      if (fox.grounded && fox.x >= zone.x0 + 0.5 && fox.x < zone.x1) {
        this.phase = 'sheltering';
        this.enteredAt = w.time;
      }
    }
    if (def && target && this.phase === 'sheltering') {
      const mid = (zone.x0 + zone.x1) / 2;
      o.right = false;
      if (fox.vx > 0.2 || fox.x > mid) o.left = true;
      const waiting = w.followers.rabbits.some((r) => r.state === 'committed');
      const held = w.time - this.enteredAt >= this.plan.holdS;
      const resolved = target.state === 'banked' || target.state === 'failed';
      if (held && !waiting && (this.plan.mode === 'runOn' || resolved)) this.phase = 'leaving';
      return o;
    }

    // Leap every stream that isn't the shelter target (and the target once leaving).
    const inTarget = def !== undefined && this.phase === 'approach' && fox.x >= def.x0 - 1 && fox.x <= def.x1 + 1;
    for (const r of w.refuges) {
      if (r.def.id === this.plan.refuge && this.phase === 'approach') continue;
      if (fox.grounded && fox.x >= r.def.x0 - 2.4 && fox.x <= r.def.x0 - 0.6) {
        o.jumpPressed = true;
        if (fox.stamina > 0.35) o.dashPressed = true;
      }
    }
    // Climb out of the water / over bumps.
    if (fox.grounded && w.time > 0.5 && ((fox.inWater && !inTarget) || fox.vx < 1.5)) o.jumpPressed = true;
    if (!fox.grounded) this.airT += SIM.DT;
    else this.airT = 0;
    o.jumpHeld = o.jumpPressed || (!fox.grounded && fox.vy > 0 && this.airT < 0.3);
    return o;
  }
}

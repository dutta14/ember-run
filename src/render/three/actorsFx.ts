import type { Vector3, Vector4, Color } from 'three';
import type { Drift } from '../../sim/embers';
import { FIRE_ART } from '../../config/look/fire';
import { valueNoise1D } from '../../sim/noise';
import type { Batch } from './batch';
import type { Frame } from './frame';
import { PALETTE } from '../../config/look/palette';
import { ACTOR_FX_COLORS_3D } from '../../config/look/actors/stage';
import { EXIT_3D } from '../../config/look/actors/exit';
import { liveColor } from './liveColor';

const EC = FIRE_ART.EMBER_CARRY;
/** M96-4: carried-ember halo quad side at actor scale `S` (smaller and behind the head; the face is never hidden). */
export const emberHaloSide = (S: number, fading: boolean): number => (fading ? 0.2 : 0.35) * S * EC.haloK;

/** Pool size of one-shot effects (rings, splashes, droplets). */
export const MAX_FX = 48;

const emberCoreC = liveColor(() => PALETTE.FIXED.emberCore);
const emberGlowC = liveColor(() => PALETTE.FIXED.emberGlow);
const emberFadeC = liveColor(() => PALETTE.FIXED.emberFade);
const driftCoreC = liveColor(() => PALETTE.FIXED.driftCore);
const driftGlowC = liveColor(() => PALETTE.FIXED.driftGlow);
const splashC = liveColor(() => ACTOR_FX_COLORS_3D.splash);
const dropC = liveColor(() => ACTOR_FX_COLORS_3D.drop);
const ringC = liveColor(() => PALETTE.FIXED.rabbitTail);
const ashC = liveColor(() => PALETTE.FIXED.ashTop);
export const C = {
  get emberCore(): Color {
    return emberCoreC();
  },
  get emberGlow(): Color {
    return emberGlowC();
  },
  get emberFade(): Color {
    return emberFadeC();
  },
  get driftCore(): Color {
    return driftCoreC();
  },
  get driftGlow(): Color {
    return driftGlowC();
  },
  get splash(): Color {
    return splashC();
  },
  get drop(): Color {
    return dropC();
  },
  get ring(): Color {
    return ringC();
  },
};

/** `ash`: M9.99's puff at a leaver's footfall, drawn flat on the ground batch (no extra draw). */
export type FxKind = 'ring' | 'drop' | 'splash' | 'droplet' | 'ash';

interface Fx {
  active: boolean;
  kind: FxKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  t: number;
  life: number;
}

/**
 * The actors' glow-and-ring effects: one-shot fx (recruit/drop rings, splashes, droplets), the drifting and
 * landed embers, and the ember carried in the fox's mouth. Draws into the ActorsView's shared batches.
 */
export class ActorFx {
  private readonly pool: Fx[] = [];

  constructor(
    private readonly glows: Batch,
    private readonly rings: Batch,
    private readonly ground: Batch,
  ) {
    for (let i = 0; i < MAX_FX; i++) this.pool.push({ active: false, kind: 'ring', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1 });
  }

  /** Live effects of `kind` (tests and the studio read the pool). */
  live(kind: FxKind): number {
    let n = 0;
    for (const f of this.pool) if (f.active && f.kind === kind) n++;
    return n;
  }

  clear(): void {
    for (const f of this.pool) f.active = false;
  }

  /** Start a one-shot effect in the first free slot (dropped when the pool is full). False when dropped. */
  add(kind: FxKind, x: number, y: number, z: number, life: number, vx = 0, vy = 0, vz = 0): boolean {
    for (const f of this.pool) {
      if (f.active) continue;
      f.active = true;
      f.kind = kind;
      f.x = x;
      f.y = y;
      f.z = z;
      f.vx = vx;
      f.vy = vy;
      f.vz = vz;
      f.t = 0;
      f.life = life;
      return true;
    }
    return false;
  }

  /**
   * The carried ember at `at` (the snout tip) plus its warm glow; writes the face-light uniforms.
   * `left`: remaining ember life (s); the last 3 s pulse faster and dimmer.
   */
  carriedEmber(f: Frame, at: Vector3, left: number, S: number, time: number, ember: Vector4, emberCol: Color): void {
    const fading = left <= 3;
    let flick = 1;
    if (!f.flags.reducedFlash) flick = fading ? 1 + 0.35 * Math.sin(time * 12 * Math.PI) : 0.85 + 0.15 * valueNoise1D(time * 6, 5);
    const rf = f.flags.reducedFlash;
    // The face light keeps its pre-M96 strength (decoupled from the smaller halo).
    const glowA = Math.max(0, Math.min(1, (rf && fading ? 0.5 : 0.85) * flick));
    // M96-4: a small dim halo behind the head and a bright core at the mouth (fresh vs fading by size and α).
    const hs = emberHaloSide(S, fading);
    const haloA = Math.max(0, Math.min(1, (fading ? (rf ? EC.haloARfFade : EC.haloAFade) : EC.haloA) * flick));
    this.glows.pushC(at.x, at.y, at.z + EC.haloZ, hs, hs, fading ? C.emberFade : C.emberGlow, haloA, 0, 1.4, 0, 1);
    const cs = (fading ? EC.coreFade : EC.core) * S;
    this.glows.pushC(at.x, at.y, at.z + 0.06, cs, cs, C.emberCore, Math.min(1, flick), 0, 6, 0, 2);
    ember.set(at.x, at.y, at.z, glowA * (fading ? 0.5 : 1));
    emberCol.copy(fading ? C.emberFade : C.emberGlow);
  }

  drifts(f: Frame, drifts: readonly Drift[], S: number, time: number): void {
    for (const d of drifts) {
      if (d.x < f.c0 - 2 || d.x > f.c1 + 2) continue;
      let a = 1;
      let x = d.x;
      if (!d.landed && !f.flags.reducedMotion) x += 0.3 * Math.sin((f.world.time - d.bornT) * 1.5);
      if (d.landed) {
        const left = d.smolderT;
        if (left < 3) a = 0.3 + 0.7 * (left / 3);
        if (left < 0.2) a *= left / 0.2;
      }
      const pulse = d.landed && !f.flags.reducedMotion ? 1 + (f.flags.reducedFlash ? 0.05 : 0.1) * Math.sin(time * 1.2 * 2 * Math.PI) : 1;
      const y = d.y + 0.12 * S;
      // Small spark, not an orb: tight halo with gain under the bloom threshold, bright core only.
      this.glows.pushC(x, y, 0.4, 0.5 * pulse, 0.5 * pulse, C.driftGlow, 0.45 * a, 0, 0.8, 0, 3);
      this.glows.pushC(x, y, 0.42, 0.1 * S, 0.13 * S, C.driftCore, a, Math.PI / 4, 1.4, 0, 4);
    }
  }

  update(dt: number): void {
    for (const e of this.pool) {
      if (!e.active) continue;
      e.t += dt;
      if (e.t >= e.life) {
        e.active = false;
        continue;
      }
      const k = e.t / e.life;
      if (e.kind === 'ring') {
        const r = 0.2 + 0.4 * k;
        this.rings.pushC(e.x, e.y, e.z, r * 2, r * 2 * 0.55, C.ring, 0.6 * (1 - k), 0, 0.18, 1, 0);
      } else if (e.kind === 'drop') {
        const r = 0.3 + 0.9 * k;
        this.rings.pushC(e.x, e.y, e.z, r * 2, r * 2 * 0.55, C.emberGlow, 0.7 * (1 - k), 0, 0.15, 1, 0);
      } else if (e.kind === 'splash') {
        const ek = 1 - (1 - k) * (1 - k) * (1 - k);
        const r = 0.1 + 0.8 * ek;
        this.rings.pushC(e.x, e.y, e.z, r * 2, r * 2, C.splash, 0.8 * (1 - k), 0, 0.2, 1, 0);
      } else if (e.kind === 'ash') {
        // An ash puff carries its width in `vx` and its rise in `vy` (both already in world units).
        const w = e.vx * (0.5 + 0.5 * Math.sqrt(k));
        this.ground.pushC(e.x, e.y + e.vy * k, e.z, w, w, ashC(), EXIT_3D.puff.ALPHA * (1 - k), 0, 1, 0, 0);
      } else {
        e.vy -= 9.8 * dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.z += e.vz * dt;
        this.glows.pushC(e.x, e.y, e.z, 0.08, 0.08, C.drop, 0.9 * (1 - k), 0, 1.4, 0, 5);
      }
    }
  }
}

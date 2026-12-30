import { Color, Group } from 'three';
import { REFUGE } from '../../config/rules/animals';
import { refugeDanger, type Refuge } from '../../sim/refuges';
import { lerp3 } from '../shared/palette';
import { Batch } from './batch';
import type { HandleOf } from './content/kit';
import type { ContentLoader } from './content/loader';
import type { RockFact } from '../diagnostics';
import { h01, tierOfCaps, type Frame } from './frame';
import type { FogUniforms } from './materials';
import { RefugeGround } from './refugeGround';
import { viewOf, type RefugeFx } from './refugeKinds';
import { REFUGE_3D } from '../../config/look/three/refuges';
import { PALETTE } from '../../config/look/palette';
import { liveColor } from './liveColor';

const C_COOL = liveColor(() => PALETTE.FIXED.coolRing);
const C_FAILED = liveColor(() => PALETTE.FIXED.failedRing);
const C_SWEEP = liveColor(() => PALETTE.FIXED.sweep);
export const C_SPARK = liveColor(() => REFUGE_3D.C_SPARK);
const NEVER = -99;
export const C_GLINT = liveColor(() => REFUGE_3D.C_GLINT);

/**
 * Refuges in 3D: a danger ring that warms with exposure (plus the fail-sweep arc), the
 * banked payoff (rising motes, protected glints) and the failed grey-out. These are kind-agnostic; each
 * kind's own dressing (sparkles, heat shimmer, dashed outline) comes from `REFUGE_VIEWS` (`viewOf`).
 */
export class RefugeLayer {
  readonly group = new Group();
  readonly rings: Batch;
  readonly glows: Batch;
  private readonly ground: RefugeGround;
  private readonly bankedAt = new Map<number, number>();
  private readonly failedAt = new Map<number, number>();
  private readonly danger = new Map<number, number>();
  private readonly enteredAt = new Map<number, number>();
  private readonly seenAt = new Map<number, number>();
  private readonly c = new Color();
  private time = 0;

  /** `rock`: the `refuge-rock` content the rock refuges draw; `loader`: where their rock kits load from (M9.982). */
  constructor(fog: FogUniforms, time: { value: number }, rock: HandleOf<'model'>, loader?: ContentLoader) {
    this.rings = new Batch({ cap: 40, facing: 'flat', shape: 'ring', additive: true, fog, time, renderOrder: 26 });
    this.glows = new Batch({ cap: 120, facing: 'sph', shape: 'soft', additive: true, fog, time, renderOrder: 27 });
    this.ground = new RefugeGround(fog, rock, loader);
    this.group.add(this.rings.mesh, this.glows.mesh, this.ground.group);
  }

  reset(): void {
    this.bankedAt.clear();
    this.failedAt.clear();
    this.danger.clear();
    this.enteredAt.clear();
    this.seenAt.clear();
    this.ground.reset();
  }

  banked(id: number): void {
    this.bankedAt.set(id, this.time);
  }

  failed(id: number): void {
    this.failedAt.set(id, this.time);
  }

  /** The fox landed on refuge `id` (`refugeEntered`): rock dust and the like. */
  entered(id: number): void {
    this.enteredAt.set(id, this.time);
  }

  /** Seconds since refuge `id` banked / failed (large when it hasn't). */
  bankAge(id: number): number {
    return this.time - (this.bankedAt.get(id) ?? NEVER);
  }

  failAge(id: number): number {
    return this.time - (this.failedAt.get(id) ?? NEVER);
  }

  /** Eased refuge danger (τ 0.3 s) shared with the markers and the inset frame. */
  dangerOf(id: number): number {
    return this.danger.get(id) ?? 0;
  }

  /** `actorBase`: the actors' base scale (the procedural rocks' height follows it, M9.98 decision 66). */
  update(f: Frame, refuges: readonly Refuge[], left: number, right: number, actorBase?: number): void {
    this.time = f.time;
    const fl = f.flags;
    const fx: RefugeFx = { glows: this.glows, rings: this.rings, time: f.time, simTime: f.world.time, flags: fl, tier: tierOfCaps(f.caps) };
    this.rings.begin();
    this.glows.begin();
    const kd = 1 - Math.exp(-f.dt / 0.3);
    this.ground.update(
      f,
      refuges.map((r) => r.def),
      left,
      right,
      actorBase,
    );
    for (const r of refuges) {
      const d = r.def;
      const id = d.id;
      const raw = r.state === 'sheltering' ? refugeDanger(r) : 0;
      const dz = (this.danger.get(id) ?? 0) + (raw - (this.danger.get(id) ?? 0)) * kd;
      this.danger.set(id, dz);
      if (d.x1 < left - REFUGE_3D.BEHIND || d.x0 > right + REFUGE_3D.AHEAD) continue;
      const midX = (d.x0 + d.x1) / 2;
      const half = (d.x1 - d.x0) / 2;
      const wy = d.waterY;
      const bankAge = this.time - (this.bankedAt.get(id) ?? NEVER);
      const failAge = this.time - (this.failedAt.get(id) ?? NEVER);
      let seen = this.seenAt.get(id);
      if (seen === undefined) {
        seen = this.time;
        this.seenAt.set(id, seen);
      }

      const view = viewOf(d);
      view.draw(fx, r, d, {
        danger: dz,
        bankAge,
        failAge,
        enterAge: this.time - (this.enteredAt.get(id) ?? NEVER),
        seenAge: this.time - seen,
      });

      // Danger ring + fail sweep; a kind with an anchor (the rock's mouth) plays its bank and fail rings there.
      const an = view.anchor?.(d);
      const ax = an ? an.x : midX;
      const az = an ? an.z : 0;
      const rx = an ? an.half + 1 : half + 0.4;
      if (!view.ring && !an) {
        // The kind shows its own state (audit W2/W12).
      } else if (r.state === 'sheltering') {
        if (view.ring) {
          const pulse = dz >= 0.7 && !fl.reducedFlash ? 0.03 * Math.sin(this.time * 1.5 * 2 * Math.PI) : 0;
          const w = 0.12 + 0.1 * dz + pulse;
          this.c.setHex(lerp3(PALETTE.FIXED.coolRing, PALETTE.FIXED.hotRing, PALETTE.FIXED.dangerRing, dz));
          const gain = 0.6 + 0.8 * dz;
          this.rings.push(midX, wy + 0.03, 0, rx * 2, rx * 2 * 0.55, this.c.r * gain, this.c.g * gain, this.c.b * gain, 0.95, 0, w / rx, 1, 0);
          const sweep = Math.min(1, r.failAccum / REFUGE.FAIL_TIME);
          if (sweep > 0.01) {
            const r2 = rx + 0.12;
            this.rings.pushC(midX, wy + 0.035, 0, r2 * 2, r2 * 2 * 0.55, C_SWEEP(), 1, 0, 0.06 / r2, sweep, 0);
          }
        }
      } else if (r.state === 'banked' && bankAge < 3) {
        const k = Math.min(1, bankAge / 0.3);
        this.rings.pushC(ax, wy + 0.03, az, rx * 2, rx * 2 * 0.55, C_COOL(), 1 - bankAge / 3, 0, (0.12 + 0.06 * k) / rx, 1, 0);
      } else if (r.state === 'failed' && failAge < 3) {
        this.rings.pushC(ax, wy + 0.03, az, rx * 2, rx * 2 * 0.55, C_FAILED(), 0.8 * (1 - failAge / 3), 12, 0.12 / rx, 1, 0);
      }

      // Banked payoff: rising motes, protected glints (at an anchor: over the mouth, glints rising up the face).
      if (r.state === 'banked') {
        if (bankAge > 0.1 && bankAge < 1.5 && !fl.reducedMotion) {
          for (let k = 0; k < 24; k++) {
            const tt = (bankAge - 0.1 - h01(k, id) * 0.4) / 1.0;
            if (tt <= 0 || tt >= 1) continue;
            const hx = h01(k, id + 3);
            const hz = h01(k, id + 5) - 0.5;
            const mx = an ? ax - an.half + hx * 2 * an.half : d.x0 + hx * (d.x1 - d.x0 + 0.5);
            const mz = an ? az + hz : hz * 2;
            this.glows.pushC(mx, wy + 0.5 + 3.5 * tt, mz, 0.12, 0.12, C_SPARK(), Math.sin(tt * Math.PI), 0, 3, 0, k);
          }
        }
        if (r.protected && bankAge < 1.2) {
          const gr = an ? an.half : Math.min(1.6, half + 0.2) + 0.4;
          for (let k = 0; k < 8; k++) {
            const ang = (k / 8) * Math.PI * 2 + bankAge;
            // At an anchor the glints climb the face, staggered by their place round the ring.
            const gy = an ? wy + (an.rise + 1) * Math.min(1, bankAge + (ang - bankAge) / (2 * Math.PI)) : wy + 2;
            const gz = an ? az + Math.sin(ang) * 0.5 : Math.sin(ang) * gr;
            this.glows.pushC(ax + Math.cos(ang) * gr, gy, gz, 0.22, 0.22, C_GLINT(), 1 - bankAge / 1.2, 0, 3, 0, k);
          }
        }
      }
    }
    this.rings.end();
    this.glows.end();
  }

  /** Rock refuges placed now: the copies the layer means to draw (debug `content.drawn`). */
  get rocks(): number {
    return this.ground.count;
  }

  /** Placed rocks the renderer drew this frame (debug `content.drawn`). */
  get rocksShown(): number {
    return this.ground.shown;
  }

  /** Every placed rock: formation, look and mouth sockets (debug `content.rocks`). */
  rockFacts(): RockFact[] {
    return this.ground.facts();
  }

  /** An authored rock's tier swap (`RefugeGround.redraw`). */
  redraw(rock: HandleOf<'model'>): void {
    this.ground.redraw(rock);
  }

  dispose(): void {
    this.ground.dispose();
    this.rings.dispose();
    this.glows.dispose();
  }
}

import { Graphics } from 'pixi.js';
import { FOLLOWER, OWLET } from '../../../config/rules/animals';
import { RENDER } from '../../../config/look/camera';
import { hash01 } from '../../../kernel/rng';
import type { Rabbit } from '../../../sim/followers';
import { REFUGE_RULES } from '../../../sim/refugeKinds';
import type { RefugeLookup } from '../../../sim/refugeRegistry';
import { refugeDanger, type Refuge } from '../../../sim/refuges';
import { SPECIES } from '../../../sim/species';
import type { Terrain } from '../../../sim/terrain';
import { smoothstep } from '../../shared/palette';
import type { Camera } from '../camera';
import { drawOf } from '../refugeKinds';
import { SPECIES_PAINTERS } from '../speciesDraw';
import type { ViewFlags } from '../terrainView';
import type { ActorFx } from './fx';
import { callArcs, createDrawPose, drawCarried, drawFetched, setPose } from './riders';
import { PALETTE } from '../../../config/look/palette';

/** Seconds for a rabbit's hop from the bank into its huddle slot. */
export const HOP_IN_S = 0.6;
/** Banked rabbits cheer for this long. */
export const CHEER_S = 2.4;
/** Scattering rabbits run off for this long, fading at the end. */
export const SCATTER_S = 2.4;
/** Huddle spacing in rabbit-scale units (≈ 0.6 m at the main view's scale). */
export const SLOT_DX = 0.3;

/** World position of huddle slot `k` of `total` in a refuge (two staggered rows). */
function slot(d: Refuge['def'], k: number, total: number, S: number, out: { x: number; y: number; row: number }): void {
  const cols = Math.ceil(total / 2);
  const row = k % 2;
  const i = k >> 1;
  const cx = (d.x0 + d.x1 + 1) / 2 - 0.4;
  const dx = SLOT_DX * S;
  out.x = cx + (i - (cols - 1) / 2) * dx + (row === 1 ? dx / 2 : 0);
  out.y = d.waterY - 0.2 + row * 0.1;
  out.row = row;
}

/** The animals: where each stands and how it moves in every state, drawn by its species' painter. */
export class Followers {
  readonly g = new Graphics();
  /** Water drawn over the lower half of huddled rabbits so they read as "in" the stream. */
  readonly waterOver = new Graphics();
  private readonly hop = new Map<number, number>();
  /** Last drawn position per rabbit, so hop-ins and scatters start where the rabbit was. */
  private readonly lastX = new Map<number, number>();
  private readonly lastY = new Map<number, number>();
  private readonly hopFromX = new Map<number, number>();
  private readonly hopFromY = new Map<number, number>();
  private readonly splashed = new Set<number>();
  private readonly slotCount = new Map<number, number>();
  private readonly slotTotal = new Map<number, number>();
  private readonly slotPos = { x: 0, y: 0, row: 0 };
  private readonly pose = createDrawPose();

  constructor(
    private readonly fx: ActorFx,
    /** View time each refuge banked, for the cheer. */
    private readonly bankedAt: ReadonlyMap<number, number>,
  ) {}

  reset(): void {
    this.hop.clear();
    this.lastX.clear();
    this.lastY.clear();
    this.hopFromX.clear();
    this.hopFromY.clear();
    this.splashed.clear();
  }

  draw(cam: Camera, list: readonly Rabbit[], refuges: RefugeLookup, terrain: Terrain, simTime: number, alpha: number, n: number, time: number, dt: number, flags: ViewFlags, water: number, foxX: number | null): void {
    const g = this.g;
    g.clear();
    const wo = this.waterOver;
    wo.clear();
    const S = cam.actorScale * RENDER.RABBIT_SCALE;
    const outlineA = 0.45 + smoothstep(0.3, 0.7, n) * 0.35;
    const left = cam.left - 3;
    const right = cam.right + 3;
    const calm = flags.reducedMotion ? 0.4 : 1;
    // Huddle slots: count sheltered/banked rabbits per refuge first.
    this.slotTotal.clear();
    this.slotCount.clear();
    for (const r of list) {
      if (r.state === 'sheltered' || r.state === 'banked' || r.state === 'escaping') this.slotTotal.set(r.refugeId, (this.slotTotal.get(r.refugeId) ?? 0) + 1);
    }
    let carriedIdx = -1;
    for (const r of list) {
      let x = r.prevX + (r.x - r.prevX) * alpha;
      let y = r.prevY + (r.y - r.prevY) * alpha;
      let a = 1;
      let facing = 1;
      let hopY = 0;
      let earTilt = 0;
      let sq = 1;
      let inWater = false;
      let settled = false;
      let fold: number;
      let beak = 0;
      const st = r.state;
      if (st === 'carried') {
        // A3: riding in the fox's saddle (the sim keeps a carried owlet at the fox's position).
        carriedIdx++;
        if (x < left || x > right) continue;
        drawCarried(g, cam, this.pose, r, x, y, S, carriedIdx, outlineA);
        this.lastX.set(r.id, x);
        this.lastY.set(r.id, y);
        continue;
      }
      if (st === 'fetched') {
        const t = simTime - r.stateT;
        if (t > OWLET.SWOOP_S) continue;
        const ox = this.lastX.get(r.id) ?? x;
        const oy = this.lastY.get(r.id) ?? y;
        drawFetched(g, cam, this.pose, r, ox, oy, t, S, outlineA, flags);
        continue;
      }
      if (st === 'scattered' || st === 'fled') {
        // Run off downstream (away from the fire), hopping hard, then fade.
        const t = simTime - r.stateT;
        if (t > SCATTER_S) continue;
        const x0 = this.lastX.get(r.id) ?? x;
        const y0 = this.lastY.get(r.id) ?? y;
        x = x0 + 6.5 * t;
        const ground = terrain.heightAt(x);
        const lift = t < 0.35 ? (1 - t / 0.35) * (y0 - ground) : 0;
        const ph = t * 16 + r.id;
        hopY = 0.35 * Math.abs(Math.sin(ph)) * calm;
        y = ground + lift;
        sq = 1 + 0.25 * Math.sin(ph * 2) * calm;
        earTilt = 0.6;
        a = t > SCATTER_S - 0.5 ? (SCATTER_S - t) / 0.5 : 1;
      } else if (st === 'sheltered' || st === 'banked' || st === 'escaping') {
        const ref = refuges.get(r.refugeId);
        if (!ref) continue;
        const soaks = REFUGE_RULES[ref.def.kind].soaks;
        const k = this.slotCount.get(r.refugeId) ?? 0;
        this.slotCount.set(r.refugeId, k + 1);
        const total = this.slotTotal.get(r.refugeId) ?? 1;
        // M4: rock and meadow spread animals over their surface, clear of the fox; the stream huddles in the water.
        const perch = drawOf(ref.def).perch?.(ref.def, k, total, terrain, foxX);
        if (perch) {
          this.slotPos.x = perch.x;
          this.slotPos.y = perch.y;
        } else slot(ref.def, k, total, S, this.slotPos);
        const sx = this.slotPos.x;
        const sy = this.slotPos.y;
        if (!this.hopFromX.has(r.id)) {
          this.hopFromX.set(r.id, this.lastX.get(r.id) ?? ref.def.x0 - 0.4);
          this.hopFromY.set(r.id, this.lastY.get(r.id) ?? terrain.heightAt(ref.def.x0 - 1));
        }
        const ht = (simTime - r.stateT) / HOP_IN_S;
        if (st === 'sheltered' && ht < 1) {
          // Hop down the bank into the water.
          const fx = this.hopFromX.get(r.id) ?? sx;
          const fy = this.hopFromY.get(r.id) ?? sy;
          const e = ht < 0 ? 0 : ht;
          x = fx + (sx - fx) * e;
          y = fy + (sy - fy) * e + 4 * 0.8 * e * (1 - e);
          sq = e < 0.15 ? 0.8 : e > 0.85 ? 0.85 : 1.15;
          earTilt = 0.4;
          inWater = soaks && e > 0.75;
          settled = e > 0.75;
        } else {
          if (!this.splashed.has(r.id)) {
            this.splashed.add(r.id);
            if (soaks) this.fx.add('splash', sx, ref.def.waterY, 0.5);
          }
          x = sx;
          y = sy;
          inWater = soaks;
          settled = true;
          facing = (r.id & 1) === 0 ? 1 : -1;
          const ph = time * 2.2 + r.id * 1.7;
          hopY = 0.035 * Math.sin(ph) * calm;
          const period = 1.6 + 1.4 * hash01(r.id, 17);
          earTilt = (time + hash01(r.id, 19) * period) % period < 0.18 ? 0.3 : 0;
          if (st === 'sheltered') {
            const danger = refugeDanger(ref);
            if (!flags.reducedMotion) x += danger * 0.035 * Math.sin(time * 47 + r.id * 3);
            earTilt += danger * 0.5;
            facing = 1;
          } else {
            const age = time - (this.bankedAt.get(r.refugeId) ?? -99);
            if (age < CHEER_S) {
              const c = Math.abs(Math.sin(age * 7 + r.id * 0.9)) * (1 - age / CHEER_S);
              hopY = 0.55 * c * calm;
              sq = 1 + 0.2 * c;
              earTilt = -0.15;
              inWater = soaks && hopY < 0.15;
            }
          }
          if (st === 'escaping') {
            // D6 (2D): slide down the stream (down-screen, toward the viewer) and fade off.
            const tt = Math.max(0, simTime - r.stateT - (k % 4) * 0.12);
            y = sy - 1.4 * tt * Math.min(1, 0.35 + tt);
            hopY = 0.04 * Math.sin(tt * 7 + r.id) * calm;
            facing = 1;
            const left = FOLLOWER.ESCAPE_S - (simTime - r.stateT);
            a = Math.max(0, Math.min(1, left / 1.1, 1 - tt / FOLLOWER.ESCAPE_S));
            if (a <= 0.01) continue;
          }
        }
      } else if (st === 'following' || st === 'committed') {
        let ph = this.hop.get(r.id) ?? hash01(r.id, 3) * 6;
        const moving = Math.abs(r.vx) > 0.2;
        if (moving || Math.abs(Math.sin(ph)) > 0.08) ph += dt * 2 * Math.PI * (2 + Math.abs(r.vx) / 3) * 0.5;
        this.hop.set(r.id, ph);
        const s = Math.abs(Math.sin(ph));
        hopY = (flags.reducedMotion ? 0.08 : 0.22) * s;
        // Squash on landing, stretch in the air.
        sq = flags.reducedMotion ? 1 : s < 0.2 ? 0.82 + 0.9 * s : 1 + 0.18 * s;
        earTilt = 0.15 + 0.25 * s;
        if (r.vx < -0.3) facing = -1;
      } else {
        // idle: occasional ear twitch
        const period = 2 + 2 * hash01(r.id, 17);
        const ph = (time + hash01(r.id, 19) * period) % period;
        earTilt = ph < 0.15 ? 0.14 : 0;
        if (SPECIES[r.kind].calls && x >= left && x <= right) beak = callArcs(g, cam, x, y + 0.3 * S, simTime, flags);
      }
      if (st !== 'scattered' && st !== 'fled') {
        this.lastX.set(r.id, x);
        this.lastY.set(r.id, y);
      }
      if (x < left || x > right || a <= 0) continue;
      // Heavy animals lie down once settled in the refuge (design spec §1).
      fold = st === 'sheltered' && settled ? 1 : 0;
      setPose(this.pose, x, y + hopY, S, facing, earTilt, a, outlineA, sq * (1 + 0.06 * beak), this.hop.get(r.id) ?? 0, fold);
      this.pose.call = beak;
      SPECIES_PAINTERS[r.kind](g, cam, this.pose);
      if (inWater) {
        // Lap water over the lower body.
        const top = cam.sy(y + 0.03 * S + 0.05 * Math.sin(time * 2 + r.id));
        const half = 0.26 * S * cam.ppm;
        const bx = cam.sx(x);
        wo.rect(bx - half, top, half * 2, cam.sy(y - 0.2) - top).fill({ color: water, alpha: 0.82 });
        wo.rect(bx - half, top - 1, half * 2, 2).fill({ color: PALETTE.FIXED.waterSparkle, alpha: 0.55 });
      }
    }
  }
}

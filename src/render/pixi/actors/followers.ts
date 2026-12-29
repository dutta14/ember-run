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
import { FOLLOWERS_2D, FOLLOWER_POSES_2D } from '../../../config/look/pixi/actors';

/** World position of huddle slot `k` of `total` in a refuge (two staggered rows). */
function slot(d: Refuge['def'], k: number, total: number, S: number, out: { x: number; y: number; row: number }): void {
  const cols = Math.ceil(total / 2);
  const row = k % 2;
  const i = k >> 1;
  const cx = (d.x0 + d.x1 + 1) / 2 - FOLLOWER_POSES_2D.slot.cx;
  const dx = FOLLOWERS_2D.SLOT_DX * S;
  out.x = cx + (i - (cols - 1) / 2) * dx + (row === 1 ? dx / 2 : 0);
  out.y = d.waterY - FOLLOWER_POSES_2D.slot.y + row * FOLLOWER_POSES_2D.slot.y2;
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
    const outlineA = FOLLOWER_POSES_2D.draw.outlineA + smoothstep(FOLLOWER_POSES_2D.draw.outlineASmoothstepE0, FOLLOWER_POSES_2D.draw.outlineASmoothstepE1, n) * FOLLOWER_POSES_2D.draw.outlineA2;
    const left = cam.left - FOLLOWER_POSES_2D.draw.left;
    const right = cam.right + FOLLOWER_POSES_2D.draw.right;
    const calm = flags.reducedMotion ? FOLLOWER_POSES_2D.draw.calm : 1;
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
        if (t > FOLLOWERS_2D.SCATTER_S) continue;
        const x0 = this.lastX.get(r.id) ?? x;
        const y0 = this.lastY.get(r.id) ?? y;
        x = x0 + FOLLOWER_POSES_2D.draw.x * t;
        const ground = terrain.heightAt(x);
        const lift = t < FOLLOWER_POSES_2D.draw.lift ? (1 - t / FOLLOWER_POSES_2D.draw.lift2) * (y0 - ground) : 0;
        const ph = t * FOLLOWER_POSES_2D.draw.ph + r.id;
        hopY = FOLLOWER_POSES_2D.draw.hopY * Math.abs(Math.sin(ph)) * calm;
        y = ground + lift;
        sq = 1 + FOLLOWER_POSES_2D.draw.sq * Math.sin(ph * 2) * calm;
        earTilt = FOLLOWER_POSES_2D.draw.earTilt;
        a = t > FOLLOWERS_2D.SCATTER_S - 0.5 ? (FOLLOWERS_2D.SCATTER_S - t) / 0.5 : 1;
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
          this.hopFromX.set(r.id, this.lastX.get(r.id) ?? ref.def.x0 - FOLLOWER_POSES_2D.draw.setValue);
          this.hopFromY.set(r.id, this.lastY.get(r.id) ?? terrain.heightAt(ref.def.x0 - 1));
        }
        const ht = (simTime - r.stateT) / FOLLOWERS_2D.HOP_IN_S;
        if (st === 'sheltered' && ht < 1) {
          // Hop down the bank into the water.
          const fx = this.hopFromX.get(r.id) ?? sx;
          const fy = this.hopFromY.get(r.id) ?? sy;
          const e = ht < 0 ? 0 : ht;
          x = fx + (sx - fx) * e;
          y = fy + (sy - fy) * e + FOLLOWER_POSES_2D.draw.y * FOLLOWER_POSES_2D.draw.y2 * e * (1 - e);
          sq = e < FOLLOWER_POSES_2D.draw.sq2 ? FOLLOWER_POSES_2D.draw.sq3 : e > FOLLOWER_POSES_2D.draw.sq4 ? FOLLOWER_POSES_2D.draw.sq5 : FOLLOWER_POSES_2D.draw.sq6;
          earTilt = FOLLOWER_POSES_2D.draw.earTilt2;
          inWater = soaks && e > FOLLOWER_POSES_2D.draw.inWater;
          settled = e > FOLLOWER_POSES_2D.draw.settled;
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
          const ph = time * FOLLOWER_POSES_2D.draw.ph2 + r.id * FOLLOWER_POSES_2D.draw.ph3;
          hopY = FOLLOWER_POSES_2D.draw.hopY2 * Math.sin(ph) * calm;
          const period = FOLLOWER_POSES_2D.draw.period + FOLLOWER_POSES_2D.draw.period2 * hash01(r.id, 17);
          earTilt = (time + hash01(r.id, 19) * period) % period < FOLLOWER_POSES_2D.draw.earTilt3 ? FOLLOWER_POSES_2D.draw.earTilt4 : 0;
          if (st === 'sheltered') {
            const danger = refugeDanger(ref);
            if (!flags.reducedMotion) x += danger * FOLLOWER_POSES_2D.draw.x2 * Math.sin(time * FOLLOWER_POSES_2D.draw.xSinX + r.id * FOLLOWER_POSES_2D.draw.xSinX2);
            earTilt += danger * 0.5;
            facing = 1;
          } else {
            const age = time - (this.bankedAt.get(r.refugeId) ?? -99);
            if (age < FOLLOWERS_2D.CHEER_S) {
              const c = Math.abs(Math.sin(age * FOLLOWER_POSES_2D.draw.cSinX + r.id * FOLLOWER_POSES_2D.draw.cSinX2)) * (1 - age / FOLLOWERS_2D.CHEER_S);
              hopY = FOLLOWER_POSES_2D.draw.hopY3 * c * calm;
              sq = 1 + FOLLOWER_POSES_2D.draw.sq7 * c;
              earTilt = FOLLOWER_POSES_2D.draw.earTilt5;
              inWater = soaks && hopY < FOLLOWER_POSES_2D.draw.inWater2;
            }
          }
          if (st === 'escaping') {
            // D6 (2D): slide down the stream (down-screen, toward the viewer) and fade off.
            const tt = Math.max(0, simTime - r.stateT - (k % 4) * FOLLOWER_POSES_2D.draw.ttMaxValues);
            y = sy - FOLLOWER_POSES_2D.draw.y3 * tt * Math.min(1, FOLLOWER_POSES_2D.draw.yMinValues + tt);
            hopY = FOLLOWER_POSES_2D.draw.hopY4 * Math.sin(tt * FOLLOWER_POSES_2D.draw.hopYSinX + r.id) * calm;
            facing = 1;
            const left = FOLLOWER.ESCAPE_S - (simTime - r.stateT);
            a = Math.max(0, Math.min(1, left / FOLLOWER_POSES_2D.draw.aMinValues, 1 - tt / FOLLOWER.ESCAPE_S));
            if (a <= FOLLOWER_POSES_2D.draw.n) continue;
          }
        }
      } else if (st === 'following' || st === 'committed') {
        let ph = this.hop.get(r.id) ?? hash01(r.id, 3) * FOLLOWER_POSES_2D.draw.ph4;
        const moving = Math.abs(r.vx) > FOLLOWER_POSES_2D.draw.moving;
        if (moving || Math.abs(Math.sin(ph)) > FOLLOWER_POSES_2D.draw.n2) ph += dt * 2 * Math.PI * (2 + Math.abs(r.vx) / FOLLOWER_POSES_2D.draw.ph5) * 0.5;
        this.hop.set(r.id, ph);
        const s = Math.abs(Math.sin(ph));
        hopY = (flags.reducedMotion ? FOLLOWER_POSES_2D.draw.hopY5 : FOLLOWER_POSES_2D.draw.hopY6) * s;
        // Squash on landing, stretch in the air.
        sq = flags.reducedMotion ? 1 : s < FOLLOWER_POSES_2D.draw.sq8 ? FOLLOWER_POSES_2D.draw.sq9 + FOLLOWER_POSES_2D.draw.sq10 * s : 1 + FOLLOWER_POSES_2D.draw.sq11 * s;
        earTilt = FOLLOWER_POSES_2D.draw.earTilt6 + FOLLOWER_POSES_2D.draw.earTilt7 * s;
        if (r.vx < FOLLOWER_POSES_2D.draw.n3) facing = -1;
      } else {
        // idle: occasional ear twitch
        const period = 2 + 2 * hash01(r.id, 17);
        const ph = (time + hash01(r.id, 19) * period) % period;
        earTilt = ph < FOLLOWER_POSES_2D.draw.earTilt8 ? FOLLOWER_POSES_2D.draw.earTilt9 : 0;
        if (SPECIES[r.kind].calls && x >= left && x <= right) beak = callArcs(g, cam, x, y + FOLLOWER_POSES_2D.draw.beakCallArcsY * S, simTime, flags);
      }
      if (st !== 'scattered' && st !== 'fled') {
        this.lastX.set(r.id, x);
        this.lastY.set(r.id, y);
      }
      if (x < left || x > right || a <= 0) continue;
      // Heavy animals lie down once settled in the refuge (design spec §1).
      fold = st === 'sheltered' && settled ? 1 : 0;
      setPose(this.pose, x, y + hopY, S, facing, earTilt, a, outlineA, sq * (1 + FOLLOWER_POSES_2D.draw.setPoseSq * beak), this.hop.get(r.id) ?? 0, fold);
      this.pose.call = beak;
      SPECIES_PAINTERS[r.kind](g, cam, this.pose);
      if (inWater) {
        // Lap water over the lower body.
        const top = cam.sy(y + FOLLOWER_POSES_2D.draw.topSyYm * S + FOLLOWER_POSES_2D.draw.topSyYm2 * Math.sin(time * 2 + r.id));
        const half = FOLLOWER_POSES_2D.draw.half * S * cam.ppm;
        const bx = cam.sx(x);
        wo.rect(bx - half, top, half * 2, cam.sy(y - FOLLOWER_POSES_2D.draw.syYm) - top).fill({ color: water, alpha: FOLLOWER_POSES_2D.draw.alpha });
        wo.rect(bx - half, top - 1, half * 2, 2).fill({ color: PALETTE.FIXED.waterSparkle, alpha: FOLLOWER_POSES_2D.draw.alpha2 });
      }
    }
  }
}

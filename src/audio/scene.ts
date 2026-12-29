import { PINE_PRESENTATION } from '../biomes/pine/presentation';
import { OWLET } from '../config/rules/animals';
import { AUDIO } from '../config/sound/mix';
import { FOLLOWER_FOLEY, FOLLOWER_STEP, SOUND_SCENE, SOUND_SCENE_CURVES } from '../config/sound/scene';
import { DIRECTOR, WEATHER } from '../config/rules/fire';
import { EMBER } from '../config/rules/fox';
import type { FeelCue, Surface } from '../game/feel';
import type { WindShiftKind, WindTrend } from '../sim/weather';
import type { SoundId, SoundParams } from './soundBank';
import type { Species } from '../sim/species';
import type { RefugeKind } from '../sim/types';
import { clamp01, dbToGain, smoothstep } from './synth';

/**
 * PURE audio scene mapping (design spec D.3/D.4, PM §3.7): world facts → bed levels,
 * pans, footstep triggers and which stinger a feel cue plays. Fully unit-tested.
 */

export interface SceneInput {
  foxX: number;
  foxVx: number;
  grounded: boolean;
  inWater: boolean;
  surface: Surface;
  /** Metres between the fox and the fire front (positive = fire behind). */
  fireGap: number;
  /** Fox heat exposure 0..1 (fire right next to the fox). */
  exposure: number;
  wind: number;
  /** M4 A10: −1 (lull calm) … 0 (base) … +1 (gust swell); from `windSwell`. */
  windSwell: number;
  /** Nearest refuge stream centre (m), or null. */
  waterX: number | null;
  carrying: boolean;
  emberLife: number;
  heatHigh: boolean;
  heat: number;
  /** 0..1 speed level (feel). */
  speed: number;
  /** Biome ambience at the fox (§4.2): resting wind bed level (dB) and band centre (Hz). */
  windDb: number;
  windHz: number;
}

export interface AudioScene {
  /** Fire nearness 0..1. */
  n: number;
  roar: number;
  roarCutoff: number;
  firePan: number;
  crackleSparse: number;
  crackleDense: number;
  crackleCutoff: number;
  wind: number;
  windCenter: number;
  whistle: number;
  water: number;
  waterPan: number;
  waterCutoff: number;
  carried: number;
  carriedCutoff: number;
  /** Heartbeat beats per minute (0 = off). */
  heartbeat: number;
  /** Ambience lowpass (heat "tunnel"). */
  tunnel: number;
}

export function createScene(): AudioScene {
  return { n: 0, roar: 0, roarCutoff: SOUND_SCENE_CURVES.createScene.roarCutoff, firePan: SOUND_SCENE_CURVES.createScene.firePan, crackleSparse: 0, crackleDense: 0, crackleCutoff: SOUND_SCENE_CURVES.createScene.crackleCutoff, wind: 0, windCenter: PINE_PRESENTATION.ambience.windHz, whistle: 0, water: 0, waterPan: 0, waterCutoff: SOUND_SCENE_CURVES.createScene.waterCutoff, carried: 0, carriedCutoff: SOUND_SCENE_CURVES.createScene.carriedCutoff, heartbeat: 0, tunnel: SOUND_SCENE_CURVES.createScene.tunnel };
}

/**
 * Wind bed swell for a shift (design spec §5): a gust swells through its 4 s warning and holds; a lull
 * quietens the same way. The bed's own smoothing (BED_TAU) eases it back when the shift settles.
 */
export function windSwell(trend: WindTrend | null): number {
  if (!trend) return 0;
  const dir = WIND_SWELL_DIR[trend.kind];
  if (trend.phase === 'active') return dir;
  const w = clamp01(trend.t / WEATHER.WARN_S);
  return dir * SOUND_SCENE_CURVES.windSwell.ret * (0.5 - 0.5 * Math.cos(Math.PI * w));
}

const WIND_SWELL_DIR = { gust: 1, lull: -1 } as const satisfies Record<WindShiftKind, number>;

/** Fire nearness: 1 at the fox, 0 at ≥ AUDIO.FIRE_SILENT_M (also lifted by direct exposure). */
export function fireNearness(gap: number, exposure: number): number {
  const d = clamp01(Math.max(0, gap) / AUDIO.FIRE_SILENT_M);
  return Math.max(clamp01(exposure), (1 - d) * (1 - d));
}

/** Screen x (0..1) of a world x given the fox at FOX_SX and a ~VIEW_M visible width. */
function screenX(x: number, foxX: number): number {
  return SOUND_SCENE.FOX_SX + (x - foxX) / SOUND_SCENE.VIEW_M;
}

/** World pan: never hard-panned (headphone comfort). */
export function worldPan(x: number, foxX: number): number {
  return Math.max(-1, Math.min(1, 2 * screenX(x, foxX) - 1)) * AUDIO.PAN_MAX;
}

export const foxPan = (): number => 0.5 * (2 * SOUND_SCENE.FOX_SX - 1);

export function updateScene(i: SceneInput, s: AudioScene): AudioScene {
  const n = fireNearness(i.fireGap, i.exposure);
  s.n = n;
  s.roar = n < SOUND_SCENE_CURVES.updateScene.roar ? 0 : dbToGain(SOUND_SCENE_CURVES.updateScene.roarDbToGainDb + SOUND_SCENE_CURVES.updateScene.roarDbToGainDb2 * Math.pow(n, SOUND_SCENE_CURVES.updateScene.roarPowY));
  s.roarCutoff = SOUND_SCENE_CURVES.updateScene.roarCutoff + SOUND_SCENE_CURVES.updateScene.roarCutoff2 * n;
  s.firePan = SOUND_SCENE_CURVES.updateScene.firePan + SOUND_SCENE_CURVES.updateScene.firePan2 * n;
  const crackle = n < SOUND_SCENE_CURVES.updateScene.crackle ? 0 : dbToGain(SOUND_SCENE_CURVES.updateScene.crackleDbToGainDb + SOUND_SCENE_CURVES.updateScene.crackleDbToGainDb2 * n);
  s.crackleSparse = crackle * (1 - smoothstep(SOUND_SCENE_CURVES.updateScene.crackleSparseSmoothstepA, SOUND_SCENE_CURVES.updateScene.crackleSparseSmoothstepB, n));
  s.crackleDense = crackle * smoothstep(SOUND_SCENE_CURVES.updateScene.crackleDenseSmoothstepA, SOUND_SCENE_CURVES.updateScene.crackleDenseSmoothstepB, n);
  s.crackleCutoff = SOUND_SCENE_CURVES.updateScene.crackleCutoff + SOUND_SCENE_CURVES.updateScene.crackleCutoff2 * n;

  const v = Math.abs(i.foxVx);
  const sw = Math.max(-1, Math.min(1, i.windSwell));
  s.wind = dbToGain(i.windDb + SOUND_SCENE_CURVES.updateScene.windDbToGainDb * clamp01(i.wind / DIRECTOR.WIND_MAX) + SOUND_SCENE_CURVES.updateScene.windDbToGainDb2 * clamp01((v - SOUND_SCENE_CURVES.updateScene.windClamp01X) / SOUND_SCENE_CURVES.updateScene.windClamp01X2) + (sw > 0 ? SOUND_SCENE_CURVES.updateScene.windDbToGainDb3 : SOUND_SCENE_CURVES.updateScene.windDbToGainDb4) * sw);
  s.windCenter = i.windHz + SOUND_SCENE_CURVES.updateScene.windCenter * v + SOUND_SCENE_CURVES.updateScene.windCenter2 * sw;
  s.whistle = i.speed > 0 ? dbToGain(SOUND_SCENE_CURVES.updateScene.whistleDbToGainDb + SOUND_SCENE_CURVES.updateScene.whistleDbToGainDb2 * i.speed) : 0;

  if (i.waterX === null) {
    s.water = 0;
    s.waterPan = 0;
  } else {
    const d = Math.abs(i.foxX - i.waterX);
    const k = 1 - smoothstep(SOUND_SCENE_CURVES.updateScene.kSmoothstepA, AUDIO.WATER_NEAR_M, d);
    s.water = dbToGain(SOUND_SCENE_CURVES.updateScene.waterDbToGainDb + (i.inWater ? SOUND_SCENE_CURVES.updateScene.waterDbToGainDb2 : 0)) * k * k;
    s.waterPan = worldPan(i.waterX, i.foxX);
  }
  s.waterCutoff = i.inWater ? SOUND_SCENE_CURVES.updateScene.waterCutoff : SOUND_SCENE_CURVES.updateScene.waterCutoff2;

  if (i.carrying) {
    const fading = i.emberLife <= EMBER.FADING_AT;
    const f = fading ? clamp01(i.emberLife / EMBER.FADING_AT) : 1;
    s.carried = dbToGain(fading ? SOUND_SCENE_CURVES.updateScene.carriedDbToGainDb + SOUND_SCENE_CURVES.updateScene.carriedDbToGainDb2 * f : SOUND_SCENE_CURVES.updateScene.carriedDbToGainDb3);
    s.carriedCutoff = SOUND_SCENE_CURVES.updateScene.carriedCutoff + SOUND_SCENE_CURVES.updateScene.carriedCutoff2 * f;
  } else {
    s.carried = 0;
    s.carriedCutoff = SOUND_SCENE_CURVES.updateScene.carriedCutoff3;
  }

  s.heartbeat = i.heatHigh ? SOUND_SCENE_CURVES.updateScene.heartbeat + SOUND_SCENE_CURVES.updateScene.heartbeat2 * clamp01((i.heat - SOUND_SCENE_CURVES.updateScene.heartbeatClamp01X) / SOUND_SCENE_CURVES.updateScene.heartbeatClamp01X2) : 0;
  s.tunnel = i.heatHigh ? SOUND_SCENE_CURVES.updateScene.tunnel : SOUND_SCENE_CURVES.updateScene.tunnel2;
  return s;
}

/** Gait-phase footsteps (D.4): two triggers per gait cycle (back pair at 0.10, front pair at 0.60). */
export class Footsteps {
  phase = 0;

  reset(): void {
    this.phase = 0;
  }

  /** Returns 0 (none), 1 (back pair) or 2 (front pair) for this frame. */
  update(vx: number, grounded: boolean, dt: number): 0 | 1 | 2 {
    const v = Math.abs(vx);
    if (!grounded || v < AUDIO.STEP_MIN_V) return 0;
    const hz = Math.max(SOUND_SCENE_CURVES.update.hzMaxValues, Math.min(SOUND_SCENE_CURVES.update.hzMinValues, SOUND_SCENE_CURVES.update.hzMinValues2 + SOUND_SCENE_CURVES.update.hzMinValues3 * v));
    const a = this.phase;
    const b = a + hz * dt;
    this.phase = b % 1;
    if (Math.floor(b - SOUND_SCENE_CURVES.update.floorX) > Math.floor(a - SOUND_SCENE_CURVES.update.floorX)) return 1;
    if (Math.floor(b - SOUND_SCENE_CURVES.update.floorX3) > Math.floor(a - SOUND_SCENE_CURVES.update.floorX3)) return 2;
    return 0;
  }
}

export interface FollowerStepIn {
  id: number;
  kind: Species;
  x: number;
  vx: number;
  moving: boolean;
  /** True when the animal's current column has been trampled flat (deer brush). */
  trampled: boolean;
}

export interface FollowerStepOut {
  id: SoundId;
  x: number;
  db: number;
}

interface FollowerGait {
  feet: Footsteps;
  col: number;
  rustleT: number;
}

/** S2: gait-phase footsteps for the line of followers, plus a brush rustle when a trampler enters a trampled column. */
export class FollowerSteps {
  private readonly gait = new Map<number, FollowerGait>();
  private readonly seen = new Set<number>();
  private readonly lastAt = new Map<SoundId, number>();
  private clock = 0;

  reset(): void {
    this.gait.clear();
    this.lastAt.clear();
    this.clock = 0;
  }

  /** True when `a` is among the `FOLLOWER_FOLEY.voiced` voiced animals nearest the fox (ties by input order). */
  private voiced(animals: readonly FollowerStepIn[], a: FollowerStepIn, foxX: number): boolean {
    const d = Math.abs(a.x - foxX);
    let closer = 0;
    for (const o of animals) {
      if (o === a || FOLLOWER_STEP[o.kind] === null) continue;
      const od = Math.abs(o.x - foxX);
      if (od < d || (od === d && o.id < a.id)) closer++;
      if (closer >= FOLLOWER_FOLEY.voiced) return false;
    }
    return true;
  }

  private emit(out: FollowerStepOut[], id: SoundId, x: number, db: number): void {
    const last = this.lastAt.get(id);
    if (last !== undefined && this.clock - last < FOLLOWER_FOLEY.gapS) return;
    this.lastAt.set(id, this.clock);
    out.push({ id, x, db });
  }

  update(animals: readonly FollowerStepIn[], foxX: number, dt: number, out: FollowerStepOut[]): void {
    out.length = 0;
    this.clock += dt;
    const seen = this.seen;
    seen.clear();
    for (const a of animals) {
      const voice: { readonly id: SoundId; readonly hz: number; readonly db: number } | null = FOLLOWER_STEP[a.kind];
      if (voice === null) continue;
      seen.add(a.id);
      let g = this.gait.get(a.id);
      if (g === undefined) {
        g = { feet: new Footsteps(), col: Math.floor(a.x), rustleT: 0 };
        g.feet.phase = (a.id * SOUND_SCENE_CURVES.update.phase) % 1;
        this.gait.set(a.id, g);
      }
      g.rustleT = Math.max(0, g.rustleT - dt);
      if (!a.moving) continue;
      // The gait always advances (so phases stay continuous); only the nearest few make a sound.
      const step = g.feet.update(a.vx * voice.hz, true, dt);
      const col = Math.floor(a.x);
      const entered = col !== g.col;
      g.col = col;
      const rustle = entered && a.trampled && g.rustleT <= 0;
      if ((step === 0 && !rustle) || !this.voiced(animals, a, foxX)) continue;
      if (step !== 0) this.emit(out, voice.id, a.x, voice.db + stepDb(a.vx) + (step === 2 ? SOUND_SCENE_CURVES.update.emitDb : 0));
      if (rustle) {
        this.emit(out, 'trample', a.x, 0);
        g.rustleT = FOLLOWER_FOLEY.rustleGapS;
      }
    }
    for (const k of this.gait.keys()) if (!seen.has(k)) this.gait.delete(k);
  }
}

/** Footstep level offset (dB) by speed: −6 at a walk, 0 at run speed, +2 when fast. */
export function stepDb(v: number): number {
  const a = Math.abs(v);
  if (a < SOUND_SCENE_CURVES.stepDb.n) return SOUND_SCENE_CURVES.stepDb.ret;
  if (a <= SOUND_SCENE_CURVES.stepDb.n2) return SOUND_SCENE_CURVES.stepDb.ret + (-SOUND_SCENE_CURVES.stepDb.ret * (a - SOUND_SCENE_CURVES.stepDb.n)) / (SOUND_SCENE_CURVES.stepDb.n2 - SOUND_SCENE_CURVES.stepDb.n);
  return Math.min(SOUND_SCENE_CURVES.stepDb.minValues, (SOUND_SCENE_CURVES.stepDb.minValues * (a - SOUND_SCENE_CURVES.stepDb.n2)) / SOUND_SCENE_CURVES.stepDb.minValues4);
}

export interface Stinger {
  id: SoundId;
  params: SoundParams;
  /** World x for panning (null = fox-local). */
  x: number | null;
  /** Delay (s). */
  delay: number;
}

/** M4: a species at its own cap (a third deer / owlet). Owlets get a soft "full" peep, no toast (PM edge cases). */
const SPECIES_FULL_SOUND = { rabbit: 'lineFull', deer: 'lineFull', owlet: 'owletFull' } as const satisfies Record<Species, SoundId>;
/** M4: the call of a waiting animal (only species whose rules say `calls`). */
const SPECIES_CALL_SOUND = { rabbit: null, deer: null, owlet: 'owletChirp' } as const satisfies Record<Species, SoundId | null>;

/** M4 A6–A8: the sound of the first animal settling into a refuge (streams already splash via the landing). */
const REFUGE_ENTER_SOUND = { stream: null, rock: 'stoneScrape', meadow: 'smoulderHiss' } as const satisfies Record<RefugeKind, SoundId | null>;

/** Which sound(s) a feel cue plays. Returns how many entries were written into `out`. */
export function stingersFor(c: FeelCue, foxX: number, out: Stinger[]): number {
  const start = out.length;
  const add = (id: SoundId, params: SoundParams = {}, x: number | null = null, delay = 0): void => {
    out.push({ id, params, x, delay });
  };
  switch (c.type) {
    case 'jump':
      add('jump', { surface: c.surface });
      break;
    case 'land':
      if (c.surface === 'water') add('landWater', { i: c.i });
      else if (c.slopeBoost) add('landClean', { surface: c.surface });
      else if (c.tier === 'hard') add('landHard', { surface: c.surface, i: c.i });
      else add('land', { surface: c.surface, i: c.i });
      break;
    case 'dash':
      add('dash');
      break;
    case 'dashDenied':
      add('dashDenied');
      break;
    case 'emberPicked':
      add('emberPick');
      break;
    case 'emberDropped':
      add('emberDrop', {}, c.x);
      break;
    case 'emberOut':
      add(c.reason === 'water' ? 'emberOutWater' : 'emberOutExpired');
      break;
    case 'emberDenied':
      add('emberDenied');
      break;
    case 'spotFire': {
      const d = Math.abs(c.toX - foxX);
      if (d <= SOUND_SCENE_CURVES.stingersFor.n) add('spotFire', { db: 20 * Math.log10(1 / (1 + (d / SOUND_SCENE_CURVES.stingersFor.db.log10X) ** 2)) }, c.toX);
      break;
    }
    case 'followerJoined':
      add('join', { index: c.index }, c.x);
      break;
    case 'lineFull':
      add(c.cap === 'line' ? 'lineFull' : SPECIES_FULL_SOUND[c.species]);
      break;
    case 'animalCall': {
      const id = SPECIES_CALL_SOUND[c.species];
      if (id !== null) add(id, { db: SOUND_SCENE_CURVES.stingersFor.dbV2 * Math.min(1, Math.abs(c.x - foxX) / OWLET.CALL_HEAR_M) }, c.x);
      break;
    }
    case 'parentSwoop':
      add('swoop', {}, c.x);
      break;
    case 'followerScattered':
      add('scatter', {}, c.x);
      break;
    case 'sheltered':
      for (let k = 0; k < Math.min(4, Math.max(1, c.n)); k++) add('plop', {}, c.x, SOUND_SCENE_CURVES.stingersFor.addDelay * k);
      add('shelterChord', {}, c.x, SOUND_SCENE_CURVES.stingersFor.addDelay2 * Math.min(SOUND_SCENE_CURVES.stingersFor.minValues, Math.max(0, c.n - 1)) + SOUND_SCENE_CURVES.stingersFor.addDelay3);
      break;
    case 'refugeBanked':
      add('banked', { protected: c.protected }, c.x);
      break;
    case 'refugeFailed':
      add('failed', {}, c.x);
      break;
    case 'refugeEntered': {
      const id = REFUGE_ENTER_SOUND[c.kind];
      if (id !== null) add(id, {}, c.x);
      break;
    }
    case 'meadowQualified':
      add('smoulderHiss', { db: SOUND_SCENE_CURVES.stingersFor.dbV3 }, c.x);
      break;
    case 'closeCall':
      add('closeCall');
      break;
    case 'objective':
      add('objective');
      break;
    case 'runOver':
      add('runOver');
      break;
    case 'rabbitsEscaping':
      for (let k = 0; k < Math.min(3, Math.max(1, c.n)); k++) add('plop', { db: SOUND_SCENE_CURVES.stingersFor.dbV4 }, c.x, SOUND_SCENE_CURVES.stingersFor.addDelay4 * k);
      break;
    case 'firebreak':
      add('firebreak', {}, (c.x0 + c.x1) / 2);
      break;
    case 'fireStopped':
      if (c.firebreak) add('fireStopped', { protected: c.saved }, c.x0);
      break;
    case 'nearMiss':
    case 'sparksJumped':
      // Sparks already play the spotFire sizzle; near miss is visual + haptic only.
      break;
  }
  return out.length - start;
}

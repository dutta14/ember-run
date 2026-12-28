import { PINE_PRESENTATION } from '../biomes/pine/presentation';
import { OWLET } from '../config/rules/animals';
import { AUDIO } from '../config/sound/mix';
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
  return { n: 0, roar: 0, roarCutoff: 180, firePan: -0.75, crackleSparse: 0, crackleDense: 0, crackleCutoff: 2200, wind: 0, windCenter: PINE_PRESENTATION.ambience.windHz, whistle: 0, water: 0, waterPan: 0, waterCutoff: 3500, carried: 0, carriedCutoff: 2400, heartbeat: 0, tunnel: 18000 };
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
  return dir * 0.6 * (0.5 - 0.5 * Math.cos(Math.PI * w));
}

const WIND_SWELL_DIR = { gust: 1, lull: -1 } as const satisfies Record<WindShiftKind, number>;

/** Fire nearness: 1 at the fox, 0 at ≥ AUDIO.FIRE_SILENT_M (also lifted by direct exposure). */
export function fireNearness(gap: number, exposure: number): number {
  const d = clamp01(Math.max(0, gap) / AUDIO.FIRE_SILENT_M);
  return Math.max(clamp01(exposure), (1 - d) * (1 - d));
}

/** Screen x (0..1) of a world x given the fox at FOX_SX and a ~VIEW_M visible width. */
function screenX(x: number, foxX: number): number {
  return SCENE.FOX_SX + (x - foxX) / SCENE.VIEW_M;
}

/** World pan: never hard-panned (headphone comfort). */
export function worldPan(x: number, foxX: number): number {
  return Math.max(-1, Math.min(1, 2 * screenX(x, foxX) - 1)) * AUDIO.PAN_MAX;
}

export const foxPan = (): number => 0.5 * (2 * SCENE.FOX_SX - 1);

export const SCENE = {
  FOX_SX: 0.35,
  VIEW_M: 36,
} as const;

export function updateScene(i: SceneInput, s: AudioScene): AudioScene {
  const n = fireNearness(i.fireGap, i.exposure);
  s.n = n;
  s.roar = n < 0.05 ? 0 : dbToGain(-46 + 30 * Math.pow(n, 1.3));
  s.roarCutoff = 180 + 420 * n;
  s.firePan = -0.75 + 0.55 * n;
  const crackle = n < 0.1 ? 0 : dbToGain(-44 + 26 * n);
  s.crackleSparse = crackle * (1 - smoothstep(0.4, 0.8, n));
  s.crackleDense = crackle * smoothstep(0.3, 0.9, n);
  s.crackleCutoff = 2200 + 3800 * n;

  const v = Math.abs(i.foxVx);
  const sw = Math.max(-1, Math.min(1, i.windSwell));
  s.wind = dbToGain(i.windDb + 8 * clamp01(i.wind / DIRECTOR.WIND_MAX) + 12 * clamp01((v - 4) / 10) + (sw > 0 ? 10 : 12) * sw);
  s.windCenter = i.windHz + 55 * v + 140 * sw;
  s.whistle = i.speed > 0 ? dbToGain(-48 + 14 * i.speed) : 0;

  if (i.waterX === null) {
    s.water = 0;
    s.waterPan = 0;
  } else {
    const d = Math.abs(i.foxX - i.waterX);
    const k = 1 - smoothstep(3, AUDIO.WATER_NEAR_M, d);
    s.water = dbToGain(-20 + (i.inWater ? 3 : 0)) * k * k;
    s.waterPan = worldPan(i.waterX, i.foxX);
  }
  s.waterCutoff = i.inWater ? 2200 : 3500;

  if (i.carrying) {
    const fading = i.emberLife <= EMBER.FADING_AT;
    const f = fading ? clamp01(i.emberLife / EMBER.FADING_AT) : 1;
    s.carried = dbToGain(fading ? -44 + 6 * f : -38);
    s.carriedCutoff = 1600 + 800 * f;
  } else {
    s.carried = 0;
    s.carriedCutoff = 2400;
  }

  s.heartbeat = i.heatHigh ? 70 + 30 * clamp01((i.heat - 0.85) / 0.15) : 0;
  s.tunnel = i.heatHigh ? 2500 : 18000;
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
    const hz = Math.max(1.1, Math.min(4.2, 1.1 + 0.28 * v));
    const a = this.phase;
    const b = a + hz * dt;
    this.phase = b % 1;
    if (Math.floor(b - 0.1) > Math.floor(a - 0.1)) return 1;
    if (Math.floor(b - 0.6) > Math.floor(a - 0.6)) return 2;
    return 0;
  }
}

/** S2: per-species follower footfall voice (null = silent, e.g. owlets fly). `hz` scales the gait rate. */
export const FOLLOWER_STEP = {
  rabbit: { id: 'stepThump', hz: 1.6, db: -2 },
  deer: { id: 'stepHoof', hz: 0.8, db: 0 },
  owlet: null,
} as const satisfies Record<Species, { id: SoundId; hz: number; db: number } | null>;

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

/** S2: only the followers nearest the fox are voiced, and one voice id never restarts within `gapS`. */
export const FOLLOWER_FOLEY = { voiced: 3, gapS: 0.09, rustleGapS: 0.35 } as const;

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
      const voice = FOLLOWER_STEP[a.kind];
      if (voice === null) continue;
      seen.add(a.id);
      let g = this.gait.get(a.id);
      if (g === undefined) {
        g = { feet: new Footsteps(), col: Math.floor(a.x), rustleT: 0 };
        g.feet.phase = (a.id * 0.37) % 1;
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
      if (step !== 0) this.emit(out, voice.id, a.x, voice.db + stepDb(a.vx) + (step === 2 ? -2 : 0));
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
  if (a < 2) return -6;
  if (a <= 7.5) return -6 + (6 * (a - 2)) / 5.5;
  return Math.min(2, (2 * (a - 7.5)) / 3.5);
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
      if (d <= 40) add('spotFire', { db: 20 * Math.log10(1 / (1 + (d / 12) ** 2)) }, c.toX);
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
      if (id !== null) add(id, { db: -12 * Math.min(1, Math.abs(c.x - foxX) / OWLET.CALL_HEAR_M) }, c.x);
      break;
    }
    case 'parentSwoop':
      add('swoop', {}, c.x);
      break;
    case 'followerScattered':
      add('scatter', {}, c.x);
      break;
    case 'sheltered':
      for (let k = 0; k < Math.min(4, Math.max(1, c.n)); k++) add('plop', {}, c.x, 0.12 * k);
      add('shelterChord', {}, c.x, 0.12 * Math.min(3, Math.max(0, c.n - 1)) + 0.15);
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
      add('smoulderHiss', { db: 3 }, c.x);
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
      for (let k = 0; k < Math.min(3, Math.max(1, c.n)); k++) add('plop', { db: -4 }, c.x, 0.18 * k);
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

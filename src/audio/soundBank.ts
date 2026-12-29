import type { Surface } from '../game/feel';
import { dbToGain, type NoiseKind, type VoiceGraph } from './synth';
import { SOUND_RECIPES } from '../config/sound/recipes';

/** Abstract sound IDs (samples can replace recipes later without touching callers). */
export type SoundId =
  | 'step'
  | 'stepHoof'
  | 'stepThump'
  | 'trample'
  | 'jump'
  | 'land'
  | 'landHard'
  | 'landWater'
  | 'landClean'
  | 'dash'
  | 'dashDenied'
  | 'emberPick'
  | 'emberOutWater'
  | 'emberOutExpired'
  | 'emberDrop'
  | 'emberDenied'
  | 'firebreak'
  | 'fireStopped'
  | 'spotFire'
  | 'join'
  | 'lineFull'
  | 'owletChirp'
  | 'owletFull'
  | 'swoop'
  | 'plop'
  | 'shelterChord'
  | 'banked'
  | 'failed'
  | 'scatter'
  | 'stoneScrape'
  | 'smoulderHiss'
  | 'heartbeat'
  | 'closeCall'
  | 'runOver'
  | 'objective'
  | 'uiHover'
  | 'uiClick'
  | 'uiToggleOn'
  | 'uiToggleOff'
  | 'uiSlider'
  | 'uiPause';

export interface SoundParams {
  surface?: Surface;
  /** Landing intensity 0..1, or the slider value 0..100 for `uiSlider`. */
  i?: number;
  index?: number;
  protected?: boolean;
  front?: boolean;
  /** Level offset (dB), e.g. footstep speed scaling or fire distance. */
  db?: number;
}

type Bus = 'sfx' | 'ui';

export interface SoundDef {
  prio: number;
  max: number;
  bus: Bus;
  /** Ambience duck [dB, attack s, hold s, release s]. */
  duck?: readonly [number, number, number, number];
  build: (v: VoiceGraph, p: SoundParams, at: number) => void;
}

const D = { D3: 146.83, A3: 220, D4: 293.66, Fs4: 369.99, A4: 440, D5: 587.33, E5: 659.26, Fs5: 739.99, A5: 880, B5: 987.77, D6: 1174.66 } as const;
const JOIN_BASE = [D.D5, D.E5, D.Fs5, D.A5, D.B5, D.D6] as const;

/** Noise → filter → enveloped gain. Returns the filter (for sweeps). */
function hit(v: VoiceGraph, kind: NoiseKind, at: number, type: BiquadFilterType, f: number, q: number, a: number, d: number, db: number, lp = SOUND_RECIPES.hit.lp): BiquadFilterNode {
  const g = v.gain(0);
  const l = v.filter('lowpass', lp, SOUND_RECIPES.hit.lFilterQ, g);
  const flt = v.filter(type, f, q, l);
  v.noise(kind, flt, at, a + d);
  v.env(g, at, a, d, dbToGain(db));
  return flt;
}

/** Oscillator → enveloped gain (optionally through a lowpass). */
function tone(v: VoiceGraph, type: OscillatorType, f: number, at: number, a: number, d: number, db: number, cents = 0, lp = 0): OscillatorNode {
  const g = v.gain(0);
  const to = lp > 0 ? v.filter('lowpass', lp, SOUND_RECIPES.tone.toFilterQ, g) : g;
  const o = v.osc(type, f, to, at, a + d, cents);
  v.env(g, at, a, d, dbToGain(db));
  return o;
}

/** Bell (D.8): partials 1/2/3/4.2 at 0/−10/−20/−30 dB with shorter decays up the series. */
function bell(v: VoiceGraph, f: number, at: number, db: number, decay = SOUND_RECIPES.bell.decay): void {
  const lp = v.filter('lowpass', SOUND_RECIPES.bell.lpFilterF, SOUND_RECIPES.bell.lpFilterQ, v.out);
  const ratios = SOUND_RECIPES.bell.ratios;
  const rel = SOUND_RECIPES.bell.rel;
  const dec = [decay, decay * SOUND_RECIPES.bell.decN1, decay * SOUND_RECIPES.bell.decN2, decay * SOUND_RECIPES.bell.decN3] as const;
  const c = v.cents(SOUND_RECIPES.bell.cCentsC);
  for (let k = 0; k < 4; k++) {
    const g = v.gain(0, lp);
    v.osc('sine', f * (ratios[k] ?? 1), g, at, (dec[k] ?? 1) + SOUND_RECIPES.bell.oscDur, c);
    v.env(g, at, SOUND_RECIPES.bell.envA, dec[k] ?? 1, dbToGain(db + (rel[k] ?? 0)));
  }
}

function footstep(v: VoiceGraph, s: Surface, at: number, db: number): void {
  if (s === 'water') {
    const f = hit(v, 'white', at, 'bandpass', SOUND_RECIPES.footstep.fHitF, SOUND_RECIPES.footstep.fHitQ, SOUND_RECIPES.footstep.fHitA, SOUND_RECIPES.footstep.fHitD, db - 1);
    v.sweep(f.frequency, v.vary(SOUND_RECIPES.footstep.varyX, SOUND_RECIPES.footstep.varyFrac), SOUND_RECIPES.footstep.sweepTo, at, SOUND_RECIPES.footstep.sweepDur);
    const o = tone(v, 'sine', SOUND_RECIPES.footstep.oToneF, at, SOUND_RECIPES.footstep.oToneA, SOUND_RECIPES.footstep.oToneD, db - SOUND_RECIPES.footstep.oToneDb, v.cents(SOUND_RECIPES.footstep.oCentsC));
    v.sweep(o.frequency, SOUND_RECIPES.footstep.sweepFrom, SOUND_RECIPES.footstep.sweepTo2, at, SOUND_RECIPES.footstep.sweepDur2);
    return;
  }
  const ash = s === 'ash';
  const lvl = db + (v.rng.next() * SOUND_RECIPES.footstep.lvl - SOUND_RECIPES.footstep.lvl2);
  for (let paw = 0; paw < 2; paw++) {
    const t = at + paw * SOUND_RECIPES.footstep.t;
    const l = lvl - paw * SOUND_RECIPES.footstep.l;
    hit(v, 'white', t, 'bandpass', v.vary(ash ? SOUND_RECIPES.footstep.varyX2 : SOUND_RECIPES.footstep.varyX3, ash ? SOUND_RECIPES.footstep.varyFrac2 : SOUND_RECIPES.footstep.varyFrac3), ash ? SOUND_RECIPES.footstep.hitQ : SOUND_RECIPES.footstep.hitQ2, ash ? SOUND_RECIPES.footstep.hitA : SOUND_RECIPES.footstep.hitA2, ash ? SOUND_RECIPES.footstep.hitD : SOUND_RECIPES.footstep.hitD2, l, ash ? SOUND_RECIPES.footstep.hitLp : SOUND_RECIPES.footstep.hitLp2);
    tone(v, 'sine', ash ? SOUND_RECIPES.footstep.toneF : SOUND_RECIPES.footstep.toneF2, t, SOUND_RECIPES.footstep.toneA, ash ? SOUND_RECIPES.footstep.toneD : SOUND_RECIPES.footstep.toneD2, l - (ash ? SOUND_RECIPES.footstep.toneDb : SOUND_RECIPES.footstep.toneDb2));
  }
  if (ash && v.rng.chance(SOUND_RECIPES.footstep.chanceP)) hit(v, 'crackleSparse', at + SOUND_RECIPES.footstep.hitAt, 'highpass', SOUND_RECIPES.footstep.hitF, SOUND_RECIPES.footstep.hitQ3, SOUND_RECIPES.footstep.hitA3, SOUND_RECIPES.footstep.hitD3, lvl - SOUND_RECIPES.footstep.hitDb);
}

/** S2: deer hoof — a short hard click with a brushed-grass tail. */
function hoof(v: VoiceGraph, s: Surface, at: number, db: number): void {
  if (s === 'water') return footstep(v, 'water', at, db + SOUND_RECIPES.hoof.footstepDb);
  const lvl = db + (v.rng.next() * SOUND_RECIPES.hoof.lvl - SOUND_RECIPES.hoof.lvl2);
  hit(v, 'white', at, 'bandpass', v.vary(s === 'ash' ? SOUND_RECIPES.hoof.varyX : SOUND_RECIPES.hoof.varyX2, SOUND_RECIPES.hoof.varyFrac), SOUND_RECIPES.hoof.hitQ, SOUND_RECIPES.hoof.hitA, SOUND_RECIPES.hoof.hitD, lvl, SOUND_RECIPES.hoof.hitLp);
  tone(v, 'triangle', v.vary(SOUND_RECIPES.hoof.varyX3, SOUND_RECIPES.hoof.varyFrac2), at, SOUND_RECIPES.hoof.toneA, SOUND_RECIPES.hoof.toneD, lvl - SOUND_RECIPES.hoof.toneDb);
  hit(v, 'pink', at + SOUND_RECIPES.hoof.hitAt, 'bandpass', v.vary(SOUND_RECIPES.hoof.varyX4, SOUND_RECIPES.hoof.varyFrac3), SOUND_RECIPES.hoof.hitQ2, SOUND_RECIPES.hoof.hitA2, SOUND_RECIPES.hoof.hitD2, lvl - SOUND_RECIPES.hoof.hitDb, SOUND_RECIPES.hoof.hitLp2);
}

/** S2: rabbit — a soft low thump, almost felt rather than heard. */
function thump(v: VoiceGraph, s: Surface, at: number, db: number): void {
  if (s === 'water') return footstep(v, 'water', at, db);
  const lvl = db + (v.rng.next() * SOUND_RECIPES.thump.lvl - SOUND_RECIPES.thump.lvl2);
  const o = tone(v, 'sine', v.vary(SOUND_RECIPES.thump.oVaryX, SOUND_RECIPES.thump.oVaryFrac), at, SOUND_RECIPES.thump.oToneA, SOUND_RECIPES.thump.oToneD, lvl, 0, SOUND_RECIPES.thump.oToneLp);
  v.sweep(o.frequency, SOUND_RECIPES.thump.sweepFrom, SOUND_RECIPES.thump.sweepTo, at, SOUND_RECIPES.thump.sweepDur);
  hit(v, 'pink', at, 'lowpass', SOUND_RECIPES.thump.hitF, SOUND_RECIPES.thump.hitQ, SOUND_RECIPES.thump.hitA, SOUND_RECIPES.thump.hitD, lvl - SOUND_RECIPES.thump.hitDb, SOUND_RECIPES.thump.hitLp);
}

function rustle(v: VoiceGraph, at: number, from: number, to: number, dur: number, db: number): void {
  const f = hit(v, 'pink', at, 'bandpass', from, 1, SOUND_RECIPES.rustle.fHitA, dur, db);
  v.sweep(f.frequency, v.vary(from, SOUND_RECIPES.rustle.varyFrac), to, at, dur * SOUND_RECIPES.rustle.sweepDur);
}

export const SOUNDS: Record<SoundId, SoundDef> = {
  step: {
    get prio(): number {
      return SOUND_RECIPES.step.prio;
    },
    get max(): number {
      return SOUND_RECIPES.step.max;
    },
    bus: 'sfx',
    build: (v, p, at) => footstep(v, p.surface ?? 'grass', at, SOUND_RECIPES.step.build.footstepDb + (p.surface === 'water' ? SOUND_RECIPES.step.build.footstepDb2 : p.surface === 'ash' ? 1 : 0) + (p.front ? SOUND_RECIPES.step.build.footstepDb3 : 0) + (p.db ?? 0)),
  },
  stepHoof: {
    // Prio 0: a follower's foley never steals the fox's own footsteps.
    get prio(): number {
      return SOUND_RECIPES.stepHoof.prio;
    },
    get max(): number {
      return SOUND_RECIPES.stepHoof.max;
    },
    bus: 'sfx',
    build: (v, p, at) => hoof(v, p.surface ?? 'grass', at, SOUND_RECIPES.stepHoof.build.hoofDb + (p.db ?? 0)),
  },
  stepThump: {
    // Prio 0: a follower's foley never steals the fox's own footsteps.
    get prio(): number {
      return SOUND_RECIPES.stepThump.prio;
    },
    get max(): number {
      return SOUND_RECIPES.stepThump.max;
    },
    bus: 'sfx',
    build: (v, p, at) => thump(v, p.surface ?? 'grass', at, SOUND_RECIPES.stepThump.build.thumpDb + (p.db ?? 0)),
  },
  trample: {
    // Prio 0: a follower's foley never steals the fox's own footsteps.
    get prio(): number {
      return SOUND_RECIPES.trample.prio;
    },
    get max(): number {
      return SOUND_RECIPES.trample.max;
    },
    bus: 'sfx',
    build: (v, p, at) => {
      rustle(v, at, SOUND_RECIPES.trample.build.rustleFrom, SOUND_RECIPES.trample.build.rustleTo, SOUND_RECIPES.trample.build.rustleDur, SOUND_RECIPES.trample.build.rustleDb + (p.db ?? 0));
      hit(v, 'crackleSparse', at + SOUND_RECIPES.trample.build.hitAt, 'highpass', SOUND_RECIPES.trample.build.hitF, SOUND_RECIPES.trample.build.hitQ, SOUND_RECIPES.trample.build.hitA, SOUND_RECIPES.trample.build.hitD, SOUND_RECIPES.trample.build.hitDb + (p.db ?? 0));
    },
  },
  jump: {
    get prio(): number {
      return SOUND_RECIPES.jump.prio;
    },
    get max(): number {
      return SOUND_RECIPES.jump.max;
    },
    bus: 'sfx',
    build: (v, p, at) => {
      const f = hit(v, 'pink', at, 'bandpass', SOUND_RECIPES.jump.build.fHitF, SOUND_RECIPES.jump.build.fHitQ, SOUND_RECIPES.jump.build.fHitA, SOUND_RECIPES.jump.build.fHitD, SOUND_RECIPES.jump.build.fHitDb, SOUND_RECIPES.jump.build.fHitLp);
      v.sweep(f.frequency, v.vary(SOUND_RECIPES.jump.build.varyX, SOUND_RECIPES.jump.build.varyFrac), SOUND_RECIPES.jump.build.sweepTo, at, SOUND_RECIPES.jump.build.sweepDur);
      if (p.surface !== 'water') footstep(v, p.surface ?? 'grass', at, SOUND_RECIPES.jump.build.footstepDb);
      else footstep(v, 'water', at, SOUND_RECIPES.jump.build.footstepDb2);
    },
  },
  land: {
    get prio(): number {
      return SOUND_RECIPES.land.prio;
    },
    get max(): number {
      return SOUND_RECIPES.land.max;
    },
    bus: 'sfx',
    build: (v, p, at) => {
      const i = p.i ?? SOUND_RECIPES.land.build.i;
      const base = SOUND_RECIPES.land.build.base + SOUND_RECIPES.land.build.base2 * i;
      footstep(v, p.surface ?? 'grass', at, base);
      const o = tone(v, 'sine', SOUND_RECIPES.land.build.oToneF, at, SOUND_RECIPES.land.build.oToneA, SOUND_RECIPES.land.build.oToneD + SOUND_RECIPES.land.build.oToneD2 * i, base - SOUND_RECIPES.land.build.oToneDb, v.cents(SOUND_RECIPES.land.build.oCentsC), SOUND_RECIPES.land.build.oToneLp);
      v.sweep(o.frequency, SOUND_RECIPES.land.build.sweepFrom, SOUND_RECIPES.land.build.sweepTo, at, SOUND_RECIPES.land.build.sweepDur);
    },
  },
  landHard: {
    get prio(): number {
      return SOUND_RECIPES.landHard.prio;
    },
    get max(): number {
      return SOUND_RECIPES.landHard.max;
    },
    bus: 'sfx',
    build: (v, p, at) => {
      const o = tone(v, 'sine', SOUND_RECIPES.landHard.build.oToneF, at, SOUND_RECIPES.landHard.build.oToneA, SOUND_RECIPES.landHard.build.oToneD, SOUND_RECIPES.landHard.build.oToneDb, v.cents(SOUND_RECIPES.landHard.build.oCentsC), SOUND_RECIPES.landHard.build.oToneLp);
      v.sweep(o.frequency, SOUND_RECIPES.landHard.build.sweepFrom, SOUND_RECIPES.landHard.build.sweepTo, at, SOUND_RECIPES.landHard.build.sweepDur);
      hit(v, 'brown', at, 'lowpass', SOUND_RECIPES.landHard.build.hitF, SOUND_RECIPES.landHard.build.hitQ, SOUND_RECIPES.landHard.build.hitA, SOUND_RECIPES.landHard.build.hitD, SOUND_RECIPES.landHard.build.hitDb, SOUND_RECIPES.landHard.build.hitLp);
      footstep(v, p.surface ?? 'grass', at, SOUND_RECIPES.landHard.build.footstepDb);
      if (p.surface === 'ash') for (let k = 0; k < 4; k++) hit(v, 'crackleSparse', at + SOUND_RECIPES.landHard.build.hitAt + k * SOUND_RECIPES.landHard.build.hitAt2, 'highpass', SOUND_RECIPES.landHard.build.hitF2, SOUND_RECIPES.landHard.build.hitQ2, SOUND_RECIPES.landHard.build.hitA2, SOUND_RECIPES.landHard.build.hitD2, SOUND_RECIPES.landHard.build.hitDb2);
      else hit(v, 'pink', at + SOUND_RECIPES.landHard.build.hitAt3, 'bandpass', SOUND_RECIPES.landHard.build.hitF3, 1, SOUND_RECIPES.landHard.build.hitA3, SOUND_RECIPES.landHard.build.hitD3, SOUND_RECIPES.landHard.build.hitDb3);
    },
  },
  landWater: {
    get prio(): number {
      return SOUND_RECIPES.landWater.prio;
    },
    get max(): number {
      return SOUND_RECIPES.landWater.max;
    },
    bus: 'sfx',
    build: (v, _p, at) => {
      const f = hit(v, 'white', at, 'bandpass', SOUND_RECIPES.landWater.build.fHitF, SOUND_RECIPES.landWater.build.fHitQ, SOUND_RECIPES.landWater.build.fHitA, SOUND_RECIPES.landWater.build.fHitD, SOUND_RECIPES.landWater.build.fHitDb, SOUND_RECIPES.landWater.build.fHitLp);
      v.sweep(f.frequency, v.vary(SOUND_RECIPES.landWater.build.varyX, SOUND_RECIPES.landWater.build.varyFrac), SOUND_RECIPES.landWater.build.sweepTo, at, SOUND_RECIPES.landWater.build.sweepDur);
      for (let k = 0; k < 3; k++) {
        const t = at + SOUND_RECIPES.landWater.build.t * (k + 1);
        const o = tone(v, 'sine', SOUND_RECIPES.landWater.build.oToneF + SOUND_RECIPES.landWater.build.oToneF2 * k, t, SOUND_RECIPES.landWater.build.oToneA, SOUND_RECIPES.landWater.build.oToneD, SOUND_RECIPES.landWater.build.oToneDb);
        v.sweep(o.frequency, SOUND_RECIPES.landWater.build.sweepFrom + SOUND_RECIPES.landWater.build.sweepFrom2 * k, SOUND_RECIPES.landWater.build.sweepTo2, t, SOUND_RECIPES.landWater.build.sweepDur2);
      }
    },
  },
  landClean: {
    get prio(): number {
      return SOUND_RECIPES.landClean.prio;
    },
    get max(): number {
      return SOUND_RECIPES.landClean.max;
    },
    bus: 'sfx',
    build: (v, _p, at) => {
      const f = hit(v, 'pink', at, 'bandpass', SOUND_RECIPES.landClean.build.fHitF, 1, SOUND_RECIPES.landClean.build.fHitA, SOUND_RECIPES.landClean.build.fHitD, SOUND_RECIPES.landClean.build.fHitDb, SOUND_RECIPES.landClean.build.fHitLp);
      v.sweep(f.frequency, SOUND_RECIPES.landClean.build.sweepFrom, SOUND_RECIPES.landClean.build.sweepTo, at, SOUND_RECIPES.landClean.build.sweepDur);
      tone(v, 'triangle', D.D5, at, SOUND_RECIPES.landClean.build.toneA, SOUND_RECIPES.landClean.build.toneD, SOUND_RECIPES.landClean.build.toneDb, v.cents(SOUND_RECIPES.landClean.build.centsC));
    },
  },
  dash: {
    get prio(): number {
      return SOUND_RECIPES.dash.prio;
    },
    get max(): number {
      return SOUND_RECIPES.dash.max;
    },
    bus: 'sfx',
    build: (v, _p, at) => {
      const f = hit(v, 'pink', at, 'bandpass', SOUND_RECIPES.dash.build.fHitF, SOUND_RECIPES.dash.build.fHitQ, SOUND_RECIPES.dash.build.fHitA, SOUND_RECIPES.dash.build.fHitD, SOUND_RECIPES.dash.build.fHitDb, SOUND_RECIPES.dash.build.fHitLp);
      const k = v.vary(1, SOUND_RECIPES.dash.build.kVaryFrac);
      f.frequency.setValueAtTime(SOUND_RECIPES.dash.build.setValue * k, at);
      f.frequency.exponentialRampToValueAtTime(SOUND_RECIPES.dash.build.expRampValue * k, at + SOUND_RECIPES.dash.build.expRampEndTime);
      f.frequency.exponentialRampToValueAtTime(SOUND_RECIPES.dash.build.expRampValue2 * k, at + SOUND_RECIPES.dash.build.expRampEndTime2);
      const p0 = v.panner.pan.value;
      v.panner.pan.setValueAtTime(Math.max(-1, p0 - SOUND_RECIPES.dash.build.maxValues), at);
      v.panner.pan.linearRampToValueAtTime(Math.min(1, p0 + SOUND_RECIPES.dash.build.maxValues), at + SOUND_RECIPES.dash.build.linRampEndTime);
    },
  },
  dashDenied: {
    get prio(): number {
      return SOUND_RECIPES.dashDenied.prio;
    },
    get max(): number {
      return SOUND_RECIPES.dashDenied.max;
    },
    bus: 'sfx',
    build: (v, _p, at) => void hit(v, 'pink', at, 'bandpass', v.vary(SOUND_RECIPES.dashDenied.build.varyX, SOUND_RECIPES.dashDenied.build.varyFrac), SOUND_RECIPES.dashDenied.build.hitQ, SOUND_RECIPES.dashDenied.build.hitA, SOUND_RECIPES.dashDenied.build.hitD, SOUND_RECIPES.dashDenied.build.hitDb),
  },
  emberPick: {
    get prio(): number {
      return SOUND_RECIPES.emberPick.prio;
    },
    get max(): number {
      return SOUND_RECIPES.emberPick.max;
    },
    bus: 'sfx',
    build: (v, _p, at) => {
      hit(v, 'white', at, 'bandpass', v.vary(SOUND_RECIPES.emberPick.build.varyX, SOUND_RECIPES.emberPick.build.varyFrac), SOUND_RECIPES.emberPick.build.hitQ, SOUND_RECIPES.emberPick.build.hitA, SOUND_RECIPES.emberPick.build.hitD, SOUND_RECIPES.emberPick.build.hitDb, SOUND_RECIPES.emberPick.build.hitLp);
      const o = tone(v, 'sine', SOUND_RECIPES.emberPick.build.oToneF, at, SOUND_RECIPES.emberPick.build.oToneA, SOUND_RECIPES.emberPick.build.oToneD, SOUND_RECIPES.emberPick.build.oToneDb, v.cents(SOUND_RECIPES.emberPick.build.oCentsC));
      v.sweep(o.frequency, SOUND_RECIPES.emberPick.build.sweepFrom, SOUND_RECIPES.emberPick.build.sweepTo, at, SOUND_RECIPES.emberPick.build.sweepDur);
      for (let k = 0; k < 6; k++) hit(v, 'crackleSparse', at + SOUND_RECIPES.emberPick.build.hitAt * k, 'highpass', SOUND_RECIPES.emberPick.build.hitF, SOUND_RECIPES.emberPick.build.hitQ2, SOUND_RECIPES.emberPick.build.hitA2, SOUND_RECIPES.emberPick.build.hitD2, SOUND_RECIPES.emberPick.build.hitDb2);
    },
  },
  emberOutWater: {
    get prio(): number {
      return SOUND_RECIPES.emberOutWater.prio;
    },
    get max(): number {
      return SOUND_RECIPES.emberOutWater.max;
    },
    bus: 'sfx',
    build: (v, _p, at) => {
      const f = hit(v, 'white', at, 'bandpass', SOUND_RECIPES.emberOutWater.build.fHitF, 1, SOUND_RECIPES.emberOutWater.build.fHitA, SOUND_RECIPES.emberOutWater.build.fHitD, SOUND_RECIPES.emberOutWater.build.fHitDb);
      v.sweep(f.frequency, v.vary(SOUND_RECIPES.emberOutWater.build.varyX, SOUND_RECIPES.emberOutWater.build.varyFrac), SOUND_RECIPES.emberOutWater.build.sweepTo, at, SOUND_RECIPES.emberOutWater.build.sweepDur);
      const o = tone(v, 'sine', SOUND_RECIPES.emberOutWater.build.oToneF, at, SOUND_RECIPES.emberOutWater.build.oToneA, SOUND_RECIPES.emberOutWater.build.oToneD, SOUND_RECIPES.emberOutWater.build.oToneDb);
      v.sweep(o.frequency, SOUND_RECIPES.emberOutWater.build.sweepFrom, SOUND_RECIPES.emberOutWater.build.sweepTo2, at, SOUND_RECIPES.emberOutWater.build.sweepDur2);
    },
  },
  emberOutExpired: {
    get prio(): number {
      return SOUND_RECIPES.emberOutExpired.prio;
    },
    get max(): number {
      return SOUND_RECIPES.emberOutExpired.max;
    },
    bus: 'sfx',
    build: (v, _p, at) => void hit(v, 'pink', at, 'bandpass', v.vary(SOUND_RECIPES.emberOutExpired.build.varyX, SOUND_RECIPES.emberOutExpired.build.varyFrac), 1, SOUND_RECIPES.emberOutExpired.build.hitA, SOUND_RECIPES.emberOutExpired.build.hitD, SOUND_RECIPES.emberOutExpired.build.hitDb),
  },
  emberDrop: {
    get prio(): number {
      return SOUND_RECIPES.emberDrop.prio;
    },
    get max(): number {
      return SOUND_RECIPES.emberDrop.max;
    },
    bus: 'sfx',
    duck: SOUND_RECIPES.emberDrop.duck,
    build: (v, _p, at) => {
      const f = hit(v, 'brown', at, 'lowpass', SOUND_RECIPES.emberDrop.build.fHitF, SOUND_RECIPES.emberDrop.build.fHitQ, SOUND_RECIPES.emberDrop.build.fHitA, SOUND_RECIPES.emberDrop.build.fHitD, SOUND_RECIPES.emberDrop.build.fHitDb);
      f.frequency.setValueAtTime(SOUND_RECIPES.emberDrop.build.setValue, at);
      f.frequency.exponentialRampToValueAtTime(SOUND_RECIPES.emberDrop.build.expRampValue, at + SOUND_RECIPES.emberDrop.build.expRampEndTime);
      f.frequency.exponentialRampToValueAtTime(SOUND_RECIPES.emberDrop.build.expRampValue2, at + SOUND_RECIPES.emberDrop.build.expRampEndTime2);
      const o = tone(v, 'sine', SOUND_RECIPES.emberDrop.build.oToneF, at, SOUND_RECIPES.emberDrop.build.oToneA, SOUND_RECIPES.emberDrop.build.oToneD, SOUND_RECIPES.emberDrop.build.oToneDb, v.cents(SOUND_RECIPES.emberDrop.build.oCentsC));
      v.sweep(o.frequency, SOUND_RECIPES.emberDrop.build.sweepFrom, SOUND_RECIPES.emberDrop.build.sweepTo, at, SOUND_RECIPES.emberDrop.build.sweepDur);
      for (let k = 0; k < 8; k++) hit(v, 'crackleSparse', at + SOUND_RECIPES.emberDrop.build.hitAt * (1 - Math.pow(1 - k / SOUND_RECIPES.emberDrop.build.powX, SOUND_RECIPES.emberDrop.build.powY)), 'highpass', SOUND_RECIPES.emberDrop.build.hitF, SOUND_RECIPES.emberDrop.build.hitQ, SOUND_RECIPES.emberDrop.build.hitA, SOUND_RECIPES.emberDrop.build.hitD, SOUND_RECIPES.emberDrop.build.hitDb);
    },
  },
  firebreak: {
    get prio(): number {
      return SOUND_RECIPES.firebreak.prio;
    },
    get max(): number {
      return SOUND_RECIPES.firebreak.max;
    },
    bus: 'sfx',
    duck: SOUND_RECIPES.firebreak.duck,
    build: (v, _p, at) => {
      // A settled two-note "set" (D4 → A4, bell-soft): the strip is done burning.
      hit(v, 'pink', at, 'bandpass', SOUND_RECIPES.firebreak.build.hitF, SOUND_RECIPES.firebreak.build.hitQ, SOUND_RECIPES.firebreak.build.hitA, SOUND_RECIPES.firebreak.build.hitD, SOUND_RECIPES.firebreak.build.hitDb, SOUND_RECIPES.firebreak.build.hitLp);
      bell(v, D.D5, at + SOUND_RECIPES.firebreak.build.bellAt, SOUND_RECIPES.firebreak.build.bellDb, SOUND_RECIPES.firebreak.build.bellDecay);
      bell(v, D.A4, at + SOUND_RECIPES.firebreak.build.bellAt2, SOUND_RECIPES.firebreak.build.bellDb2, SOUND_RECIPES.firebreak.build.bellDecay2);
    },
  },
  fireStopped: {
    get prio(): number {
      return SOUND_RECIPES.fireStopped.prio;
    },
    get max(): number {
      return SOUND_RECIPES.fireStopped.max;
    },
    bus: 'sfx',
    duck: SOUND_RECIPES.fireStopped.duck,
    build: (v, p, at) => {
      // The fire exhales: a falling filtered roar (gutter), a fizzle, then the resolve (D major, soft).
      const f = hit(v, 'brown', at, 'lowpass', SOUND_RECIPES.fireStopped.build.fHitF, SOUND_RECIPES.fireStopped.build.fHitQ, SOUND_RECIPES.fireStopped.build.fHitA, SOUND_RECIPES.fireStopped.build.fHitD, SOUND_RECIPES.fireStopped.build.fHitDb + (p.db ?? 0));
      v.sweep(f.frequency, SOUND_RECIPES.fireStopped.build.sweepFrom, SOUND_RECIPES.fireStopped.build.sweepTo, at, SOUND_RECIPES.fireStopped.build.sweepDur);
      const s = hit(v, 'white', at + SOUND_RECIPES.fireStopped.build.sHitAt, 'highpass', SOUND_RECIPES.fireStopped.build.sHitF, SOUND_RECIPES.fireStopped.build.sHitQ, SOUND_RECIPES.fireStopped.build.sHitA, SOUND_RECIPES.fireStopped.build.sHitD, SOUND_RECIPES.fireStopped.build.sHitDb + (p.db ?? 0));
      v.sweep(s.frequency, SOUND_RECIPES.fireStopped.build.sweepFrom2, SOUND_RECIPES.fireStopped.build.sweepTo2, at + SOUND_RECIPES.fireStopped.build.sweepAt, SOUND_RECIPES.fireStopped.build.sweepDur2);
      if (p.protected) {
        tone(v, 'triangle', D.D4, at + SOUND_RECIPES.fireStopped.build.toneAt, SOUND_RECIPES.fireStopped.build.toneA, SOUND_RECIPES.fireStopped.build.toneD, SOUND_RECIPES.fireStopped.build.toneDb, v.cents(SOUND_RECIPES.fireStopped.build.centsC), SOUND_RECIPES.fireStopped.build.toneLp);
        tone(v, 'triangle', D.Fs4, at + SOUND_RECIPES.fireStopped.build.toneAt2, SOUND_RECIPES.fireStopped.build.toneA2, SOUND_RECIPES.fireStopped.build.toneD2, SOUND_RECIPES.fireStopped.build.toneDb2, v.cents(SOUND_RECIPES.fireStopped.build.centsC2), SOUND_RECIPES.fireStopped.build.toneLp2);
        bell(v, D.A5, at + SOUND_RECIPES.fireStopped.build.bellAt, SOUND_RECIPES.fireStopped.build.bellDb, SOUND_RECIPES.fireStopped.build.bellDecay);
      }
    },
  },
  emberDenied: {
    get prio(): number {
      return SOUND_RECIPES.emberDenied.prio;
    },
    get max(): number {
      return SOUND_RECIPES.emberDenied.max;
    },
    bus: 'sfx',
    build: (v, _p, at) => void tone(v, 'triangle', D.A3, at, SOUND_RECIPES.emberDenied.build.toneA, SOUND_RECIPES.emberDenied.build.toneD, SOUND_RECIPES.emberDenied.build.toneDb, v.cents(SOUND_RECIPES.emberDenied.build.centsC), SOUND_RECIPES.emberDenied.build.toneLp),
  },
  spotFire: {
    get prio(): number {
      return SOUND_RECIPES.spotFire.prio;
    },
    get max(): number {
      return SOUND_RECIPES.spotFire.max;
    },
    bus: 'sfx',
    build: (v, p, at) => {
      const f = hit(v, 'brown', at, 'lowpass', SOUND_RECIPES.spotFire.build.fHitF, SOUND_RECIPES.spotFire.build.fHitQ, SOUND_RECIPES.spotFire.build.fHitA, SOUND_RECIPES.spotFire.build.fHitD, SOUND_RECIPES.spotFire.build.fHitDb + (p.db ?? 0));
      f.frequency.setValueAtTime(SOUND_RECIPES.spotFire.build.setValue, at);
      f.frequency.exponentialRampToValueAtTime(SOUND_RECIPES.spotFire.build.expRampValue, at + SOUND_RECIPES.spotFire.build.expRampEndTime);
      f.frequency.exponentialRampToValueAtTime(SOUND_RECIPES.spotFire.build.expRampValue2, at + SOUND_RECIPES.spotFire.build.expRampEndTime2);
      for (let k = 0; k < 4; k++) hit(v, 'crackleSparse', at + SOUND_RECIPES.spotFire.build.hitAt * k, 'highpass', SOUND_RECIPES.spotFire.build.hitF, SOUND_RECIPES.spotFire.build.hitQ, SOUND_RECIPES.spotFire.build.hitA, SOUND_RECIPES.spotFire.build.hitD, SOUND_RECIPES.spotFire.build.hitDb + (p.db ?? 0));
    },
  },
  join: {
    get prio(): number {
      return SOUND_RECIPES.join.prio;
    },
    get max(): number {
      return SOUND_RECIPES.join.max;
    },
    bus: 'sfx',
    build: (v, p, at) => {
      const base = JOIN_BASE[Math.max(0, Math.min(5, p.index ?? 0))] ?? D.D5;
      const c = v.cents(SOUND_RECIPES.join.build.cCentsC);
      const o1 = tone(v, 'triangle', base, at, SOUND_RECIPES.join.build.o1ToneA, SOUND_RECIPES.join.build.o1ToneD, SOUND_RECIPES.join.build.o1ToneDb, c, SOUND_RECIPES.join.build.o1ToneLp);
      v.sweep(o1.frequency, base, base * SOUND_RECIPES.join.build.sweepTo, at, SOUND_RECIPES.join.build.sweepDur);
      const o2 = tone(v, 'triangle', base * SOUND_RECIPES.join.build.o2ToneF, at + SOUND_RECIPES.join.build.o2ToneAt, SOUND_RECIPES.join.build.o2ToneA, SOUND_RECIPES.join.build.o2ToneD, SOUND_RECIPES.join.build.o2ToneDb, c, SOUND_RECIPES.join.build.o2ToneLp);
      v.sweep(o2.frequency, base * SOUND_RECIPES.join.build.sweepFrom, base * SOUND_RECIPES.join.build.sweepTo2, at + SOUND_RECIPES.join.build.sweepAt, SOUND_RECIPES.join.build.sweepDur2);
    },
  },
  lineFull: {
    get prio(): number {
      return SOUND_RECIPES.lineFull.prio;
    },
    get max(): number {
      return SOUND_RECIPES.lineFull.max;
    },
    bus: 'sfx',
    build: (v, _p, at) => {
      tone(v, 'triangle', D.D5, at + SOUND_RECIPES.lineFull.build.toneAt, SOUND_RECIPES.lineFull.build.toneA, SOUND_RECIPES.lineFull.build.toneD, SOUND_RECIPES.lineFull.build.toneDb, 0, SOUND_RECIPES.lineFull.build.toneLp);
      tone(v, 'triangle', D.A5, at + SOUND_RECIPES.lineFull.build.toneAt2, SOUND_RECIPES.lineFull.build.toneA2, SOUND_RECIPES.lineFull.build.toneD2, SOUND_RECIPES.lineFull.build.toneDb2, 0, SOUND_RECIPES.lineFull.build.toneLp2);
    },
  },
  // M4 T1: an owlet's call (two falling peeps), the soft "full" peep, and a parent's wingbeats.
  owletChirp: {
    get prio(): number {
      return SOUND_RECIPES.owletChirp.prio;
    },
    get max(): number {
      return SOUND_RECIPES.owletChirp.max;
    },
    bus: 'sfx',
    build: (v, p, at) => {
      const db = SOUND_RECIPES.owletChirp.build.db + (p.db ?? 0);
      // Audit S1: one ±40-cent pitch per call (both peeps move together), so repeats never sound looped.
      const jitter = v.cents(SOUND_RECIPES.owletChirp.build.jitter);
      for (let k = 0; k < 2; k++) {
        const t = at + k * SOUND_RECIPES.owletChirp.build.t;
        const f = D.D6 * SOUND_RECIPES.owletChirp.build.f;
        const o = tone(v, 'sine', f, t, SOUND_RECIPES.owletChirp.build.oToneA, SOUND_RECIPES.owletChirp.build.oToneD, db - k * SOUND_RECIPES.owletChirp.build.oToneDb, jitter + v.cents(SOUND_RECIPES.owletChirp.build.oCentsC));
        v.sweep(o.frequency, f, f * SOUND_RECIPES.owletChirp.build.sweepTo, t, SOUND_RECIPES.owletChirp.build.sweepDur);
      }
    },
  },
  owletFull: {
    get prio(): number {
      return SOUND_RECIPES.owletFull.prio;
    },
    get max(): number {
      return SOUND_RECIPES.owletFull.max;
    },
    bus: 'sfx',
    build: (v, _p, at) => {
      const o = tone(v, 'sine', D.D6, at, SOUND_RECIPES.owletFull.build.oToneA, SOUND_RECIPES.owletFull.build.oToneD, SOUND_RECIPES.owletFull.build.oToneDb, v.cents(SOUND_RECIPES.owletFull.build.oCentsC));
      v.sweep(o.frequency, D.D6, D.A5, at, SOUND_RECIPES.owletFull.build.sweepDur);
    },
  },
  swoop: {
    get prio(): number {
      return SOUND_RECIPES.swoop.prio;
    },
    get max(): number {
      return SOUND_RECIPES.swoop.max;
    },
    bus: 'sfx',
    build: (v, _p, at) => {
      for (let k = 0; k < 3; k++) rustle(v, at + k * SOUND_RECIPES.swoop.build.rustleAt, SOUND_RECIPES.swoop.build.rustleFrom, SOUND_RECIPES.swoop.build.rustleTo, SOUND_RECIPES.swoop.build.rustleDur, SOUND_RECIPES.swoop.build.rustleDb - k * SOUND_RECIPES.swoop.build.rustleDb2);
    },
  },
  plop: {
    get prio(): number {
      return SOUND_RECIPES.plop.prio;
    },
    get max(): number {
      return SOUND_RECIPES.plop.max;
    },
    bus: 'sfx',
    build: (v, _p, at) => {
      const o = tone(v, 'sine', SOUND_RECIPES.plop.build.oToneF, at, SOUND_RECIPES.plop.build.oToneA, SOUND_RECIPES.plop.build.oToneD, SOUND_RECIPES.plop.build.oToneDb, v.cents(SOUND_RECIPES.plop.build.oCentsC));
      v.sweep(o.frequency, SOUND_RECIPES.plop.build.sweepFrom, SOUND_RECIPES.plop.build.sweepTo, at, SOUND_RECIPES.plop.build.sweepDur);
      hit(v, 'white', at, 'bandpass', SOUND_RECIPES.plop.build.hitF, 1, SOUND_RECIPES.plop.build.hitA, SOUND_RECIPES.plop.build.hitD, SOUND_RECIPES.plop.build.hitDb);
    },
  },
  shelterChord: {
    get prio(): number {
      return SOUND_RECIPES.shelterChord.prio;
    },
    get max(): number {
      return SOUND_RECIPES.shelterChord.max;
    },
    bus: 'sfx',
    duck: SOUND_RECIPES.shelterChord.duck,
    build: (v, _p, at) => {
      for (const f of [D.D4, D.Fs4, D.A4, D.E5]) tone(v, 'triangle', f, at, SOUND_RECIPES.shelterChord.build.toneA, SOUND_RECIPES.shelterChord.build.toneD, SOUND_RECIPES.shelterChord.build.toneDb, v.cents(SOUND_RECIPES.shelterChord.build.centsC), SOUND_RECIPES.shelterChord.build.toneLp);
    },
  },
  banked: {
    get prio(): number {
      return SOUND_RECIPES.banked.prio;
    },
    get max(): number {
      return SOUND_RECIPES.banked.max;
    },
    bus: 'sfx',
    duck: SOUND_RECIPES.banked.duck,
    build: (v, p, at) => {
      // The motif: A4 / D5 / F♯5 / A5 at 0 / 110 / 220 / 330 ms (no randomisation beyond ±3 cents).
      bell(v, D.A4, at, SOUND_RECIPES.banked.build.bellDb);
      bell(v, D.D5, at + SOUND_RECIPES.banked.build.bellAt, SOUND_RECIPES.banked.build.bellDb2);
      bell(v, D.Fs5, at + SOUND_RECIPES.banked.build.bellAt2, SOUND_RECIPES.banked.build.bellDb3);
      bell(v, D.A5, at + SOUND_RECIPES.banked.build.bellAt3, SOUND_RECIPES.banked.build.bellDb4, SOUND_RECIPES.banked.build.bellDecay);
      tone(v, 'triangle', D.D4, at + SOUND_RECIPES.banked.build.toneAt, SOUND_RECIPES.banked.build.toneA, SOUND_RECIPES.banked.build.toneD, SOUND_RECIPES.banked.build.toneDb, 0, SOUND_RECIPES.banked.build.toneLp);
      tone(v, 'triangle', D.A4, at + SOUND_RECIPES.banked.build.toneAt2, SOUND_RECIPES.banked.build.toneA2, SOUND_RECIPES.banked.build.toneD2, SOUND_RECIPES.banked.build.toneDb2, 0, SOUND_RECIPES.banked.build.toneLp2);
      if (p.protected) {
        tone(v, 'sine', D.D3, at, SOUND_RECIPES.banked.build.toneA3, SOUND_RECIPES.banked.build.toneD3, SOUND_RECIPES.banked.build.toneDb3);
        bell(v, D.B5, at + SOUND_RECIPES.banked.build.bellAt4, SOUND_RECIPES.banked.build.bellDb5);
      }
    },
  },
  failed: {
    get prio(): number {
      return SOUND_RECIPES.failed.prio;
    },
    get max(): number {
      return SOUND_RECIPES.failed.max;
    },
    bus: 'sfx',
    duck: SOUND_RECIPES.failed.duck,
    build: (v, _p, at) => {
      rustle(v, at, SOUND_RECIPES.failed.build.rustleFrom, SOUND_RECIPES.failed.build.rustleTo, SOUND_RECIPES.failed.build.rustleDur, SOUND_RECIPES.failed.build.rustleDb);
      const o = tone(v, 'sine', SOUND_RECIPES.failed.build.oToneF, at, SOUND_RECIPES.failed.build.oToneA, 1, SOUND_RECIPES.failed.build.oToneDb, 0, SOUND_RECIPES.failed.build.oToneLp);
      o.frequency.setValueAtTime(SOUND_RECIPES.failed.build.setValue, at);
      o.frequency.linearRampToValueAtTime(SOUND_RECIPES.failed.build.linRampValue, at + SOUND_RECIPES.failed.build.linRampEndTime);
    },
  },
  scatter: {
    get prio(): number {
      return SOUND_RECIPES.scatter.prio;
    },
    get max(): number {
      return SOUND_RECIPES.scatter.max;
    },
    bus: 'sfx',
    build: (v, _p, at) => {
      rustle(v, at, SOUND_RECIPES.scatter.build.rustleFrom, SOUND_RECIPES.scatter.build.rustleTo, SOUND_RECIPES.scatter.build.rustleDur, SOUND_RECIPES.scatter.build.rustleDb + (v.rng.next() * SOUND_RECIPES.scatter.build.rustleDb2 - SOUND_RECIPES.scatter.build.rustleDb3));
      footstep(v, 'grass', at + SOUND_RECIPES.scatter.build.footstepAt, SOUND_RECIPES.scatter.build.footstepDb);
      footstep(v, 'grass', at + SOUND_RECIPES.scatter.build.footstepAt2, SOUND_RECIPES.scatter.build.footstepDb2);
    },
  },
  stoneScrape: {
    get prio(): number {
      return SOUND_RECIPES.stoneScrape.prio;
    },
    get max(): number {
      return SOUND_RECIPES.stoneScrape.max;
    },
    bus: 'sfx',
    build: (v, p, at) => {
      // M4 A6: paws on a rock slab: a dry, gritty scrape over a dull knock.
      const db = p.db ?? 0;
      const f = hit(v, 'brown', at, 'bandpass', v.vary(SOUND_RECIPES.stoneScrape.build.fVaryX, SOUND_RECIPES.stoneScrape.build.fVaryFrac), SOUND_RECIPES.stoneScrape.build.fHitQ, SOUND_RECIPES.stoneScrape.build.fHitA, SOUND_RECIPES.stoneScrape.build.fHitD, SOUND_RECIPES.stoneScrape.build.fHitDb + db, SOUND_RECIPES.stoneScrape.build.fHitLp);
      v.sweep(f.frequency, SOUND_RECIPES.stoneScrape.build.sweepFrom, SOUND_RECIPES.stoneScrape.build.sweepTo, at, SOUND_RECIPES.stoneScrape.build.sweepDur);
      tone(v, 'sine', SOUND_RECIPES.stoneScrape.build.toneF, at, SOUND_RECIPES.stoneScrape.build.toneA, SOUND_RECIPES.stoneScrape.build.toneD, SOUND_RECIPES.stoneScrape.build.toneDb + db);
      for (let k = 0; k < 4; k++) hit(v, 'crackleSparse', at + SOUND_RECIPES.stoneScrape.build.hitAt + SOUND_RECIPES.stoneScrape.build.hitAt2 * k, 'highpass', SOUND_RECIPES.stoneScrape.build.hitF, SOUND_RECIPES.stoneScrape.build.hitQ, SOUND_RECIPES.stoneScrape.build.hitA, SOUND_RECIPES.stoneScrape.build.hitD, SOUND_RECIPES.stoneScrape.build.hitDb + db);
    },
  },
  smoulderHiss: {
    get prio(): number {
      return SOUND_RECIPES.smoulderHiss.prio;
    },
    get max(): number {
      return SOUND_RECIPES.smoulderHiss.max;
    },
    bus: 'sfx',
    build: (v, p, at) => {
      // M4 A8: a low, breathy hiss of warm ash with a few late ticks.
      const db = p.db ?? 0;
      const f = hit(v, 'pink', at, 'highpass', SOUND_RECIPES.smoulderHiss.build.fHitF, SOUND_RECIPES.smoulderHiss.build.fHitQ, SOUND_RECIPES.smoulderHiss.build.fHitA, SOUND_RECIPES.smoulderHiss.build.fHitD, SOUND_RECIPES.smoulderHiss.build.fHitDb + db, SOUND_RECIPES.smoulderHiss.build.fHitLp);
      v.sweep(f.frequency, SOUND_RECIPES.smoulderHiss.build.sweepFrom, SOUND_RECIPES.smoulderHiss.build.sweepTo, at, SOUND_RECIPES.smoulderHiss.build.sweepDur);
      for (let k = 0; k < 5; k++) hit(v, 'crackleSparse', at + SOUND_RECIPES.smoulderHiss.build.hitAt + SOUND_RECIPES.smoulderHiss.build.hitAt2 * k, 'highpass', SOUND_RECIPES.smoulderHiss.build.hitF, SOUND_RECIPES.smoulderHiss.build.hitQ, SOUND_RECIPES.smoulderHiss.build.hitA, SOUND_RECIPES.smoulderHiss.build.hitD, SOUND_RECIPES.smoulderHiss.build.hitDb + db);
    },
  },
  heartbeat: {
    get prio(): number {
      return SOUND_RECIPES.heartbeat.prio;
    },
    get max(): number {
      return SOUND_RECIPES.heartbeat.max;
    },
    bus: 'sfx',
    build: (v, _p, at) => {
      const lub = tone(v, 'sine', SOUND_RECIPES.heartbeat.build.lubToneF, at, SOUND_RECIPES.heartbeat.build.lubToneA, SOUND_RECIPES.heartbeat.build.lubToneD, SOUND_RECIPES.heartbeat.build.lubToneDb);
      v.sweep(lub.frequency, SOUND_RECIPES.heartbeat.build.sweepFrom, SOUND_RECIPES.heartbeat.build.sweepTo, at, SOUND_RECIPES.heartbeat.build.sweepDur);
      hit(v, 'brown', at, 'lowpass', SOUND_RECIPES.heartbeat.build.hitF, SOUND_RECIPES.heartbeat.build.hitQ, SOUND_RECIPES.heartbeat.build.hitA, SOUND_RECIPES.heartbeat.build.hitD, SOUND_RECIPES.heartbeat.build.hitDb);
      const dub = tone(v, 'sine', SOUND_RECIPES.heartbeat.build.dubToneF, at + SOUND_RECIPES.heartbeat.build.dubToneAt, SOUND_RECIPES.heartbeat.build.dubToneA, SOUND_RECIPES.heartbeat.build.dubToneD, SOUND_RECIPES.heartbeat.build.dubToneDb);
      v.sweep(dub.frequency, SOUND_RECIPES.heartbeat.build.sweepFrom2, SOUND_RECIPES.heartbeat.build.sweepTo2, at + SOUND_RECIPES.heartbeat.build.sweepAt, SOUND_RECIPES.heartbeat.build.sweepDur2);
    },
  },
  closeCall: {
    get prio(): number {
      return SOUND_RECIPES.closeCall.prio;
    },
    get max(): number {
      return SOUND_RECIPES.closeCall.max;
    },
    bus: 'sfx',
    build: (v, _p, at) => {
      rustle(v, at, SOUND_RECIPES.closeCall.build.rustleFrom, SOUND_RECIPES.closeCall.build.rustleTo, SOUND_RECIPES.closeCall.build.rustleDur, SOUND_RECIPES.closeCall.build.rustleDb);
      bell(v, D.A5, at + SOUND_RECIPES.closeCall.build.bellAt, SOUND_RECIPES.closeCall.build.bellDb, SOUND_RECIPES.closeCall.build.bellDecay);
    },
  },
  runOver: {
    get prio(): number {
      return SOUND_RECIPES.runOver.prio;
    },
    get max(): number {
      return SOUND_RECIPES.runOver.max;
    },
    bus: 'sfx',
    build: (v, _p, at) => {
      tone(v, 'sine', D.D3, at, SOUND_RECIPES.runOver.build.toneA, SOUND_RECIPES.runOver.build.toneD, SOUND_RECIPES.runOver.build.toneDb, 0, SOUND_RECIPES.runOver.build.toneLp);
      tone(v, 'sine', D.A3, at, SOUND_RECIPES.runOver.build.toneA2, SOUND_RECIPES.runOver.build.toneD2, SOUND_RECIPES.runOver.build.toneDb2, 0, SOUND_RECIPES.runOver.build.toneLp2);
    },
  },
  objective: {
    get prio(): number {
      return SOUND_RECIPES.objective.prio;
    },
    get max(): number {
      return SOUND_RECIPES.objective.max;
    },
    bus: 'sfx',
    duck: SOUND_RECIPES.objective.duck,
    build: (v, _p, at) => {
      bell(v, D.D5, at, SOUND_RECIPES.objective.build.bellDb, SOUND_RECIPES.objective.build.bellDecay);
      bell(v, D.A5, at + SOUND_RECIPES.objective.build.bellAt, SOUND_RECIPES.objective.build.bellDb2, SOUND_RECIPES.objective.build.bellDecay2);
    },
  },
  uiHover: {
    get prio(): number {
      return SOUND_RECIPES.uiHover.prio;
    },
    get max(): number {
      return SOUND_RECIPES.uiHover.max;
    },
    bus: 'ui',
    build: (v, _p, at) => void tone(v, 'triangle', SOUND_RECIPES.uiHover.build.toneF, at, SOUND_RECIPES.uiHover.build.toneA, SOUND_RECIPES.uiHover.build.toneD, SOUND_RECIPES.uiHover.build.toneDb, v.cents(SOUND_RECIPES.uiHover.build.centsC), SOUND_RECIPES.uiHover.build.toneLp),
  },
  uiClick: {
    get prio(): number {
      return SOUND_RECIPES.uiClick.prio;
    },
    get max(): number {
      return SOUND_RECIPES.uiClick.max;
    },
    bus: 'ui',
    build: (v, _p, at) => {
      tone(v, 'triangle', SOUND_RECIPES.uiClick.build.toneF, at, SOUND_RECIPES.uiClick.build.toneA, SOUND_RECIPES.uiClick.build.toneD, SOUND_RECIPES.uiClick.build.toneDb, v.cents(SOUND_RECIPES.uiClick.build.centsC));
      hit(v, 'white', at, 'bandpass', SOUND_RECIPES.uiClick.build.hitF, 1, SOUND_RECIPES.uiClick.build.hitA, SOUND_RECIPES.uiClick.build.hitD, SOUND_RECIPES.uiClick.build.hitDb);
    },
  },
  uiToggleOn: {
    get prio(): number {
      return SOUND_RECIPES.uiToggleOn.prio;
    },
    get max(): number {
      return SOUND_RECIPES.uiToggleOn.max;
    },
    bus: 'ui',
    build: (v, _p, at) => {
      tone(v, 'triangle', D.A4, at, SOUND_RECIPES.uiToggleOn.build.toneA, SOUND_RECIPES.uiToggleOn.build.toneD, SOUND_RECIPES.uiToggleOn.build.toneDb);
      tone(v, 'triangle', D.D5, at + SOUND_RECIPES.uiToggleOn.build.toneAt, SOUND_RECIPES.uiToggleOn.build.toneA2, SOUND_RECIPES.uiToggleOn.build.toneD2, SOUND_RECIPES.uiToggleOn.build.toneDb2);
    },
  },
  uiToggleOff: {
    get prio(): number {
      return SOUND_RECIPES.uiToggleOff.prio;
    },
    get max(): number {
      return SOUND_RECIPES.uiToggleOff.max;
    },
    bus: 'ui',
    build: (v, _p, at) => {
      tone(v, 'triangle', D.D5, at, SOUND_RECIPES.uiToggleOff.build.toneA, SOUND_RECIPES.uiToggleOff.build.toneD, SOUND_RECIPES.uiToggleOff.build.toneDb);
      tone(v, 'triangle', D.A4, at + SOUND_RECIPES.uiToggleOff.build.toneAt, SOUND_RECIPES.uiToggleOff.build.toneA2, SOUND_RECIPES.uiToggleOff.build.toneD2, SOUND_RECIPES.uiToggleOff.build.toneDb2);
    },
  },
  uiSlider: {
    get prio(): number {
      return SOUND_RECIPES.uiSlider.prio;
    },
    get max(): number {
      return SOUND_RECIPES.uiSlider.max;
    },
    bus: 'ui',
    build: (v, p, at) => void tone(v, 'triangle', SOUND_RECIPES.uiSlider.build.toneF * Math.pow(SOUND_RECIPES.uiSlider.build.powX, Math.max(0, Math.min(SOUND_RECIPES.uiSlider.build.minValues, p.i ?? SOUND_RECIPES.uiSlider.build.minValues2)) / SOUND_RECIPES.uiSlider.build.minValues), at, SOUND_RECIPES.uiSlider.build.toneA, SOUND_RECIPES.uiSlider.build.toneD, SOUND_RECIPES.uiSlider.build.toneDb),
  },
  uiPause: {
    get prio(): number {
      return SOUND_RECIPES.uiPause.prio;
    },
    get max(): number {
      return SOUND_RECIPES.uiPause.max;
    },
    bus: 'ui',
    build: (v, _p, at) => void hit(v, 'brown', at, 'lowpass', SOUND_RECIPES.uiPause.build.hitF, SOUND_RECIPES.uiPause.build.hitQ, SOUND_RECIPES.uiPause.build.hitA, SOUND_RECIPES.uiPause.build.hitD, SOUND_RECIPES.uiPause.build.hitDb),
  },
};

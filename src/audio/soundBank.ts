import type { Surface } from '../game/feel';
import { dbToGain, type NoiseKind, type VoiceGraph } from './synth';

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

export type Bus = 'sfx' | 'ui';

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
function hit(v: VoiceGraph, kind: NoiseKind, at: number, type: BiquadFilterType, f: number, q: number, a: number, d: number, db: number, lp = 6000): BiquadFilterNode {
  const g = v.gain(0);
  const l = v.filter('lowpass', lp, 0.7, g);
  const flt = v.filter(type, f, q, l);
  v.noise(kind, flt, at, a + d);
  v.env(g, at, a, d, dbToGain(db));
  return flt;
}

/** Oscillator → enveloped gain (optionally through a lowpass). */
function tone(v: VoiceGraph, type: OscillatorType, f: number, at: number, a: number, d: number, db: number, cents = 0, lp = 0): OscillatorNode {
  const g = v.gain(0);
  const to = lp > 0 ? v.filter('lowpass', lp, 0.7, g) : g;
  const o = v.osc(type, f, to, at, a + d, cents);
  v.env(g, at, a, d, dbToGain(db));
  return o;
}

/** Bell (D.8): partials 1/2/3/4.2 at 0/−10/−20/−30 dB with shorter decays up the series. */
function bell(v: VoiceGraph, f: number, at: number, db: number, decay = 2.4): void {
  const lp = v.filter('lowpass', 5000, 0.7, v.out);
  const ratios = [1, 2, 3, 4.2] as const;
  const rel = [0, -10, -20, -30] as const;
  const dec = [decay, decay * 0.58, decay * 0.29, decay * 0.15] as const;
  const c = v.cents(3);
  for (let k = 0; k < 4; k++) {
    const g = v.gain(0, lp);
    v.osc('sine', f * (ratios[k] ?? 1), g, at, (dec[k] ?? 1) + 0.004, c);
    v.env(g, at, 0.004, dec[k] ?? 1, dbToGain(db + (rel[k] ?? 0)));
  }
}

function footstep(v: VoiceGraph, s: Surface, at: number, db: number): void {
  if (s === 'water') {
    const f = hit(v, 'white', at, 'bandpass', 1600, 1.5, 0.005, 0.16, db - 1);
    v.sweep(f.frequency, v.vary(1600, 0.1), 700, at, 0.12);
    const o = tone(v, 'sine', 500, at, 0.003, 0.05, db - 9, v.cents(200));
    v.sweep(o.frequency, 500, 900, at, 0.05);
    return;
  }
  const ash = s === 'ash';
  const lvl = db + (v.rng.next() * 4 - 2);
  for (let paw = 0; paw < 2; paw++) {
    const t = at + paw * 0.022;
    const l = lvl - paw * 4;
    hit(v, 'white', t, 'bandpass', v.vary(ash ? 2200 : 1100, ash ? 0.2 : 0.15), ash ? 2 : 1.2, ash ? 0.001 : 0.002, ash ? 0.055 : 0.045, l, ash ? 4500 : 3000);
    tone(v, 'sine', ash ? 90 : 140, t, 0.002, ash ? 0.03 : 0.025, l - (ash ? 6 : 8));
  }
  if (ash && v.rng.chance(0.2)) hit(v, 'crackleSparse', at + 0.03, 'highpass', 300, 0.5, 0.002, 0.08, lvl - 8);
}

/** S2: deer hoof — a short hard click with a brushed-grass tail. */
function hoof(v: VoiceGraph, s: Surface, at: number, db: number): void {
  if (s === 'water') return footstep(v, 'water', at, db + 2);
  const lvl = db + (v.rng.next() * 3 - 1.5);
  hit(v, 'white', at, 'bandpass', v.vary(s === 'ash' ? 3200 : 2600, 0.12), 3, 0.001, 0.018, lvl, 7000);
  tone(v, 'triangle', v.vary(520, 0.08), at, 0.001, 0.02, lvl - 9);
  hit(v, 'pink', at + 0.012, 'bandpass', v.vary(1400, 0.2), 0.9, 0.01, 0.09, lvl - 7, 3500);
}

/** S2: rabbit — a soft low thump, almost felt rather than heard. */
function thump(v: VoiceGraph, s: Surface, at: number, db: number): void {
  if (s === 'water') return footstep(v, 'water', at, db);
  const lvl = db + (v.rng.next() * 3 - 1.5);
  const o = tone(v, 'sine', v.vary(105, 0.1), at, 0.003, 0.06, lvl, 0, 400);
  v.sweep(o.frequency, 120, 70, at, 0.05);
  hit(v, 'pink', at, 'lowpass', 700, 0.7, 0.003, 0.04, lvl - 10, 900);
}

function rustle(v: VoiceGraph, at: number, from: number, to: number, dur: number, db: number): void {
  const f = hit(v, 'pink', at, 'bandpass', from, 1, 0.03, dur, db);
  v.sweep(f.frequency, v.vary(from, 0.1), to, at, dur * 0.85);
}

export const SOUNDS: Record<SoundId, SoundDef> = {
  step: {
    prio: 2,
    max: 2,
    bus: 'sfx',
    build: (v, p, at) => footstep(v, p.surface ?? 'grass', at, -32 + (p.surface === 'water' ? 3 : p.surface === 'ash' ? 1 : 0) + (p.front ? -2 : 0) + (p.db ?? 0)),
  },
  stepHoof: {
    // Prio 0: a follower's foley never steals the fox's own footsteps.
    prio: 0,
    max: 3,
    bus: 'sfx',
    build: (v, p, at) => hoof(v, p.surface ?? 'grass', at, -34 + (p.db ?? 0)),
  },
  stepThump: {
    // Prio 0: a follower's foley never steals the fox's own footsteps.
    prio: 0,
    max: 3,
    bus: 'sfx',
    build: (v, p, at) => thump(v, p.surface ?? 'grass', at, -32 + (p.db ?? 0)),
  },
  trample: {
    // Prio 0: a follower's foley never steals the fox's own footsteps.
    prio: 0,
    max: 2,
    bus: 'sfx',
    build: (v, p, at) => {
      rustle(v, at, 900, 2600, 0.28, -30 + (p.db ?? 0));
      hit(v, 'crackleSparse', at + 0.05, 'highpass', 1800, 0.6, 0.004, 0.12, -40 + (p.db ?? 0));
    },
  },
  jump: {
    prio: 3,
    max: 2,
    bus: 'sfx',
    build: (v, p, at) => {
      const f = hit(v, 'pink', at, 'bandpass', 800, 1.5, 0.006, 0.11, -30, 4000);
      v.sweep(f.frequency, v.vary(800, 0.1), 1400, at, 0.09);
      if (p.surface !== 'water') footstep(v, p.surface ?? 'grass', at, -30);
      else footstep(v, 'water', at, -30);
    },
  },
  land: {
    prio: 2,
    max: 2,
    bus: 'sfx',
    build: (v, p, at) => {
      const i = p.i ?? 0.3;
      const base = -29 + 3 * i;
      footstep(v, p.surface ?? 'grass', at, base);
      const o = tone(v, 'sine', 110, at, 0.002, 0.09 + 0.03 * i, base - 3, v.cents(80), 400);
      v.sweep(o.frequency, 110, 60, at, 0.08);
    },
  },
  landHard: {
    prio: 3,
    max: 1,
    bus: 'sfx',
    build: (v, p, at) => {
      const o = tone(v, 'sine', 90, at, 0.003, 0.22, -22, v.cents(60), 2500);
      v.sweep(o.frequency, 90, 45, at, 0.14);
      hit(v, 'brown', at, 'lowpass', 500, 0.7, 0.003, 0.2, -26, 2500);
      footstep(v, p.surface ?? 'grass', at, -26);
      if (p.surface === 'ash') for (let k = 0; k < 4; k++) hit(v, 'crackleSparse', at + 0.05 + k * 0.05, 'highpass', 300, 0.5, 0.002, 0.06, -32);
      else hit(v, 'pink', at + 0.02, 'bandpass', 2400, 1, 0.01, 0.18, -36);
    },
  },
  landWater: {
    prio: 3,
    max: 1,
    bus: 'sfx',
    build: (v, _p, at) => {
      const f = hit(v, 'white', at, 'bandpass', 1200, 1.2, 0.004, 0.3, -23, 3500);
      v.sweep(f.frequency, v.vary(1200, 0.15), 500, at, 0.25);
      for (let k = 0; k < 3; k++) {
        const t = at + 0.03 * (k + 1);
        const o = tone(v, 'sine', 450 + 150 * k, t, 0.003, 0.04, -33);
        v.sweep(o.frequency, 450 + 150 * k, 900, t, 0.04);
      }
    },
  },
  landClean: {
    prio: 3,
    max: 1,
    bus: 'sfx',
    build: (v, _p, at) => {
      const f = hit(v, 'pink', at, 'bandpass', 2000, 1, 0.01, 0.26, -30, 4000);
      v.sweep(f.frequency, 2000, 900, at, 0.2);
      tone(v, 'triangle', D.D5, at, 0.005, 0.26, -48, v.cents(5));
    },
  },
  dash: {
    prio: 3,
    max: 1,
    bus: 'sfx',
    build: (v, _p, at) => {
      const f = hit(v, 'pink', at, 'bandpass', 400, 1.2, 0.04, 0.28, -24, 5000);
      const k = v.vary(1, 0.08);
      f.frequency.setValueAtTime(400 * k, at);
      f.frequency.exponentialRampToValueAtTime(1800 * k, at + 0.12);
      f.frequency.exponentialRampToValueAtTime(900 * k, at + 0.32);
      const p0 = v.panner.pan.value;
      v.panner.pan.setValueAtTime(Math.max(-1, p0 - 0.3), at);
      v.panner.pan.linearRampToValueAtTime(Math.min(1, p0 + 0.3), at + 0.3);
    },
  },
  dashDenied: { prio: 2, max: 1, bus: 'sfx', build: (v, _p, at) => void hit(v, 'pink', at, 'bandpass', v.vary(700, 0.1), 1.2, 0.008, 0.14, -34) },
  emberPick: {
    prio: 4,
    max: 1,
    bus: 'sfx',
    build: (v, _p, at) => {
      hit(v, 'white', at, 'bandpass', v.vary(3200, 0.1), 0.9, 0.005, 0.35, -26, 6000);
      const o = tone(v, 'sine', 320, at, 0.002, 0.06, -30, v.cents(50));
      v.sweep(o.frequency, 320, 480, at, 0.06);
      for (let k = 0; k < 6; k++) hit(v, 'crackleSparse', at + 0.04 * k, 'highpass', 600, 0.5, 0.002, 0.05, -34);
    },
  },
  emberOutWater: {
    prio: 3,
    max: 1,
    bus: 'sfx',
    build: (v, _p, at) => {
      const f = hit(v, 'white', at, 'bandpass', 4000, 1, 0.003, 0.32, -28);
      v.sweep(f.frequency, v.vary(4000, 0.1), 1500, at, 0.3);
      const o = tone(v, 'sine', 300, at, 0.003, 0.08, -32);
      v.sweep(o.frequency, 300, 180, at, 0.08);
    },
  },
  emberOutExpired: { prio: 2, max: 1, bus: 'sfx', build: (v, _p, at) => void hit(v, 'pink', at, 'bandpass', v.vary(900, 0.1), 1, 0.01, 0.2, -34) },
  emberDrop: {
    prio: 4,
    max: 2,
    bus: 'sfx',
    duck: [-3, 0.02, 0.2, 0.5],
    build: (v, _p, at) => {
      const f = hit(v, 'brown', at, 'lowpass', 300, 0.9, 0.015, 0.6, -20);
      f.frequency.setValueAtTime(300, at);
      f.frequency.exponentialRampToValueAtTime(1200, at + 0.12);
      f.frequency.exponentialRampToValueAtTime(400, at + 0.6);
      const o = tone(v, 'sine', 70, at, 0.015, 0.25, -22, v.cents(60));
      v.sweep(o.frequency, 70, 45, at, 0.25);
      for (let k = 0; k < 8; k++) hit(v, 'crackleSparse', at + 0.6 * (1 - Math.pow(1 - k / 8, 1.6)), 'highpass', 400, 0.5, 0.002, 0.06, -30);
    },
  },
  firebreak: {
    prio: 4,
    max: 1,
    bus: 'sfx',
    duck: [-3, 0.06, 0.5, 0.8],
    build: (v, _p, at) => {
      // A settled two-note "set" (D4 → A4, bell-soft): the strip is done burning.
      hit(v, 'pink', at, 'bandpass', 600, 0.9, 0.08, 0.5, -36, 2000);
      bell(v, D.D5, at + 0.05, -30, 1.4);
      bell(v, D.A4, at + 0.2, -30, 1.8);
    },
  },
  fireStopped: {
    prio: 5,
    max: 1,
    bus: 'sfx',
    duck: [-6, 0.1, 1.0, 1.4],
    build: (v, p, at) => {
      // The fire exhales: a falling filtered roar (gutter), a fizzle, then the resolve (D major, soft).
      const f = hit(v, 'brown', at, 'lowpass', 900, 0.8, 0.05, 1.4, -24 + (p.db ?? 0));
      v.sweep(f.frequency, 900, 140, at, 1.2);
      const s = hit(v, 'white', at + 0.15, 'highpass', 3000, 0.6, 0.02, 0.7, -36 + (p.db ?? 0));
      v.sweep(s.frequency, 3000, 6000, at + 0.15, 0.6);
      if (p.protected) {
        tone(v, 'triangle', D.D4, at + 0.6, 0.3, 2.4, -32, v.cents(4), 1500);
        tone(v, 'triangle', D.Fs4, at + 0.6, 0.3, 2.4, -34, v.cents(4), 1500);
        bell(v, D.A5, at + 0.75, -30, 2.2);
      }
    },
  },
  emberDenied: { prio: 2, max: 1, bus: 'sfx', build: (v, _p, at) => void tone(v, 'triangle', D.A3, at, 0.003, 0.12, -34, v.cents(20), 800) },
  spotFire: {
    prio: 3,
    max: 2,
    bus: 'sfx',
    build: (v, p, at) => {
      const f = hit(v, 'brown', at, 'lowpass', 250, 0.9, 0.02, 0.45, -26 + (p.db ?? 0));
      f.frequency.setValueAtTime(250, at);
      f.frequency.exponentialRampToValueAtTime(700, at + 0.15);
      f.frequency.exponentialRampToValueAtTime(300, at + 0.4);
      for (let k = 0; k < 4; k++) hit(v, 'crackleSparse', at + 0.08 * k, 'highpass', 400, 0.5, 0.002, 0.06, -32 + (p.db ?? 0));
    },
  },
  join: {
    prio: 4,
    max: 2,
    bus: 'sfx',
    build: (v, p, at) => {
      const base = JOIN_BASE[Math.max(0, Math.min(5, p.index ?? 0))] ?? D.D5;
      const c = v.cents(15);
      const o1 = tone(v, 'triangle', base, at, 0.004, 0.09, -28, c, 3000);
      v.sweep(o1.frequency, base, base * 1.5, at, 0.06);
      const o2 = tone(v, 'triangle', base * 1.26, at + 0.07, 0.004, 0.09, -28, c, 3000);
      v.sweep(o2.frequency, base * 1.26, base * 1.68, at + 0.07, 0.06);
    },
  },
  lineFull: {
    prio: 3,
    max: 1,
    bus: 'sfx',
    build: (v, _p, at) => {
      tone(v, 'triangle', D.D5, at + 0.2, 0.01, 0.5, -35, 0, 2500);
      tone(v, 'triangle', D.A5, at + 0.2, 0.01, 0.5, -35, 0, 2500);
    },
  },
  // M4 T1: an owlet's call (two falling peeps), the soft "full" peep, and a parent's wingbeats.
  owletChirp: {
    prio: 3,
    max: 2,
    bus: 'sfx',
    build: (v, p, at) => {
      const db = -30 + (p.db ?? 0);
      // Audit S1: one ±40-cent pitch per call (both peeps move together), so repeats never sound looped.
      const jitter = v.cents(40);
      for (let k = 0; k < 2; k++) {
        const t = at + k * 0.16;
        const f = D.D6 * 1.5;
        const o = tone(v, 'sine', f, t, 0.006, 0.08, db - k * 3, jitter + v.cents(5));
        v.sweep(o.frequency, f, f * 0.78, t, 0.08);
      }
    },
  },
  owletFull: {
    prio: 2,
    max: 1,
    bus: 'sfx',
    build: (v, _p, at) => {
      const o = tone(v, 'sine', D.D6, at, 0.006, 0.1, -36, v.cents(10));
      v.sweep(o.frequency, D.D6, D.A5, at, 0.1);
    },
  },
  swoop: {
    prio: 3,
    max: 1,
    bus: 'sfx',
    build: (v, _p, at) => {
      for (let k = 0; k < 3; k++) rustle(v, at + k * 0.22, 500, 260, 0.18, -34 - k * 2);
    },
  },
  plop: {
    prio: 4,
    max: 4,
    bus: 'sfx',
    build: (v, _p, at) => {
      const o = tone(v, 'sine', 380, at, 0.002, 0.09, -28, v.cents(150));
      v.sweep(o.frequency, 380, 1050, at, 0.045);
      hit(v, 'white', at, 'bandpass', 1200, 1, 0.002, 0.06, -34);
    },
  },
  shelterChord: {
    prio: 4,
    max: 1,
    bus: 'sfx',
    duck: [-4, 0.08, 0.8, 0.9],
    build: (v, _p, at) => {
      for (const f of [D.D4, D.Fs4, D.A4, D.E5]) tone(v, 'triangle', f, at, 0.18, 2.2, -30, v.cents(4), 1800);
    },
  },
  banked: {
    prio: 5,
    max: 1,
    bus: 'sfx',
    duck: [-6, 0.06, 1.2, 1.2],
    build: (v, p, at) => {
      // The motif: A4 / D5 / F♯5 / A5 at 0 / 110 / 220 / 330 ms (no randomisation beyond ±3 cents).
      bell(v, D.A4, at, -18);
      bell(v, D.D5, at + 0.11, -18);
      bell(v, D.Fs5, at + 0.22, -18);
      bell(v, D.A5, at + 0.33, -16, 3);
      tone(v, 'triangle', D.D4, at + 0.33, 0.25, 2.6, -32, 0, 1200);
      tone(v, 'triangle', D.A4, at + 0.33, 0.25, 2.6, -32, 0, 1200);
      if (p.protected) {
        tone(v, 'sine', D.D3, at, 0.2, 1.8, -28);
        bell(v, D.B5, at + 0.45, -24);
      }
    },
  },
  failed: {
    prio: 4,
    max: 1,
    bus: 'sfx',
    duck: [-3, 0.1, 0.6, 0.9],
    build: (v, _p, at) => {
      rustle(v, at, 2200, 600, 0.8, -28);
      const o = tone(v, 'sine', 110, at, 0.12, 1, -34, 0, 400);
      o.frequency.setValueAtTime(110, at);
      o.frequency.linearRampToValueAtTime(98, at + 0.9);
    },
  },
  scatter: {
    prio: 3,
    max: 3,
    bus: 'sfx',
    build: (v, _p, at) => {
      rustle(v, at, 2400, 900, 0.35, -32 + (v.rng.next() * 4 - 2));
      footstep(v, 'grass', at + 0.1, -40);
      footstep(v, 'grass', at + 0.19, -40);
    },
  },
  stoneScrape: {
    prio: 3,
    max: 2,
    bus: 'sfx',
    build: (v, p, at) => {
      // M4 A6: paws on a rock slab: a dry, gritty scrape over a dull knock.
      const db = p.db ?? 0;
      const f = hit(v, 'brown', at, 'bandpass', v.vary(1800, 0.15), 2.5, 0.01, 0.22, -30 + db, 5000);
      v.sweep(f.frequency, 1800, 900, at, 0.2);
      tone(v, 'sine', 120, at, 0.002, 0.05, -34 + db);
      for (let k = 0; k < 4; k++) hit(v, 'crackleSparse', at + 0.03 + 0.04 * k, 'highpass', 2500, 0.6, 0.002, 0.03, -38 + db);
    },
  },
  smoulderHiss: {
    prio: 2,
    max: 1,
    bus: 'sfx',
    build: (v, p, at) => {
      // M4 A8: a low, breathy hiss of warm ash with a few late ticks.
      const db = p.db ?? 0;
      const f = hit(v, 'pink', at, 'highpass', 3200, 0.7, 0.25, 1.1, -38 + db, 9000);
      v.sweep(f.frequency, 3200, 2200, at, 1.1);
      for (let k = 0; k < 5; k++) hit(v, 'crackleSparse', at + 0.2 + 0.18 * k, 'highpass', 900, 0.5, 0.002, 0.05, -40 + db);
    },
  },
  heartbeat: {
    prio: 5,
    max: 2,
    bus: 'sfx',
    build: (v, _p, at) => {
      const lub = tone(v, 'sine', 62, at, 0.004, 0.12, -20);
      v.sweep(lub.frequency, 62, 45, at, 0.08);
      hit(v, 'brown', at, 'lowpass', 150, 0.7, 0.004, 0.1, -30);
      const dub = tone(v, 'sine', 55, at + 0.18, 0.004, 0.1, -24);
      v.sweep(dub.frequency, 55, 42, at + 0.18, 0.08);
    },
  },
  closeCall: {
    prio: 3,
    max: 1,
    bus: 'sfx',
    build: (v, _p, at) => {
      rustle(v, at, 900, 500, 0.7, -28);
      bell(v, D.A5, at + 0.2, -38, 1.6);
    },
  },
  runOver: {
    prio: 5,
    max: 1,
    bus: 'sfx',
    build: (v, _p, at) => {
      tone(v, 'sine', D.D3, at, 0.4, 3, -26, 0, 600);
      tone(v, 'sine', D.A3, at, 0.4, 3, -28, 0, 600);
    },
  },
  objective: {
    prio: 4,
    max: 1,
    bus: 'sfx',
    duck: [-3, 0.06, 0.6, 0.8],
    build: (v, _p, at) => {
      bell(v, D.D5, at, -24, 1.8);
      bell(v, D.A5, at + 0.08, -24, 1.8);
    },
  },
  uiHover: { prio: 1, max: 2, bus: 'ui', build: (v, _p, at) => void tone(v, 'triangle', 900, at, 0.002, 0.025, -38, v.cents(30), 2000) },
  uiClick: {
    prio: 1,
    max: 2,
    bus: 'ui',
    build: (v, _p, at) => {
      tone(v, 'triangle', 520, at, 0.002, 0.06, -30, v.cents(20));
      hit(v, 'white', at, 'bandpass', 2000, 1, 0.001, 0.004, -40);
    },
  },
  uiToggleOn: {
    prio: 1,
    max: 2,
    bus: 'ui',
    build: (v, _p, at) => {
      tone(v, 'triangle', D.A4, at, 0.002, 0.08, -32);
      tone(v, 'triangle', D.D5, at + 0.05, 0.002, 0.08, -32);
    },
  },
  uiToggleOff: {
    prio: 1,
    max: 2,
    bus: 'ui',
    build: (v, _p, at) => {
      tone(v, 'triangle', D.D5, at, 0.002, 0.08, -32);
      tone(v, 'triangle', D.A4, at + 0.05, 0.002, 0.08, -32);
    },
  },
  uiSlider: { prio: 1, max: 2, bus: 'ui', build: (v, p, at) => void tone(v, 'triangle', 392 * Math.pow(2, Math.max(0, Math.min(100, p.i ?? 50)) / 100), at, 0.002, 0.04, -36) },
  uiPause: { prio: 1, max: 2, bus: 'ui', build: (v, _p, at) => void hit(v, 'brown', at, 'lowpass', 600, 0.7, 0.03, 0.18, -34) },
};

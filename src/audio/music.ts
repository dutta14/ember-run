import { HARMONY, MUSIC, MUSIC_VOICES } from '../config/sound/music';
import { createRng, type Rng } from '../kernel/rng';
import { dbToGain, fdnReverb, type NoiseBank, VoiceGraph } from './synth';

/**
 * M3.5 music bed (design spec I): a tempo-free, generative D Lydian pad with sparse pentatonic
 * bells and an FDN reverb. Events are placed by a seeded RNG and scheduled ahead on the
 * AudioContext clock (`update(now)` once per frame), never with timers. Every note is a
 * self-terminating voice (its release and stop are scheduled when it's created), so nothing
 * leaks when the scheduler stops, and at most MUSIC.MAX_VOICES are ever alive.
 */

const midiHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

export type ChordName = 'Dmaj9' | 'E/D' | 'Aadd9' | 'F#m7/D' | 'Bm9' | 'Gmaj7/D';

interface ChordDef {
  readonly name: ChordName;
  readonly weight: number;
  /** MIDI notes, D2–A4, no thirds below D3. */
  readonly notes: readonly number[];
  /** C♯5 is allowed in the bells over this chord. */
  readonly cs5: boolean;
}

const DMAJ9_FALLBACK: ChordDef = { name: 'Dmaj9', weight: 1, notes: MUSIC_VOICES.DMAJ9_FALLBACK.notes, cs5: true };
const IONIAN: ChordName = 'Gmaj7/D';

interface MusicVoice {
  kind: 'pad' | 'bell';
  start: number;
  end: number;
  graph: VoiceGraph;
}

export interface MusicState {
  /** Voices alive or scheduled (≤ MUSIC.MAX_VOICES). */
  voices: number;
  /** Peak voices ever alive at once. */
  peakVoices: number;
  active: boolean;
  chord: ChordName | null;
  chords: number;
  notes: number;
  /** Seconds until the next chord change (context clock), or null when idle. */
  nextChordIn: number | null;
}

export class Music {
  /** Persistent nodes (buses, filters, reverb); voices are tracked separately. */
  readonly nodes: AudioNode[] = [];
  private readonly voices: MusicVoice[] = [];
  private readonly rng: Rng;
  private readonly padIn: GainNode;
  private readonly bellIn: GainNode;
  private readonly padLp: BiquadFilterNode;
  private active = false;
  private chord: ChordDef | null = null;
  private nextChordAt = 0;
  private nextNoteAt = 0;
  private nextBreathAt = 0;
  private breathHz: number = MUSIC.PAD_LP_HZ;
  private lastNote = 69;
  private readonly recent: number[] = [];
  private sinceIonian = 6;
  private now = 0;
  private peak = 0;
  private chordCount = 0;
  private noteCount = 0;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly bank: NoiseBank,
    out: AudioNode,
    seed: number = MUSIC.SEED,
  ) {
    this.rng = createRng(seed);
    const gain = (v: number, to: AudioNode): GainNode => {
      const g = ctx.createGain();
      g.gain.value = v;
      g.connect(to);
      this.nodes.push(g);
      return g;
    };
    const lp = (f: number, q: number, to: AudioNode): BiquadFilterNode => {
      const n = ctx.createBiquadFilter();
      n.type = 'lowpass';
      n.frequency.value = f;
      n.Q.value = q;
      n.connect(to);
      this.nodes.push(n);
      return n;
    };
    const verb = fdnReverb(ctx, out, MUSIC.VERB_RT60_S, MUSIC.VERB_PREDELAY_S, MUSIC.VERB_DAMP_HZ);
    this.nodes.push(...verb.nodes);
    const padOut = gain(1, out);
    const padSend = gain(MUSIC.VERB_SEND_PAD, verb.input);
    this.padLp = lp(MUSIC.PAD_LP_HZ, MUSIC.PAD_LP_Q, padOut);
    this.padLp.connect(padSend);
    this.padIn = gain(1, this.padLp);
    const bellOut = gain(1, out);
    const bellSend = gain(MUSIC.VERB_SEND_BELL, verb.input);
    const bellLp = lp(MUSIC.BELL_LP_HZ, MUSIC_VOICES.ctor.bellLp, bellOut);
    bellLp.connect(bellSend);
    this.bellIn = gain(1, bellLp);
  }

  /**
   * Once per frame with the context clock. `active` false (sound off, volume 0) stops new notes
   * and fades out what's playing. Events further than SKIP_S in the past (the clock ran while we
   * weren't called) are re-planned from now, so there's never a burst of missed notes.
   */
  update(now: number, active: boolean): void {
    this.now = now;
    if (!active) {
      if (this.active) {
        this.active = false;
        this.stopAll(now, MUSIC.GATE_FADE_S);
      }
      this.reap(now);
      return;
    }
    this.schedule(now);
    this.reap(now);
  }

  /** Offline render: plan every event from 0 to `seconds` up front (nothing is reaped). */
  plan(seconds: number): void {
    for (let t = 0; t < seconds; t += MUSIC.LOOKAHEAD_S / 2) {
      this.now = t;
      this.schedule(t);
    }
  }

  private schedule(now: number): void {
    if (!this.active) {
      this.active = true;
      this.nextChordAt = now + MUSIC_VOICES.schedule.nextChordAt;
      this.nextNoteAt = now + this.rng.range(MUSIC_VOICES.schedule.nextNoteAtRangeA, MUSIC_VOICES.schedule.nextNoteAtRangeB);
      this.nextBreathAt = now;
    }
    if (this.nextChordAt < now - MUSIC.SKIP_S) this.nextChordAt = now + MUSIC_VOICES.schedule.nextChordAt2;
    if (this.nextNoteAt < now - MUSIC.SKIP_S) this.nextNoteAt = now + this.rng.range(MUSIC_VOICES.schedule.nextNoteAtRangeA2, MUSIC_VOICES.schedule.nextNoteAtRangeB2);
    if (this.nextBreathAt < now - MUSIC.SKIP_S) this.nextBreathAt = now;
    const horizon = now + MUSIC.LOOKAHEAD_S;
    while (this.nextChordAt <= horizon) this.nextChordAt = this.startChord(this.nextChordAt);
    while (this.nextNoteAt <= horizon) this.nextNoteAt = this.noteEvent(this.nextNoteAt);
    while (this.nextBreathAt <= horizon) this.nextBreathAt = this.breathe(this.nextBreathAt);
  }

  get state(): MusicState {
    return {
      voices: this.voices.length,
      peakVoices: this.peak,
      active: this.active,
      chord: this.chord ? this.chord.name : null,
      chords: this.chordCount,
      notes: this.noteCount,
      nextChordIn: this.active ? Math.max(0, this.nextChordAt - this.now) : null,
    };
  }

  /** Nodes owned right now (persistent + live voices), for the engine's leak counters. */
  get nodeCount(): number {
    let n = this.nodes.length;
    for (const v of this.voices) n += v.graph.nodes.length;
    return n;
  }

  private alive(at: number): number {
    let n = 0;
    for (const v of this.voices) if (v.end > at) n++;
    return n;
  }

  private add(v: MusicVoice): void {
    this.voices.push(v);
    this.peak = Math.max(this.peak, this.alive(v.start));
  }

  private pickChord(): ChordDef {
    const prev = this.chord;
    const ok = HARMONY.CHORDS.filter((c) => c !== prev && (c.name !== IONIAN || this.sinceIonian >= MUSIC_VOICES.pickChord.n) && !(c.name === 'Bm9' && prev?.name === 'Bm9'));
    let total = 0;
    for (const c of ok) total += c.weight;
    let r = this.rng.next() * total;
    for (const c of ok) {
      r -= c.weight;
      if (r < 0) return c;
    }
    // Floating-point leftovers land on the last allowed chord (the filter always keeps ≥ 4).
    return ok[ok.length - 1] ?? HARMONY.CHORDS[0] ?? DMAJ9_FALLBACK;
  }

  /** Start a pad chord at `at`; returns when the next one starts. */
  private startChord(at: number): number {
    const c = this.pickChord();
    this.chord = c;
    this.sinceIonian = c.name === IONIAN ? 0 : this.sinceIonian + 1;
    this.chordCount++;
    const dur = this.rng.range(MUSIC.CHORD_MIN_S, MUSIC.CHORD_MAX_S);
    const next = at + dur;
    // Never more than PAD_VOICES pads: if a late re-plan overlaps an older pad, fade it now.
    const pads = this.voices.filter((v) => v.kind === 'pad' && v.end > at).sort((a, b) => a.start - b.start);
    while (pads.length >= MUSIC.PAD_VOICES) {
      const old = pads.shift();
      if (old) this.fade(old, at, 1);
    }
    this.makeRoom(at, 1);
    const relAt = next + MUSIC.OVERLAP_S;
    const end = relAt + MUSIC.PAD_RELEASE_S;
    const p0 = this.rng.range(-MUSIC.PAD_PAN, MUSIC.PAD_PAN);
    const g = new VoiceGraph(this.ctx, this.bank, this.rng, this.padIn, p0);
    // Slow stereo drift (≈ 0.03 Hz): glide to the opposite side over the chord's life.
    g.panner.pan.setValueAtTime(p0, at);
    g.panner.pan.linearRampToValueAtTime(-p0 * this.rng.range(MUSIC_VOICES.startChord.rangeA, 1), end);
    const env = g.gain(0);
    const attack = this.rng.range(MUSIC.PAD_ATTACK_MIN_S, MUSIC.PAD_ATTACK_MAX_S);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(1, at + attack);
    env.gain.setValueAtTime(1, relAt);
    env.gain.setTargetAtTime(0, relAt, MUSIC.PAD_RELEASE_S / 6.9);
    const amp = dbToGain(MUSIC.PAD_TONE_DB);
    const saw = g.gain(amp * dbToGain(MUSIC.PAD_SAW_DB), env);
    const len = end - at;
    for (const m of c.notes) {
      const f = midiHz(m);
      // The low pedal sits a little under the upper voices so the bed stays warm, not muddy.
      const tone = g.gain(m < MUSIC_VOICES.startChord.toneGainV ? amp * MUSIC_VOICES.startChord.toneGainV2 : amp, env);
      g.osc('triangle', f, tone, at, len, MUSIC.PAD_DETUNE_CENTS + g.cents(1));
      g.osc('triangle', f, tone, at, len, -MUSIC.PAD_DETUNE_CENTS + g.cents(1));
      g.osc('sawtooth', f, saw, at, len, g.cents(MUSIC_VOICES.startChord.centsC));
    }
    this.add({ kind: 'pad', start: at, end: g.end, graph: g });
    return next;
  }

  /** A note event (a single bell or a short rising figure); returns the next event time. */
  private noteEvent(at: number): number {
    const figure = this.rng.chance(MUSIC.FIGURE_P) ? this.rng.int(MUSIC_VOICES.noteEvent.figureIntA, MUSIC_VOICES.noteEvent.figureIntB) : 1;
    let t = at;
    let prev = -1;
    for (let k = 0; k < figure; k++) {
      const m = this.pickNote(prev);
      if (m === null) break;
      if (!this.bell(t, m, k > 0 ? MUSIC_VOICES.noteEvent.bellDb : 0)) break;
      prev = m;
      t += this.rng.range(MUSIC_VOICES.noteEvent.tRangeA, MUSIC_VOICES.noteEvent.tRangeB);
    }
    let gap = Math.max(MUSIC.NOTE_MIN_GAP_S, -Math.log(1 - this.rng.next()) / MUSIC.NOTE_RATE);
    if (this.rng.chance(MUSIC.REST_P)) gap += this.rng.range(MUSIC.REST_MIN_S, MUSIC.REST_MAX_S);
    return t + gap;
  }

  /**
   * Next bell pitch: favours rising 4ths/5ths and steps, never a falling minor 2nd, never a leap
   * over an octave. Inside a figure (`above` ≥ 0) it only rises; null when there's nowhere to go.
   */
  private pickNote(above: number): number | null {
    const set = this.chord?.cs5 ? [...HARMONY.PENTATONIC, HARMONY.CS5].sort((a, b) => a - b) : HARMONY.PENTATONIC;
    const from = above >= 0 ? above : this.lastNote;
    const opts: { m: number; w: number }[] = [];
    for (const m of set) {
      const d = m - from;
      if (above >= 0 && d <= 0) continue;
      if (d === -1 || Math.abs(d) > MUSIC_VOICES.pickNote.n) continue;
      let w = d === 5 || d === 7 ? MUSIC_VOICES.pickNote.w : Math.abs(d) <= MUSIC_VOICES.pickNote.w2 && d !== 0 ? MUSIC_VOICES.pickNote.w3 : 1;
      // Drift back toward the middle of the range so the line never parks at the top.
      if (m > MUSIC_VOICES.pickNote.n2 && d > 0) w *= MUSIC_VOICES.pickNote.w4;
      opts.push({ m, w });
    }
    if (opts.length === 0) return null;
    let total = 0;
    for (const o of opts) total += o.w;
    let r = this.rng.next() * total;
    for (const o of opts) {
      r -= o.w;
      if (r < 0) return o.m;
    }
    return opts[opts.length - 1]?.m ?? null;
  }

  /** One soft bell (sine + inharmonic ×2.76 partial decaying twice as fast). False if skipped by a cap. */
  private bell(at: number, m: number, db: number): boolean {
    const win = this.recent.filter((t) => t > at - MUSIC.NOTE_WINDOW_S);
    this.recent.length = 0;
    this.recent.push(...win);
    if (win.length >= MUSIC.NOTES_PER_WINDOW) return false;
    if (this.alive(at) >= MUSIC.MAX_VOICES) return false;
    const g = new VoiceGraph(this.ctx, this.bank, this.rng, this.bellIn, this.rng.range(MUSIC_VOICES.bell.gRangeA, MUSIC_VOICES.bell.gRangeB));
    const f = midiHz(m);
    const decay = this.rng.range(MUSIC.BELL_DECAY_MIN_S, MUSIC.BELL_DECAY_MAX_S);
    const attack = this.rng.range(MUSIC_VOICES.bell.attackRangeA, MUSIC_VOICES.bell.attackRangeB);
    const peak = dbToGain(MUSIC.BELL_PEAK_DB + db + this.rng.range(MUSIC_VOICES.bell.peakRangeA, 1));
    const body = g.gain(0);
    g.env(body, at, attack, decay, peak);
    g.osc('sine', f, body, at, decay, g.cents(MUSIC_VOICES.bell.centsC));
    const part = g.gain(0);
    g.env(part, at, attack, decay / MUSIC_VOICES.bell.envD, peak * dbToGain(MUSIC.BELL_PARTIAL_DB));
    g.osc('sine', f * MUSIC.BELL_PARTIAL, part, at, decay / MUSIC_VOICES.bell.oscDur);
    this.add({ kind: 'bell', start: at, end: g.end, graph: g });
    this.recent.push(at);
    this.lastNote = m;
    this.noteCount++;
    return true;
  }

  /** Pad low-pass "breathing": a bounded random walk around PAD_LP_HZ, one step per 20–30 s / 3. */
  private breathe(at: number): number {
    const swing = MUSIC.PAD_LP_SWING_HZ;
    const lo = MUSIC.PAD_LP_HZ - swing;
    const hi = MUSIC.PAD_LP_HZ + swing;
    this.breathHz = Math.max(lo, Math.min(hi, this.breathHz + this.rng.range(MUSIC_VOICES.breathe.breathHzRangeA, MUSIC_VOICES.breathe.breathHzRangeB) * swing));
    const seg = this.rng.range(MUSIC.PAD_BREATH_MIN_S, MUSIC.PAD_BREATH_MAX_S) / MUSIC_VOICES.breathe.seg;
    this.padLp.frequency.setTargetAtTime(this.breathHz, at, seg / MUSIC_VOICES.breathe.targetTimeConstant);
    return at + seg;
  }

  /** Keep `free` slots under the cap at `at` by fading the oldest bells. */
  private makeRoom(at: number, free: number): void {
    const bells = this.voices.filter((v) => v.kind === 'bell' && v.end > at).sort((a, b) => a.start - b.start);
    while (this.alive(at) > MUSIC.MAX_VOICES - free) {
      const v = bells.shift();
      if (!v) return;
      this.fade(v, at, MUSIC_VOICES.makeRoom.fadeSeconds);
    }
  }

  private fade(v: MusicVoice, at: number, seconds: number): void {
    const t = Math.max(at, this.now);
    const g = v.graph.out.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(0, t, Math.max(MUSIC_VOICES.fade.maxValues, seconds / MUSIC_VOICES.fade.maxValues2));
    const end = t + seconds + MUSIC_VOICES.fade.end;
    for (const s of v.graph.sources) {
      try {
        s.stop(end);
      } catch {
        // already stopped
      }
    }
    v.end = Math.min(v.end, end);
  }

  private stopAll(now: number, seconds: number): void {
    // Includes voices scheduled in the look-ahead: they stop before (or just after) they begin.
    for (const v of this.voices) if (v.end > now) this.fade(v, now, seconds);
  }

  private reap(now: number): void {
    const vs = this.voices;
    let w = 0;
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i];
      if (!v) continue;
      if (now > v.end + MUSIC_VOICES.reap.n) {
        for (const n of v.graph.nodes) n.disconnect();
        continue;
      }
      vs[w++] = v;
    }
    vs.length = w;
  }

  dispose(): void {
    for (const v of this.voices) {
      for (const s of v.graph.sources) {
        try {
          s.stop();
        } catch {
          // already stopped
        }
      }
      for (const n of v.graph.nodes) n.disconnect();
    }
    this.voices.length = 0;
    for (const n of this.nodes) n.disconnect();
    this.nodes.length = 0;
  }
}

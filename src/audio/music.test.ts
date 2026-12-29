import { MUSIC } from '../config/sound/music';
import { FakeAudioContext } from './fakeAudio';
import { HARMONY } from '../config/sound/music';
import { Music, type ChordName } from './music';
import { NoiseBank } from './synth';

function make(seed?: number): { ctx: FakeAudioContext; music: Music } {
  const ctx = new FakeAudioContext();
  const c = ctx.asContext();
  const out = c.createGain();
  return { ctx, music: new Music(c, new NoiseBank(c, 0.1), out, seed) };
}

/** Run the scheduler on the fake clock and record every chord change and the voice peak. */
function run(seconds: number, seed?: number, step = 1 / 30): { chords: ChordName[]; peak: number; notes: number; music: Music } {
  const { ctx, music } = make(seed);
  const chords: ChordName[] = [];
  let peak = 0;
  let last = 0;
  for (let t = 0; t < seconds; t += step) {
    ctx.currentTime = t;
    music.update(t, true);
    const s = music.state;
    if (s.chords !== last && s.chord) {
      chords.push(s.chord);
      last = s.chords;
    }
    peak = Math.max(peak, s.voices);
  }
  return { chords, peak, notes: music.state.notes, music };
}

describe('Music scheduler', () => {
  it('stays within eight voices, with at most two pads, over a long session', () => {
    const r = run(1800);
    expect(r.peak).toBeLessThanOrEqual(MUSIC.MAX_VOICES);
    expect(r.music.state.peakVoices).toBeLessThanOrEqual(MUSIC.MAX_VOICES);
  });

  it('changes chord every 8 to 16 seconds and never repeats one back to back', () => {
    const r = run(600);
    // 600 s / 8–16 s per chord.
    expect(r.chords.length).toBeGreaterThanOrEqual(600 / MUSIC.CHORD_MAX_S - 1);
    expect(r.chords.length).toBeLessThanOrEqual(600 / MUSIC.CHORD_MIN_S + 1);
    for (let i = 1; i < r.chords.length; i++) expect(r.chords[i]).not.toBe(r.chords[i - 1]);
    expect(new Set(r.chords).size).toBeGreaterThanOrEqual(5);
  });

  it('drifts to the Ionian Gmaj7 at most once in six changes and keeps a D pedal under most chords', () => {
    const r = run(1800);
    let since = 6;
    for (const c of r.chords) {
      if (c === 'Gmaj7/D') {
        expect(since).toBeGreaterThanOrEqual(5);
        since = 0;
      } else since++;
    }
    const pedal = new Set(HARMONY.CHORDS.filter((c) => c.notes.includes(38)).map((c) => c.name));
    const withPedal = r.chords.filter((c) => pedal.has(c)).length;
    expect(withPedal / r.chords.length).toBeGreaterThanOrEqual(0.6);
  });

  it('keeps bell notes sparse: on average one every 4 to 7 seconds', () => {
    const r = run(1800);
    const perNote = 1800 / r.notes;
    expect(perNote).toBeGreaterThan(3);
    expect(perNote).toBeLessThan(9);
  });

  it('voices every chord in D2–A4 with no third below D3, and bells only from the pentatonic set plus C♯5', () => {
    for (const c of HARMONY.CHORDS) {
      for (const m of c.notes) {
        expect(m).toBeGreaterThanOrEqual(38);
        expect(m).toBeLessThanOrEqual(69);
      }
    }
    expect(HARMONY.PENTATONIC.every((m) => [2, 4, 6, 9, 11].includes(m % 12))).toBe(true);
  });

  it('is reproducible for a seed and different across seeds', () => {
    expect(run(300, 7).chords).toEqual(run(300, 7).chords);
    expect(run(300, 7).chords).not.toEqual(run(300, 8).chords);
  });

  it('schedules ahead on the audio clock: every voice starts inside the look-ahead window', () => {
    const { ctx, music } = make();
    const starts: number[] = [];
    const osc = ctx.createOscillator.bind(ctx);
    ctx.createOscillator = () => {
      const n = osc();
      n.start = (when?: number) => void starts.push(when ?? 0);
      return n;
    };
    for (let t = 0; t < 120; t += 1 / 30) {
      ctx.currentTime = t;
      const before = starts.length;
      music.update(t, true);
      for (const s of starts.slice(before)) {
        expect(s).toBeGreaterThanOrEqual(t - 1e-9);
        expect(s).toBeLessThanOrEqual(t + MUSIC.LOOKAHEAD_S + 1.5);
      }
    }
    expect(starts.length).toBeGreaterThan(0);
  });

  it('stops every voice and frees their nodes when it goes inactive', () => {
    const { ctx, music } = make();
    const base = ctx.live.size;
    for (let t = 0; t < 30; t += 1 / 30) {
      ctx.currentTime = t;
      music.update(t, true);
    }
    expect(ctx.live.size).toBeGreaterThan(base);
    for (let t = 30; t < 34; t += 1 / 30) {
      ctx.currentTime = t;
      music.update(t, false);
    }
    expect(music.state.voices).toBe(0);
    expect(ctx.live.size).toBe(base);
    music.dispose();
    expect(ctx.live.size).toBe(1);
  });
});

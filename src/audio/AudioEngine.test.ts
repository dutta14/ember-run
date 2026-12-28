import { AUDIO } from '../config/sound/mix';
import { MUSIC } from '../config/sound/music';
import { AudioEngine } from './AudioEngine';
import { dbToGain } from './synth';
import { Ambience } from './ambience';
import { createScene } from './scene';
import { FakeAudioContext } from './fakeAudio';

function setup(): { engine: AudioEngine; ctxs: FakeAudioContext[] } {
  const ctxs: FakeAudioContext[] = [];
  const engine = new AudioEngine(() => {
    const c = new FakeAudioContext();
    ctxs.push(c);
    return c.asContext();
  });
  return { engine, ctxs };
}

function ready(): { engine: AudioEngine; ctx: FakeAudioContext } {
  const { engine, ctxs } = setup();
  engine.unlock();
  const ctx = ctxs[0];
  if (!ctx) throw new Error('no context');
  return { engine, ctx };
}

/** Advance the fake clock and run the per-frame update. */
function advance(engine: AudioEngine, ctx: FakeAudioContext, seconds: number, step = 1 / 60): void {
  for (let t = 0; t < seconds; t += step) {
    ctx.currentTime += step;
    engine.update(null, step);
  }
}

/** One-shot node accounting without the music bed's coming and going voices. */
function musicOff(engine: AudioEngine): void {
  engine.setVolumes({ master: AUDIO.VOL_MASTER, effects: AUDIO.VOL_EFFECTS, ambience: AUDIO.VOL_AMBIENCE, music: 0 });
}

describe('AudioEngine', () => {
  it('creates no AudioContext until the first unlock gesture', () => {
    const { engine, ctxs } = setup();
    expect(engine.play('jump')).toBe(false);
    engine.update(createScene(), 1 / 60);
    expect(ctxs).toHaveLength(0);
    expect(engine.counters.state).toBe('none');
  });

  it('creates exactly one context however many gestures unlock it', () => {
    const { engine, ctxs } = setup();
    engine.unlock();
    engine.unlock();
    engine.unlock();
    expect(ctxs).toHaveLength(1);
    expect(engine.counters.contexts).toBe(1);
    expect(ctxs[0]?.state).toBe('running');
  });

  it('never creates a context while sound is off', () => {
    const { engine, ctxs } = setup();
    engine.setEnabled(false);
    engine.unlock();
    expect(ctxs).toHaveLength(0);
  });

  it('marks itself unavailable and stays silent when the browser has no Web Audio', () => {
    const engine = new AudioEngine(() => null);
    engine.unlock();
    expect(engine.unavailable).toBe(true);
    expect(engine.play('uiClick')).toBe(false);
  });

  it('reaps finished voices and disconnects their nodes', () => {
    const { engine, ctx } = ready();
    musicOff(engine);
    const base = ctx.live.size;
    expect(engine.play('jump')).toBe(true);
    expect(engine.counters.voices).toBe(1);
    expect(ctx.live.size).toBeGreaterThan(base);
    advance(engine, ctx, 3);
    expect(engine.counters.voices).toBe(0);
    expect(ctx.live.size).toBe(base);
  });

  it('drops a second start of the same sound inside the same-ID window', () => {
    const { engine } = ready();
    expect(engine.play('land')).toBe(true);
    expect(engine.play('land')).toBe(false);
    expect(engine.counters.dropped).toBe(1);
  });

  it('starts at most the per-frame cap of sounds in one frame', () => {
    const { engine } = ready();
    const ids = ['jump', 'land', 'dash', 'emberPick', 'emberDrop', 'join', 'plop', 'closeCall', 'objective', 'scatter'] as const;
    const started = ids.filter((id) => engine.play(id)).length;
    expect(started).toBe(AUDIO.MAX_STARTS_PER_FRAME);
  });

  it('never runs more one-shot voices than the cap minus the reserved beds', () => {
    const { engine, ctx } = ready();
    for (let i = 0; i < 80; i++) {
      engine.play('step', {}, 0, 0);
      engine.play('join', { index: i % 6 });
      engine.play('plop');
      ctx.currentTime += 0.06;
      engine.update(null, 0.06);
      const live = engine.counters.voices;
      expect(live).toBeLessThanOrEqual(AUDIO.MAX_VOICES - Ambience.RESERVED + AUDIO.MAX_STARTS_PER_FRAME);
    }
  });

  it('keeps UI sounds working while paused but rejects game sounds', () => {
    const { engine } = ready();
    engine.setPaused(true);
    expect(engine.play('jump')).toBe(false);
    expect(engine.play('uiClick')).toBe(true);
  });

  it('lets the volume slider preview play while paused', () => {
    const { engine } = ready();
    engine.setPaused(true);
    const before = engine.counters.played;
    engine.preview('effects', 40);
    engine.preview('master', 60);
    expect(engine.counters.played).toBe(before + 1);
  });

  it('keeps the context running while paused and suspends it after the long-pause timeout', () => {
    const { engine, ctx } = ready();
    engine.setPaused(true);
    advance(engine, ctx, 5);
    expect(ctx.state).toBe('running');
    advance(engine, ctx, AUDIO.PAUSE_SUSPEND_S);
    expect(ctx.state).toBe('suspended');
    engine.setPaused(false);
    expect(ctx.state).toBe('running');
  });

  it('suspends the context when the tab is hidden and resumes it when visible again', () => {
    const { engine, ctx } = ready();
    engine.setHidden(true);
    expect(ctx.state).toBe('suspended');
    expect(engine.play('jump')).toBe(false);
    engine.setHidden(false);
    expect(ctx.state).toBe('running');
  });

  it('cuts in-flight sounds and the pause fade when the tab is hidden, so nothing replays on return', () => {
    const { engine, ctx } = ready();
    advance(engine, ctx, 0.1);
    expect(engine.play('banked', { protected: true })).toBe(true);
    expect(engine.counters.voices).toBe(1);
    // The loop auto-pauses (0.15 s fade scheduled) and then reports the tab hidden in the same handler.
    engine.setPaused(true);
    engine.setHidden(true);
    // Back on the tab: the stinger must already be over (a few ms of tail at most), not resume where it froze.
    engine.setHidden(false);
    advance(engine, ctx, 0.1);
    expect(engine.counters.voices).toBe(0);
    const chain = (engine as unknown as { chain: { sfxGame: { gain: { target: number } }; ambGame: { gain: { target: number } } } }).chain;
    expect(chain.sfxGame.gain.target).toBe(0);
    expect(chain.ambGame.gain.target).toBe(0);
  });

  it('wakes the context for a UI sound after a long pause and suspends again only after a fresh idle timeout', () => {
    const { engine, ctx } = ready();
    engine.setPaused(true);
    advance(engine, ctx, AUDIO.PAUSE_SUSPEND_S + 1);
    expect(ctx.state).toBe('suspended');
    expect(engine.play('uiClick')).toBe(true);
    expect(ctx.state).toBe('running');
    advance(engine, ctx, AUDIO.PAUSE_SUSPEND_S - 1);
    expect(ctx.state).toBe('running');
    advance(engine, ctx, 2);
    expect(ctx.state).toBe('suspended');
  });

  it('restarts the paused idle timer on a gesture, so the context suspends only after a full timeout of inactivity', () => {
    const { engine, ctx } = ready();
    engine.setPaused(true);
    advance(engine, ctx, AUDIO.PAUSE_SUSPEND_S - 5);
    engine.unlock();
    advance(engine, ctx, AUDIO.PAUSE_SUSPEND_S - 1);
    expect(ctx.state).toBe('running');
    advance(engine, ctx, 2);
    expect(ctx.state).toBe('suspended');
  });

  it('restarts the paused idle timer when sound is toggled', () => {
    const { engine, ctx } = ready();
    engine.setPaused(true);
    advance(engine, ctx, AUDIO.PAUSE_SUSPEND_S - 5);
    engine.setEnabled(false);
    engine.setEnabled(true);
    advance(engine, ctx, AUDIO.PAUSE_SUSPEND_S - 1);
    expect(ctx.state).toBe('running');
  });

  it('plays a click and then a full 1.2 s ambience preview after a long pause without suspending midway', () => {
    const { engine, ctx } = ready();
    engine.setPaused(true);
    advance(engine, ctx, AUDIO.PAUSE_SUSPEND_S + 1);
    expect(ctx.state).toBe('suspended');
    engine.unlock();
    expect(engine.play('uiClick')).toBe(true);
    engine.preview('ambience', 50);
    const chain = (engine as unknown as { chain: { ambGame: { gain: { target: number } } } }).chain;
    const states = new Set<string>();
    const targets = new Set<number>();
    for (let t = 0; t < 1.15; t += 1 / 60) {
      advance(engine, ctx, 1 / 60);
      states.add(ctx.state);
      targets.add(chain.ambGame.gain.target);
    }
    expect([...states]).toEqual(['running']);
    expect([...targets]).toEqual([1]);
    advance(engine, ctx, 0.2);
    expect(chain.ambGame.gain.target).toBe(0);
    expect(ctx.state).toBe('running');
  });

  it('counts the paused idle timeout in real seconds at a 144 Hz frame rate', () => {
    const { engine, ctx } = ready();
    engine.setPaused(true);
    advance(engine, ctx, AUDIO.PAUSE_SUSPEND_S - 1, 1 / 144);
    expect(ctx.state).toBe('running');
    advance(engine, ctx, 2, 1 / 144);
    expect(ctx.state).toBe('suspended');
  });

  it('plays no UI sound through a hidden tab', () => {
    const { engine, ctx } = ready();
    engine.setPaused(true);
    engine.setHidden(true);
    engine.play('uiClick');
    engine.preview('ambience', 50);
    expect(ctx.state).toBe('suspended');
  });

  it('keeps a single context across run restarts, quits and run-overs', () => {
    const { engine, ctxs } = setup();
    engine.unlock();
    for (let i = 0; i < 5; i++) {
      engine.startRun();
      engine.runOver();
      engine.startRun();
      engine.quit();
      engine.unlock();
    }
    expect(ctxs).toHaveLength(1);
    expect(engine.counters.contexts).toBe(1);
  });

  it('stops playing anything once sound is turned off, and plays again when turned back on', () => {
    const { engine } = ready();
    engine.setEnabled(false);
    expect(engine.play('uiClick')).toBe(false);
    engine.setEnabled(true);
    expect(engine.play('uiClick')).toBe(true);
  });

  it('schedules heartbeats only while the scene asks for them', () => {
    const { engine, ctx } = ready();
    const scene = createScene();
    scene.heartbeat = 90;
    for (let i = 0; i < 120; i++) {
      ctx.currentTime += 1 / 60;
      engine.update(scene, 1 / 60);
    }
    const beats = engine.counters.played;
    expect(beats).toBeGreaterThanOrEqual(2);
    scene.heartbeat = 0;
    for (let i = 0; i < 120; i++) {
      ctx.currentTime += 1 / 60;
      engine.update(scene, 1 / 60);
    }
    expect(engine.counters.played).toBe(beats);
  });

  it('does not grow live nodes across twenty restarts', () => {
    const { engine, ctx } = ready();
    musicOff(engine);
    const scene = createScene();
    advance(engine, ctx, 0.5);
    const base = ctx.live.size;
    for (let r = 0; r < 20; r++) {
      engine.startRun();
      engine.play('jump');
      engine.play('banked', { protected: true });
      for (let i = 0; i < 30; i++) {
        ctx.currentTime += 1 / 60;
        engine.update(scene, 1 / 60);
      }
      engine.runOver();
      engine.play('runOver');
      advance(engine, ctx, 6);
    }
    expect(engine.counters.contexts).toBe(1);
    expect(engine.counters.voices).toBe(0);
    expect(ctx.live.size).toBe(base);
  });

  it('disconnects every node and closes the context on dispose', () => {
    const { engine, ctx } = ready();
    engine.play('jump');
    engine.dispose();
    expect(ctx.live.size).toBe(0);
    expect(ctx.state).toBe('closed');
    expect(engine.counters.nodes).toBe(0);
  });
});

describe('AudioEngine: music bed (M3.5)', () => {
  type P = { target: number; setTargetAtTime: (v: number, t: number, tau: number) => unknown };
  type MusicChain = { master: { gain: P }; music: { gain: P }; musicGame: { gain: P }; musicDuck: { gain: P }; musicGate: { gain: P }; ambGame: { gain: P } };
  const chainOf = (engine: AudioEngine): MusicChain => (engine as unknown as { chain: MusicChain }).chain;
  const vols = (music: number, master: number = AUDIO.VOL_MASTER) => ({ master, effects: AUDIO.VOL_EFFECTS, ambience: AUDIO.VOL_AMBIENCE, music });
  const music = (engine: AudioEngine) => {
    const m = engine.counters.music;
    if (!m) throw new Error('no music');
    return m;
  };
  const delays = (ctx: FakeAudioContext): number => [...ctx.live].filter((n) => n.kind === 'delay').length;

  it('creates no audio nodes, music included, before the first gesture', () => {
    const { engine, ctxs } = setup();
    engine.setVolumes(vols(70));
    engine.preview('music', 70);
    engine.setPaused(true);
    engine.setPaused(false);
    engine.startRun();
    engine.update(createScene(), 1 / 60);
    engine.update(null, 1 / 60);
    expect(ctxs).toHaveLength(0);
    expect(engine.counters.nodes).toBe(0);
    expect(engine.counters.music).toBeNull();
  });

  it('starts the music from the unlocking gesture with a fade-in', () => {
    const { engine, ctx } = ready();
    expect(chainOf(engine).musicGate.gain.target).toBe(1);
    advance(engine, ctx, 1);
    const m = music(engine);
    expect(m.active).toBe(true);
    expect(m.chord).not.toBeNull();
    expect(m.voices).toBeGreaterThanOrEqual(1);
  });

  it('keeps one music instance and its progression across twenty restarts, without leaking nodes', () => {
    const { engine, ctx } = ready();
    const base = ctx.live.size;
    const scene = createScene();
    let chords = 0;
    for (let r = 0; r < 20; r++) {
      engine.startRun();
      engine.play('banked', { protected: true });
      for (let i = 0; i < 300; i++) {
        ctx.currentTime += 1 / 30;
        engine.update(scene, 1 / 30);
      }
      engine.runOver();
      engine.play('runOver');
      advance(engine, ctx, 3, 1 / 30);
      if (r % 5 === 4) engine.quit();
      const m = music(engine);
      expect(m.chords).toBeGreaterThanOrEqual(chords);
      chords = m.chords;
      expect(delays(ctx)).toBe(5);
    }
    expect(engine.counters.contexts).toBe(1);
    expect(chords).toBeGreaterThan(10);
    // Stop the bed: once its voices finish, only the persistent graph is left.
    engine.setVolumes(vols(0));
    advance(engine, ctx, 3, 1 / 30);
    expect(engine.counters.musicVoices).toBe(0);
    expect(ctx.live.size).toBe(base);
  });

  it('never runs more than eight music voices over an hour', () => {
    const { engine, ctx } = ready();
    let peak = 0;
    for (let t = 0; t < 3600; t += 1 / 20) {
      ctx.currentTime += 1 / 20;
      engine.update(null, 1 / 20);
      peak = Math.max(peak, engine.counters.musicVoices);
    }
    expect(peak).toBeLessThanOrEqual(MUSIC.MAX_VOICES);
    expect(music(engine).peakVoices).toBeLessThanOrEqual(MUSIC.MAX_VOICES);
    expect(music(engine).notes).toBeGreaterThan(300);
  });

  it('follows the Music slider, and makes no notes at volume 0', () => {
    const { engine, ctx } = ready();
    advance(engine, ctx, 1);
    engine.setVolumes(vols(50));
    expect(chainOf(engine).music.gain.target).toBeCloseTo(0.25 * dbToGain(MUSIC.TRIM), 6);
    engine.setVolumes(vols(0));
    expect(chainOf(engine).music.gain.target).toBe(0);
    advance(engine, ctx, 3);
    const m = music(engine);
    expect(m.voices).toBe(0);
    expect(m.active).toBe(false);
    advance(engine, ctx, 60);
    expect(music(engine).chords).toBe(m.chords);
    expect(music(engine).notes).toBe(m.notes);
    engine.setVolumes(vols(40));
    advance(engine, ctx, 0.5);
    expect(chainOf(engine).musicGate.gain.target).toBe(1);
    expect(music(engine).chords).toBe(m.chords + 1);
  });

  it('lowers the music by 6 dB while paused instead of silencing it, and restores it on resume', () => {
    const { engine, ctx } = ready();
    advance(engine, ctx, 1);
    engine.setPaused(true);
    const c = chainOf(engine);
    expect(c.musicGame.gain.target).toBeCloseTo(dbToGain(-6), 6);
    expect(c.ambGame.gain.target).toBe(0);
    advance(engine, ctx, 10);
    expect(music(engine).active).toBe(true);
    engine.setPaused(false);
    expect(c.musicGame.gain.target).toBe(1);
  });

  it('fades the paused music out before the idle suspend, and brings it back on activity', () => {
    const { engine, ctx } = ready();
    engine.setPaused(true);
    const c = chainOf(engine);
    advance(engine, ctx, AUDIO.PAUSE_SUSPEND_S - MUSIC.IDLE_FADE_S - 0.5);
    expect(c.musicGame.gain.target).toBeCloseTo(dbToGain(-6), 6);
    advance(engine, ctx, 1);
    expect(c.musicGame.gain.target).toBe(0);
    expect(ctx.state).toBe('running');
    advance(engine, ctx, MUSIC.IDLE_FADE_S);
    expect(ctx.state).toBe('suspended');
    engine.unlock();
    expect(ctx.state).toBe('running');
    expect(c.musicGame.gain.target).toBeCloseTo(dbToGain(-6), 6);
  });

  it('lifts the paused music to full while the Music slider is dragged, then settles back', () => {
    const { engine, ctx } = ready();
    engine.setPaused(true);
    const c = chainOf(engine);
    engine.preview('music', 60);
    expect(c.musicGame.gain.target).toBe(1);
    advance(engine, ctx, 1);
    expect(c.musicGame.gain.target).toBe(1);
    advance(engine, ctx, 0.4);
    expect(c.musicGame.gain.target).toBeCloseTo(dbToGain(-6), 6);
  });

  it('silences the music when sound is turned off and stops making notes until it is back on', () => {
    const { engine, ctx } = ready();
    advance(engine, ctx, 2);
    engine.setEnabled(false);
    const c = chainOf(engine);
    expect(c.master.gain.target).toBe(0);
    advance(engine, ctx, 3);
    expect(c.musicGate.gain.target).toBe(0);
    const m = music(engine);
    expect(m.voices).toBe(0);
    advance(engine, ctx, 40);
    expect(music(engine).chords).toBe(m.chords);
    engine.setEnabled(true);
    advance(engine, ctx, 0.5);
    expect(c.musicGate.gain.target).toBe(1);
    expect(music(engine).voices).toBeGreaterThanOrEqual(1);
  });

  it('fades the music out with a hidden tab, keeps its place, and fades back in on return', () => {
    const { engine, ctx } = ready();
    advance(engine, ctx, 2);
    const before = music(engine);
    engine.setHidden(true);
    const c = chainOf(engine);
    expect(c.musicGame.gain.target).toBe(0);
    expect(ctx.state).toBe('suspended');
    engine.setHidden(false);
    expect(ctx.state).toBe('running');
    expect(c.musicGame.gain.target).toBe(1);
    expect(music(engine).chords).toBe(before.chords);
    expect(music(engine).voices).toBe(before.voices);
  });

  it('does not replay a burst of missed notes when the clock jumps', () => {
    const { engine, ctx } = ready();
    advance(engine, ctx, 2);
    const before = music(engine);
    ctx.currentTime += 120;
    engine.update(null, 1 / 60);
    const after = music(engine);
    expect(after.chords - before.chords).toBeLessThanOrEqual(1);
    expect(after.notes - before.notes).toBeLessThanOrEqual(3);
  });

  it('ducks the music about 4 dB for big cues without stacking overlapping ducks', () => {
    const { engine, ctx } = ready();
    advance(engine, ctx, 0.5);
    const p = chainOf(engine).musicDuck.gain;
    const spy = vi.spyOn(p, 'setTargetAtTime');
    expect(engine.play('jump')).toBe(true);
    expect(spy).not.toHaveBeenCalled();
    expect(engine.play('banked')).toBe(true);
    advance(engine, ctx, 0.1);
    expect(engine.play('fireStopped')).toBe(true);
    const depths = spy.mock.calls.map((call) => call[0]).filter((v) => v < 1);
    expect(depths).toEqual([dbToGain(MUSIC.DUCK_DB), dbToGain(MUSIC.DUCK_DB)]);
    expect(spy.mock.calls.at(-1)?.[0]).toBe(1);
    expect(spy.mock.calls[0]?.[2]).toBeLessThanOrEqual(0.2 / 3 + 1e-9);
  });

  it('disposes the music with the engine', () => {
    const { engine, ctx } = ready();
    advance(engine, ctx, 5);
    engine.dispose();
    expect(ctx.live.size).toBe(0);
  });
});

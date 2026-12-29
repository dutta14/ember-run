import { PINE_PRESENTATION } from '../biomes/pine/presentation';
import { AUDIO, ENGINE_MIX } from '../config/sound/mix';
import { MUSIC } from '../config/sound/music';
import { createRng } from '../kernel/rng';
import { Ambience } from './ambience';
import { Music, type MusicState } from './music';
import { createScene, updateScene, type AudioScene, type SceneInput } from './scene';
import type { SoundId, SoundParams } from './soundBank';
import { sound } from './sounds';
import { dbToGain, gainToDb, NoiseBank, sliderGain, VoiceGraph } from './synth';

/** Creates the real context; returns null when Web Audio is unavailable. Injected so tests can fake it. */
type AudioFactory = () => AudioContext | null;

export interface AudioVolumes {
  master: number;
  effects: number;
  ambience: number;
  /** M3.5 music bed. */
  music: number;
}

type SliderKind = keyof AudioVolumes;

export interface AudioCounters {
  /** Contexts ever created (must stay ≤ 1 per page). */
  contexts: number;
  /** Live one-shot voices (including ones fading after a steal). */
  voices: number;
  /** Beds reserved by the ambience (0 before the context exists). */
  beds: number;
  /** Live audio nodes owned by the engine (chain + beds + voices). */
  nodes: number;
  played: number;
  dropped: number;
  state: string;
  /** Sound setting (M key / Settings). */
  enabled: boolean;
  /** Current game-bus gains (sfx, ambience); both fade toward 0 while paused. */
  busSfx: number;
  busAmb: number;
  /** M3.5: music game gain (1 playing, −6 dB paused, 0 hidden / idle) and scheduler state. */
  busMusic: number;
  musicVoices: number;
  music: MusicState | null;
}

/** Big cues that duck the music (PM AC 45). */
const MUSIC_DUCK: ReadonlySet<SoundId> = new Set<SoundId>(['banked', 'firebreak', 'fireStopped', 'runOver']);

interface Voice {
  id: SoundId;
  prio: number;
  start: number;
  end: number;
  graph: VoiceGraph;
  stolen: boolean;
}

/** Master chain (design spec E.1), shared by the live engine and the offline render check. */
interface Chain {
  nodes: AudioNode[];
  master: GainNode;
  effects: GainNode;
  ambience: GainNode;
  sfxIn: GainNode;
  uiIn: GainNode;
  ambIn: GainNode;
  sfxGame: GainNode;
  ambGame: GainNode;
  duck: GainNode;
  tunnel: BiquadFilterNode;
  runOverLp: BiquadFilterNode;
  /** M3.5 music bus: gate (start / on-off fades) → duck → game (pause / hidden / idle) → slider → master. */
  music: GainNode;
  musicGame: GainNode;
  musicDuck: GainNode;
  musicGate: GainNode;
}

const musicGain = (v: number): number => sliderGain(v) * dbToGain(MUSIC.TRIM);
/** Music gain while paused: read when it's applied, so a live edit of `MUSIC.PAUSE_DB` takes effect. */
const musicPaused = (): number => dbToGain(MUSIC.PAUSE_DB);

function buildChain(ctx: BaseAudioContext, v: AudioVolumes, on: boolean): Chain {
  const nodes: AudioNode[] = [];
  const gain = (g: number): GainNode => {
    const n = ctx.createGain();
    n.gain.value = g;
    nodes.push(n);
    return n;
  };
  const filt = (type: BiquadFilterType, f: number, q = ENGINE_MIX.buildChain.filt.q): BiquadFilterNode => {
    const n = ctx.createBiquadFilter();
    n.type = type;
    n.frequency.value = f;
    n.Q.value = q;
    nodes.push(n);
    return n;
  };
  const master = gain(on ? sliderGain(v.master) : 0);
  const hp = filt('highpass', ENGINE_MIX.buildChain.hpFiltF);
  const shelf = filt('highshelf', ENGINE_MIX.buildChain.shelf);
  shelf.gain.value = ENGINE_MIX.buildChain.value;
  const runOverLp = filt('lowpass', ENGINE_MIX.buildChain.runOverLp);
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = AUDIO.LIMIT_THRESHOLD;
  limiter.knee.value = 0;
  limiter.ratio.value = AUDIO.LIMIT_RATIO;
  limiter.attack.value = ENGINE_MIX.buildChain.value2;
  limiter.release.value = ENGINE_MIX.buildChain.value3;
  nodes.push(limiter);
  master.connect(hp);
  hp.connect(shelf);
  shelf.connect(runOverLp);
  runOverLp.connect(limiter);
  limiter.connect(ctx.destination);

  const effects = gain(sliderGain(v.effects));
  effects.connect(master);
  const sfxIn = gain(1);
  const sfxComp = ctx.createDynamicsCompressor();
  sfxComp.threshold.value = ENGINE_MIX.buildChain.value4;
  sfxComp.ratio.value = ENGINE_MIX.buildChain.value5;
  sfxComp.knee.value = ENGINE_MIX.buildChain.value6;
  sfxComp.attack.value = ENGINE_MIX.buildChain.value7;
  sfxComp.release.value = ENGINE_MIX.buildChain.value8;
  nodes.push(sfxComp);
  const sfxGame = gain(1);
  sfxIn.connect(sfxComp);
  sfxComp.connect(sfxGame);
  sfxGame.connect(effects);
  const uiIn = gain(dbToGain(AUDIO.UI_TRIM));
  uiIn.connect(master);

  const ambience = gain(sliderGain(v.ambience) * dbToGain(AUDIO.AMB_TRIM));
  ambience.connect(master);
  const ambGame = gain(1);
  ambGame.connect(ambience);
  const duck = gain(1);
  duck.connect(ambGame);
  const tunnel = filt('lowpass', ENGINE_MIX.buildChain.tunnel);
  tunnel.connect(duck);
  const ambIn = gain(1);
  ambIn.connect(tunnel);

  const music = gain(musicGain(v.music));
  music.connect(master);
  const musicGame = gain(1);
  musicGame.connect(music);
  const musicDuck = gain(1);
  musicDuck.connect(musicGame);
  const musicGate = gain(1);
  musicGate.connect(musicDuck);
  return { nodes, master, effects, ambience, sfxIn, uiIn, ambIn, sfxGame, ambGame, duck, tunnel, runOverLp, music, musicGame, musicDuck, musicGate };
}

/**
 * The game's single AudioContext and mixer (M3). Created lazily on the first user gesture,
 * never before. Owns a 24-voice pool (7 reserved for the beds) with priority stealing, a
 * per-ID rate limit, a per-frame start cap and ambience ducking. Pausing fades the game
 * buses but keeps the context running for UI sounds; the context is suspended only when the
 * tab is hidden or after AUDIO.PAUSE_SUSPEND_S paused.
 *
 * M3.5: one continuous music bed per context, on its own bus under master. It starts with the
 * context, never restarts with a run, sits 6 dB lower while paused, fades out before the idle
 * suspend and when the tab is hidden, and stops making notes while sound or its volume is off.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private chain: Chain | null = null;
  private bank: NoiseBank | null = null;
  private amb: Ambience | null = null;
  private music: Music | null = null;
  /** Music scheduler running (sound on, master and music volume above 0). */
  private musicOn = false;
  /** The pre-suspend idle fade has taken the music out (pause only). */
  private musicIdle = false;
  private musicPreviewUntil = 0;
  private readonly voices: Voice[] = [];
  private readonly lastStart = new Map<SoundId, number>();
  private readonly rng = createRng(0xa0d10);
  private readonly vol: AudioVolumes = { master: AUDIO.VOL_MASTER, effects: AUDIO.VOL_EFFECTS, ambience: AUDIO.VOL_AMBIENCE, music: MUSIC.VOL_DEFAULT };
  private enabled = true;
  private paused = false;
  private hidden = false;
  private pausedFor = 0;
  private startsThisFrame = 0;
  private bedTimer = 0;
  private nextBeat = 0;
  private duckDb = 0;
  private duckUntil = 0;
  private ambPreviewUntil = 0;
  private over = false;
  private contexts = 0;
  private played = 0;
  private dropped = 0;
  /** True when the browser can't give us an AudioContext (Settings shows "unavailable"). */
  unavailable = false;

  constructor(private readonly factory: AudioFactory) {}

  get context(): AudioContext | null {
    return this.ctx;
  }

  get counters(): AudioCounters {
    let nodes = this.chain ? this.chain.nodes.length : 0;
    if (this.amb) nodes += this.amb.nodes.length;
    if (this.music) nodes += this.music.nodeCount;
    for (const v of this.voices) nodes += v.graph.nodes.length;
    return {
      contexts: this.contexts,
      voices: this.voices.length,
      beds: this.amb ? Ambience.RESERVED : 0,
      nodes,
      played: this.played,
      dropped: this.dropped,
      state: this.ctx ? this.ctx.state : 'none',
      enabled: this.enabled,
      busSfx: this.chain ? this.chain.sfxGame.gain.value : 0,
      busAmb: this.chain ? this.chain.ambGame.gain.value : 0,
      busMusic: this.chain ? this.chain.musicGame.gain.value : 0,
      musicVoices: this.music ? this.music.state.voices : 0,
      music: this.music ? this.music.state : null,
    };
  }

  /** Call from a user gesture. Creates the context the first time (if sound is on), resumes it after. */
  unlock(): void {
    if (this.unavailable || !this.enabled) return;
    if (!this.ctx) {
      let ctx: AudioContext | null = null;
      try {
        ctx = this.factory();
      } catch {
        ctx = null;
      }
      if (!ctx) {
        this.unavailable = true;
        return;
      }
      this.ctx = ctx;
      this.contexts++;
      this.chain = buildChain(ctx, this.vol, this.enabled);
      this.bank = new NoiseBank(ctx);
      this.amb = new Ambience(ctx, this.bank, this.chain.ambIn, this.chain.sfxIn);
      this.music = new Music(ctx, this.bank, this.chain.musicGate);
      // Music fades in from the unlocking gesture (PM AC 46).
      this.chain.musicGate.gain.value = 0;
      this.musicOn = this.musicActive();
      if (this.musicOn) this.ramp(this.chain.musicGate.gain, 1, MUSIC.START_FADE_S);
      if (this.paused) this.setPaused(true);
    }
    this.activity();
    this.wake();
  }

  private wake(): void {
    const ctx = this.ctx;
    if (!ctx || this.hidden) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => undefined);
    }
  }

  /**
   * Player activity while paused (gesture, UI sound, preview, sound toggle) restarts the idle
   * timer, so the context only suspends after PAUSE_SUSPEND_S of real inactivity and never
   * thrashes between suspended and running under a stream of menu input (PM §3.8 rule 3).
   */
  private activity(): void {
    if (!this.paused) return;
    this.pausedFor = 0;
    this.restoreIdleMusic();
  }

  /** Activity after the idle fade began: bring the paused music back over 2 s (PM AC 48). */
  private restoreIdleMusic(): void {
    if (!this.musicIdle) return;
    this.musicIdle = false;
    const c = this.chain;
    if (c && !this.hidden) this.ramp(c.musicGame.gain, this.paused ? musicPaused() : 1, MUSIC.SHOW_FADE_S);
  }

  private musicActive(): boolean {
    return this.enabled && this.vol.master > 0 && this.vol.music > 0;
  }

  /** Big-cue music duck: −4 dB within 0.2 s, hold, recover over 2 s. Re-triggers extend, never deepen. */
  private duckMusic(): void {
    const c = this.chain;
    const ctx = this.ctx;
    if (!c || !ctx) return;
    const now = ctx.currentTime;
    const p = c.musicDuck.gain;
    p.cancelScheduledValues(now);
    p.setTargetAtTime(dbToGain(MUSIC.DUCK_DB), now, MUSIC.DUCK_ATTACK_S / ENGINE_MIX.duckMusic.targetTimeConstant);
    p.setTargetAtTime(1, now + MUSIC.DUCK_ATTACK_S + MUSIC.DUCK_HOLD_S, MUSIC.DUCK_RELEASE_S / ENGINE_MIX.duckMusic.targetTimeConstant2);
  }

  /** A UI sound or preview: wake (unless hidden) and restart the paused idle timer. */
  private holdAwake(): void {
    this.activity();
    this.wake();
  }

  private sleep(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    ctx.suspend().catch(() => undefined);
  }

  private ramp(p: AudioParam, to: number, seconds: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(to, t, Math.max(0.001, seconds / 3));
  }

  setEnabled(on: boolean): void {
    if (on === this.enabled) return;
    this.enabled = on;
    this.activity();
    if (on) this.unlock();
    const c = this.chain;
    if (!c) return;
    this.ramp(c.master.gain, on ? sliderGain(this.vol.master) : 0, on ? AUDIO.UNMUTE_FADE_S : AUDIO.MUTE_FADE_S);
    if (!on) this.stopVoices(AUDIO.MUTE_FADE_S);
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  setVolumes(v: AudioVolumes): void {
    this.vol.master = v.master;
    this.vol.effects = v.effects;
    this.vol.ambience = v.ambience;
    this.vol.music = v.music;
    const c = this.chain;
    if (!c) return;
    const tau = AUDIO.SLIDER_TAU * ENGINE_MIX.setVolumes.tau;
    if (this.enabled) this.ramp(c.master.gain, sliderGain(v.master), tau);
    this.ramp(c.effects.gain, sliderGain(v.effects), tau);
    this.ramp(c.ambience.gain, sliderGain(v.ambience) * dbToGain(AUDIO.AMB_TRIM), tau);
    this.ramp(c.music.gain, musicGain(v.music), tau);
  }

  /** Slider tick while dragging: master/effects play a pitched tick on that bus; ambience and music lift their bed briefly (even while paused). */
  preview(kind: SliderKind, value: number): void {
    if (!this.chain || !this.ctx) return;
    if (kind === 'music') {
      this.musicPreviewUntil = this.ctx.currentTime + ENGINE_MIX.preview.musicPreviewUntil;
      this.holdAwake();
      if (this.paused && !this.hidden) this.ramp(this.chain.musicGame.gain, 1, ENGINE_MIX.preview.rampSeconds);
      return;
    }
    if (kind === 'ambience') {
      this.ambPreviewUntil = this.ctx.currentTime + ENGINE_MIX.preview.ambPreviewUntil;
      this.holdAwake();
      if (this.paused) this.ramp(this.chain.ambGame.gain, 1, ENGINE_MIX.preview.rampSeconds2);
      return;
    }
    this.play('uiSlider', { i: value }, 0, 0, kind === 'effects' ? this.chain.effects : this.chain.uiIn);
  }

  /** Pause fades the game buses (sfx + ambience); UI sounds keep working. */
  setPaused(p: boolean): void {
    this.paused = p;
    this.pausedFor = 0;
    const idle = this.musicIdle;
    this.musicIdle = false;
    const c = this.chain;
    if (!c) return;
    if (!this.hidden) this.ramp(c.musicGame.gain, p ? musicPaused() : 1, idle ? MUSIC.SHOW_FADE_S : MUSIC.PAUSE_FADE_S);
    if (p) {
      this.ramp(c.sfxGame.gain, 0, AUDIO.PAUSE_FADE_S);
      this.ramp(c.ambGame.gain, 0, AUDIO.PAUSE_FADE_S);
    } else {
      this.wake();
      this.ramp(c.sfxGame.gain, 1, AUDIO.RESUME_FADE_S);
      if (!this.over) this.ramp(c.ambGame.gain, 1, AUDIO.RESUME_FADE_S);
    }
  }

  setHidden(h: boolean): void {
    this.hidden = h;
    if (h) {
      // Suspending freezes audio time: cut in-flight voices and the pause fade now, or their tails replay on return (PM edge cases 9, 10).
      const c = this.chain;
      const ctx = this.ctx;
      this.stopVoices(0);
      if (c && ctx && this.paused) {
        for (const p of [c.sfxGame.gain, c.ambGame.gain]) {
          p.cancelScheduledValues(ctx.currentTime);
          p.setValueAtTime(0, ctx.currentTime);
        }
      }
      // Music: out within 0.1 s; its voices keep their place (audio time freezes while suspended).
      if (c) this.ramp(c.musicGame.gain, 0, MUSIC.HIDE_FADE_S);
      this.sleep();
    } else if (!(this.paused && this.pausedFor >= AUDIO.PAUSE_SUSPEND_S)) {
      this.wake();
      const c = this.chain;
      if (c && !this.musicIdle) this.ramp(c.musicGame.gain, this.paused ? musicPaused() : 1, MUSIC.SHOW_FADE_S);
    }
  }

  /** Run over: the beds and heartbeat fade out under the run-over stinger. */
  runOver(): void {
    this.over = true;
    const c = this.chain;
    if (!c) return;
    this.ramp(c.ambGame.gain, 0, AUDIO.RUN_OVER_FADE_S);
    this.amb?.silenceCarried();
  }

  /** Quit to title: everything game-side fades quickly. */
  quit(): void {
    this.over = true;
    const c = this.chain;
    if (!c) return;
    this.ramp(c.ambGame.gain, 0, AUDIO.QUIT_FADE_S);
    this.amb?.silenceCarried();
    this.stopVoices(AUDIO.QUIT_FADE_S);
  }

  /** A run (re)starts: clear one-shots, restore the game buses. */
  startRun(): void {
    this.over = false;
    this.nextBeat = 0;
    this.lastStart.clear();
    const c = this.chain;
    if (!c) return;
    this.stopVoices(AUDIO.STEAL_FADE_S);
    this.ramp(c.runOverLp.frequency, ENGINE_MIX.startRun.rampTo, ENGINE_MIX.startRun.rampSeconds);
    if (!this.paused) {
      this.ramp(c.sfxGame.gain, 1, AUDIO.RESUME_FADE_S);
      this.ramp(c.ambGame.gain, 1, AUDIO.RESUME_FADE_S);
    }
  }

  private stopVoices(fade: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    for (const v of this.voices) if (!v.stolen) this.fadeVoice(v, ctx.currentTime, fade);
  }

  private fadeVoice(v: Voice, now: number, fade: number): void {
    v.stolen = true;
    const g = v.graph.out.gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(0, now, Math.max(ENGINE_MIX.fadeVoice.maxValues, fade / ENGINE_MIX.fadeVoice.maxValues2));
    const end = now + fade + ENGINE_MIX.fadeVoice.end;
    for (const s of v.graph.sources) {
      try {
        s.stop(end);
      } catch {
        // already stopped
      }
    }
    v.end = Math.min(v.end, end);
  }

  /** Ambience duck: deepest active duck wins, floor −9 dB. */
  duck(db: number, a: number, h: number, r: number): void {
    const c = this.chain;
    const ctx = this.ctx;
    if (!c || !ctx) return;
    const now = ctx.currentTime;
    const d = Math.max(ENGINE_MIX.duck.dMaxValues, db);
    if (now < this.duckUntil && d >= this.duckDb) return;
    this.duckDb = d;
    this.duckUntil = now + a + h;
    const p = c.duck.gain;
    p.cancelScheduledValues(now);
    p.setTargetAtTime(dbToGain(d), now, Math.max(ENGINE_MIX.duck.maxValues, a / ENGINE_MIX.duck.maxValues2));
    p.setTargetAtTime(1, now + a + h, Math.max(ENGINE_MIX.duck.maxValues3, r / ENGINE_MIX.duck.maxValues4));
  }

  /**
   * Play a one-shot. `pan` −1..1, `delay` seconds. Returns false if it was dropped
   * (sound off, no context, no registered recipe, rate-limited, frame cap, or every voice outranks it).
   */
  play(id: SoundId, params: SoundParams = {}, pan = 0, delay = 0, dest?: AudioNode): boolean {
    const ctx = this.ctx;
    const c = this.chain;
    const bank = this.bank;
    if (!ctx || !c || !bank || !this.enabled || this.vol.master <= 0) return false;
    const def = sound(id);
    if (!def) return false;
    if (def.bus === 'sfx' && (this.paused || this.hidden) && !dest) return false;
    const now = ctx.currentTime;
    const at = now + Math.max(0, delay);
    const last = this.lastStart.get(id);
    if (last !== undefined && Math.abs(at - last) * 1000 < AUDIO.SAME_ID_MS) {
      this.dropped++;
      return false;
    }
    if (this.startsThisFrame >= AUDIO.MAX_STARTS_PER_FRAME) {
      this.dropped++;
      return false;
    }
    if (def.bus === 'ui' || dest) this.holdAwake();
    // Per-sound cap: steal the oldest of the same ID.
    let same = 0;
    let oldestSame: Voice | null = null;
    for (const v of this.voices) {
      if (v.stolen || v.id !== id) continue;
      same++;
      if (!oldestSame || v.start < oldestSame.start) oldestSame = v;
    }
    if (same >= def.max && oldestSame) this.fadeVoice(oldestSame, now, AUDIO.STEAL_FADE_S);
    // Global cap (beds reserved): steal the lowest priority, oldest first; drop if all outrank us.
    const cap = AUDIO.MAX_VOICES - Ambience.RESERVED;
    let live = 0;
    let victim: Voice | null = null;
    for (const v of this.voices) {
      if (v.stolen) continue;
      live++;
      if (!victim || v.prio < victim.prio || (v.prio === victim.prio && v.start < victim.start)) victim = v;
    }
    if (live >= cap) {
      if (!victim || victim.prio > def.prio) {
        this.dropped++;
        return false;
      }
      this.fadeVoice(victim, now, AUDIO.STEAL_FADE_S);
    }
    const to = dest ?? (def.bus === 'ui' ? c.uiIn : c.sfxIn);
    const g = new VoiceGraph(ctx, bank, this.rng, to, pan);
    def.build(g, params, at);
    if (g.end <= at) g.end = at + ENGINE_MIX.play.end;
    this.voices.push({ id, prio: def.prio, start: at, end: g.end, graph: g, stolen: false });
    this.lastStart.set(id, at);
    this.startsThisFrame++;
    this.played++;
    if (def.duck) this.duck(def.duck[0], def.duck[1], def.duck[2], def.duck[3]);
    if (MUSIC_DUCK.has(id)) this.duckMusic();
    return true;
  }

  /** Once per rendered frame: drive the beds (≤ 30 Hz) and the music scheduler, schedule heartbeats, reap finished voices. */
  update(scene: AudioScene | null, dt: number): void {
    this.startsThisFrame = 0;
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    this.reap(now);
    if (this.paused) {
      this.pausedFor += dt;
      // Music fades out over the last IDLE_FADE_S before the idle suspend (PM AC 48).
      if (!this.musicIdle && this.pausedFor >= AUDIO.PAUSE_SUSPEND_S - MUSIC.IDLE_FADE_S && this.chain) {
        this.musicIdle = true;
        this.musicPreviewUntil = 0;
        this.ramp(this.chain.musicGame.gain, 0, MUSIC.IDLE_FADE_S);
      }
      if (this.pausedFor >= AUDIO.PAUSE_SUSPEND_S && ctx.state === 'running') this.sleep();
      if (this.ambPreviewUntil > 0 && now > this.ambPreviewUntil && this.chain) {
        this.ambPreviewUntil = 0;
        this.ramp(this.chain.ambGame.gain, 0, AUDIO.PAUSE_FADE_S);
      }
      if (this.musicPreviewUntil > 0 && now > this.musicPreviewUntil && this.chain) {
        this.musicPreviewUntil = 0;
        if (!this.musicIdle && !this.hidden) this.ramp(this.chain.musicGame.gain, musicPaused(), MUSIC.PAUSE_FADE_S);
      }
    }
    if (this.music && this.chain) {
      const on = this.musicActive();
      if (on !== this.musicOn) {
        this.musicOn = on;
        this.ramp(this.chain.musicGate.gain, on ? 1 : 0, on ? MUSIC.GATE_FADE_S : AUDIO.MUTE_FADE_S);
      }
      this.music.update(now, on);
    }
    if (!scene || !this.amb || !this.chain) return;
    this.bedTimer += dt;
    if (this.bedTimer >= 1 / 30) {
      this.bedTimer = 0;
      this.amb.apply(scene, now < this.ambPreviewUntil);
      this.chain.tunnel.frequency.setTargetAtTime(scene.tunnel, now, AUDIO.BED_TAU);
    }
    if (scene.heartbeat > 0 && !this.paused && !this.over && this.enabled) {
      if (this.nextBeat < now) this.nextBeat = now + ENGINE_MIX.update.nextBeat;
      while (this.nextBeat < now + ENGINE_MIX.update.n) {
        this.play('heartbeat', {}, 0, this.nextBeat - now);
        this.nextBeat += 60 / scene.heartbeat;
      }
    } else this.nextBeat = 0;
  }

  private reap(now: number): void {
    const vs = this.voices;
    let w = 0;
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i];
      if (!v) continue;
      if (now > v.end + ENGINE_MIX.reap.n) {
        for (const n of v.graph.nodes) n.disconnect();
        continue;
      }
      vs[w++] = v;
    }
    vs.length = w;
  }

  dispose(): void {
    for (const v of this.voices) for (const n of v.graph.nodes) n.disconnect();
    this.voices.length = 0;
    this.amb?.dispose();
    this.amb = null;
    this.music?.dispose();
    this.music = null;
    if (this.chain) for (const n of this.chain.nodes) n.disconnect();
    this.chain = null;
    this.bank = null;
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx) ctx.close().catch(() => undefined);
  }
}

export interface OfflineLevel {
  id: string;
  peakDb: number;
  /** Loudest 100 ms window (one-shots are mostly silence). */
  rmsDb: number;
  /** M3.5: whole-render RMS after the first OFFLINE_SETTLE_S (beds and music). */
  avgDb: number;
  /** M3.5: longest stretch below −60 dBFS (s), after the settle time. */
  maxSilenceS: number;
  /** M3.5: largest sample-to-sample jump (dBFS of |Δ|), a click detector. */
  maxStepDb: number;
}

export type OfflineId = SoundId | 'bed:fire' | 'bed:calm' | 'bed:music';

const OFFLINE_SETTLE_S = 4;

/** Scene inputs for the offline bed renders: right at the fire, and a calm run with the fire ~30 m behind. */
const BED_FIRE: SceneInput = { foxX: 0, foxVx: 12, grounded: true, inWater: false, surface: 'grass', fireGap: 2, exposure: 1, wind: 2.5, windSwell: 0, waterX: null, carrying: true, emberLife: 20, heatHigh: false, heat: 0.5, speed: 1, ...PINE_PRESENTATION.ambience };
const BED_CALM: SceneInput = { ...BED_FIRE, foxVx: 8, fireGap: 30, exposure: 0, carrying: false, heat: 0, speed: 0.3 };

/**
 * Offline render check (Playwright): renders one sound, a bed (near-fire or calm) or the music
 * through the same master chain at default volumes and reports peak, RMS, silence and click
 * measures (dBFS). Music renders through its real scheduler, planned for the whole duration.
 */
export async function renderSoundOffline(id: OfflineId, params: SoundParams = {}, seconds = 3): Promise<OfflineLevel> {
  const sr = 48000;
  const ctx = new OfflineAudioContext(2, Math.floor(sr * seconds), sr);
  const chain = buildChain(ctx, { master: AUDIO.VOL_MASTER, effects: AUDIO.VOL_EFFECTS, ambience: AUDIO.VOL_AMBIENCE, music: MUSIC.VOL_DEFAULT }, true);
  const bank = new NoiseBank(ctx);
  const rng = createRng(0xa0d10);
  if (id === 'bed:fire' || id === 'bed:calm') {
    const amb = new Ambience(ctx, bank, chain.ambIn, chain.sfxIn);
    amb.apply(updateScene(id === 'bed:fire' ? BED_FIRE : BED_CALM, createScene()), false);
  } else if (id === 'bed:music') {
    new Music(ctx, bank, chain.musicGate).plan(seconds);
  } else {
    const def = sound(id);
    if (def) def.build(new VoiceGraph(ctx, bank, rng, def.bus === 'ui' ? chain.uiIn : chain.sfxIn, 0), params, 0.05);
  }
  const buf = await ctx.startRendering();
  let peak = 0;
  let best = 0;
  let step = 0;
  let sum = 0;
  let count = 0;
  const win = Math.floor(sr * 0.1);
  const settle = Math.min(Math.floor(sr * OFFLINE_SETTLE_S), Math.floor(buf.length / 2));
  const L = buf.getChannelData(0);
  const R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
  let acc = 0;
  for (let i = 0; i < L.length; i++) {
    const l = L[i] ?? 0;
    const r = R[i] ?? 0;
    peak = Math.max(peak, Math.abs(l), Math.abs(r));
    if (i > 0) step = Math.max(step, Math.abs(l - (L[i - 1] ?? 0)), Math.abs(r - (R[i - 1] ?? 0)));
    const e = (l * l + r * r) / 2;
    acc += e;
    if (i >= win) {
      const lo = L[i - win] ?? 0;
      const ro = R[i - win] ?? 0;
      acc -= (lo * lo + ro * ro) / 2;
    }
    if (i >= win - 1 && acc > best) best = acc;
    if (i >= settle) {
      sum += e;
      count++;
    }
  }
  const rms = Math.sqrt(Math.max(0, best) / win);
  const avg = Math.sqrt(count > 0 ? sum / count : 0);
  // Silence = consecutive 100 ms blocks (after the settle) more than 30 dB under the average.
  const floor = Math.max(avg * dbToGain(-30), dbToGain(-100));
  let quiet = 0;
  let maxQuiet = 0;
  for (let b = settle; b + win <= L.length; b += win) {
    let be = 0;
    for (let i = b; i < b + win; i++) be += ((L[i] ?? 0) ** 2 + (R[i] ?? 0) ** 2) / 2;
    quiet = Math.sqrt(be / win) < floor ? quiet + win : 0;
    maxQuiet = Math.max(maxQuiet, quiet);
  }
  return {
    id,
    peakDb: gainToDb(peak),
    rmsDb: gainToDb(rms),
    avgDb: gainToDb(avg),
    maxSilenceS: maxQuiet / sr,
    maxStepDb: gainToDb(step),
  };
}

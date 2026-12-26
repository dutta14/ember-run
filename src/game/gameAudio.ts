import { AudioEngine, type AudioCounters, type AudioVolumes } from '../audio/AudioEngine';
import { createScene, FollowerSteps, Footsteps, foxPan, stepDb, stingersFor, updateScene, windSwell, worldPan, type FollowerStepIn, type FollowerStepOut, type SceneInput, type Stinger } from '../audio/scene';
import { BIOME_PRESENTATION, mixPresentation } from '../biomes/presentation';
import { PINE_PRESENTATION } from '../biomes/pine/presentation';
import { BiomeSampler } from '../biomes/sampler';
import { PINE_ONLY } from '../biomes/schedule';
import { t } from '../copy';
import { SPECIES } from '../sim/species';
import { windTrend } from '../sim/weather';
import type { World } from '../sim/world';
import type { AppStore, VolumeKind } from '../ui/store';
import type { Feedback } from './feedback';
import { surfaceAt, type FeelCue } from './feel';
import type { Settings, SettingsSession } from './settings';

const VOLUME_KEYS = { master: 'volMaster', effects: 'volEffects', ambience: 'volAmbience', music: 'volMusic' } as const satisfies Record<VolumeKind, keyof Settings>;

function createAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  return Ctor ? new Ctor({ latencyHint: 'interactive' }) : null;
}

/**
 * The game's sound: the `AudioEngine` lifecycle (null with `?feel=0`), the sound and volume settings,
 * and the per-frame scene: fox and follower footsteps, the ambience input and cue stingers.
 */
export class GameAudio {
  private readonly engine: AudioEngine | null;
  private readonly footsteps = new Footsteps();
  private readonly followerSteps = new FollowerSteps();
  private readonly followerStepIn: FollowerStepIn[] = [];
  private readonly followerStepOut: FollowerStepOut[] = [];
  private readonly scene = createScene();
  private readonly sceneIn: SceneInput = {
    foxX: 0,
    foxVx: 0,
    grounded: true,
    inWater: false,
    surface: 'grass',
    fireGap: 99,
    exposure: 0,
    wind: 0,
    windSwell: 0,
    waterX: null,
    carrying: false,
    emberLife: 0,
    heatHigh: false,
    heat: 0,
    speed: 0,
    windDb: PINE_PRESENTATION.ambience.windDb,
    windHz: PINE_PRESENTATION.ambience.windHz,
  };
  /** Presentation sampler over `world.biomes`, rebuilt only for a new schedule (§4.3). */
  private biomes = new BiomeSampler(PINE_ONLY, BIOME_PRESENTATION, mixPresentation);
  private readonly stingerOut: Stinger[] = [];

  constructor(
    private readonly store: AppStore,
    private readonly session: SettingsSession,
    private readonly feedback: Feedback,
    on: boolean,
  ) {
    this.engine = on ? new AudioEngine(createAudioContext) : null;
    this.engine?.setEnabled(session.settings.sound);
    this.engine?.setVolumes(this.volumes());
  }

  get counters(): AudioCounters | null {
    return this.engine?.counters ?? null;
  }

  /** Every user gesture: create the AudioContext the first time (never before), resume it after. */
  unlock(): void {
    const a = this.engine;
    if (!a || a.unavailable) return;
    a.unlock();
    if (a.unavailable) this.store[1]('soundUnavailable', true);
  }

  /** M key: works on every screen. A toast while playing; elsewhere only the announcement. */
  toggle(nowMs: number): void {
    const on = !this.session.settings.sound;
    this.applySound(on);
    this.session.persist();
    const unavailable = this.engine?.unavailable ?? false;
    const state = on && unavailable ? 'unavailable' : on ? 'on' : 'off';
    if (this.store[0].screen === 'playing') this.feedback.sound(state, nowMs);
    else {
      const sr = state === 'on' ? t('toast.soundOn.sr') : state === 'off' ? t('toast.soundOff.sr') : t('toast.soundUnavailable');
      this.store[1]('announcement', (a) => ({ id: a.id + 1, text: sr }));
    }
  }

  setSound(on: boolean): void {
    this.applySound(on);
    this.session.save();
  }

  private applySound(on: boolean): void {
    this.session.settings.sound = on;
    this.store[1]('sound', on);
    const a = this.engine;
    if (!a) return;
    if (on) a.setEnabled(true);
    a.play(on ? 'uiToggleOn' : 'uiToggleOff');
    if (!on) a.setEnabled(false);
  }

  setVolume(kind: VolumeKind, v: number, commit: boolean): void {
    const settings = this.session.settings;
    const value = Math.max(0, Math.min(100, Math.round(v)));
    const key = VOLUME_KEYS[kind];
    settings[key] = value;
    this.store[1](key, value);
    this.engine?.setVolumes(this.volumes());
    if (!commit) return;
    this.session.save();
    if (settings.sound) this.engine?.preview(kind, value);
  }

  volumeTick(kind: VolumeKind, v: number): void {
    if (this.session.settings.sound) this.engine?.preview(kind, v);
  }

  private volumes(): AudioVolumes {
    const s = this.session.settings;
    return { master: s.volMaster, effects: s.volEffects, ambience: s.volAmbience, music: s.volMusic };
  }

  /** ui.click for menu buttons and toggles. */
  click(): void {
    this.engine?.play('uiClick');
  }

  setHidden(hidden: boolean): void {
    this.engine?.setHidden(hidden);
  }

  /** The run paused; a player's pause (not an auto-pause) also clicks. */
  pause(auto: boolean): void {
    this.engine?.setPaused(true);
    if (!auto) this.engine?.play('uiPause');
  }

  resume(): void {
    this.engine?.setPaused(false);
  }

  startRun(): void {
    this.footsteps.reset();
    this.followerSteps.reset();
    this.engine?.setPaused(false);
    this.engine?.startRun();
  }

  quit(): void {
    this.engine?.setPaused(false);
    this.engine?.quit();
  }

  runOver(): void {
    this.engine?.runOver();
  }

  /** A cue's stingers, panned from the fox. */
  stingers(c: FeelCue, foxX: number): void {
    const a = this.engine;
    if (!a) return;
    const out = this.stingerOut;
    out.length = 0;
    stingersFor(c, foxX, out);
    for (const s of out) a.play(s.id, s.params, s.x === null ? foxPan() : worldPan(s.x, foxX), s.delay);
  }

  /** One frame of sound. `frameDt` is the real (capped) frame time, used while the sim isn't stepping. */
  update(w: World, speed: number, heatHigh: boolean, simDt: number, frameDt: number): void {
    const a = this.engine;
    if (!a) return;
    const screen = this.store[0].screen;
    const live = screen === 'playing' && simDt > 0;
    if (live) {
      const step = this.footsteps.update(w.fox.vx, w.fox.grounded, simDt);
      const surface = surfaceAt(w, w.fox.x);
      if (step !== 0) a.play('step', { surface, front: step === 2, db: stepDb(w.fox.vx) }, foxPan());
      this.playFollowerSteps(a, w, simDt);
      this.fillScene(w, surface, speed, heatHigh);
      updateScene(this.sceneIn, this.scene);
    }
    a.update(live || screen === 'paused' ? this.scene : null, simDt > 0 ? simDt : frameDt);
  }

  /** S2: per-species follower footfalls and the deer brush rustle, panned to each animal. */
  private playFollowerSteps(a: AudioEngine, w: World, dt: number): void {
    const ins = this.followerStepIn;
    ins.length = 0;
    for (const r of w.followers.rabbits) {
      if (r.state !== 'following' && r.state !== 'committed') continue;
      const col = Math.floor(r.x);
      ins.push({ id: r.id, kind: r.kind, x: r.x, vx: r.vx, moving: Math.abs(r.x - r.prevX) > 1e-4, trampled: SPECIES[r.kind].trample !== null && w.fire.isTrampled(col) });
    }
    this.followerSteps.update(ins, w.fox.x, dt, this.followerStepOut);
    for (const o of this.followerStepOut) a.play(o.id, { surface: surfaceAt(w, o.x), db: o.db }, worldPan(o.x, w.fox.x));
  }

  private fillScene(w: World, surface: SceneInput['surface'], speed: number, heatHigh: boolean): void {
    const f = w.fox;
    const i = this.sceneIn;
    const front = w.frontX;
    let waterX: number | null = null;
    let best = Infinity;
    for (const r of w.refuges) {
      const cx = (r.def.x0 + r.def.x1) / 2;
      const d = Math.abs(cx - f.x);
      if (d < best) {
        best = d;
        waterX = cx;
      }
    }
    const carried = w.embers.carried;
    i.foxX = f.x;
    i.foxVx = f.vx;
    i.grounded = f.grounded;
    i.inWater = f.inWater;
    i.surface = surface;
    i.fireGap = f.x - front;
    i.exposure = f.exposure;
    i.wind = w.wind;
    i.windSwell = windSwell(windTrend(w.weather));
    i.waterX = waterX;
    i.carrying = carried !== null;
    i.emberLife = carried ? carried.life : 0;
    i.heatHigh = heatHigh;
    i.heat = f.heat;
    i.speed = speed;
    if (this.biomes.schedule !== w.biomes) this.biomes = new BiomeSampler(w.biomes, BIOME_PRESENTATION, mixPresentation);
    const amb = this.biomes.at(f.x).ambience;
    i.windDb = amb.windDb;
    i.windHz = amb.windHz;
  }

  dispose(): void {
    this.engine?.dispose();
  }
}

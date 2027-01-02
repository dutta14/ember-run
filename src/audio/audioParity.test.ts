import { describe, expect, it } from 'vitest';
import { SIM } from '../config/rules/engine';
import { PINE_PRESENTATION } from '../biomes/pine/presentation';
import { Autopilot } from '../game/autopilot';
import { Feel, surfaceAt } from '../game/feel';
import { SPECIES } from '../sim/species';
import { NO_INPUT, type GameEvent } from '../sim/types';
import { windTrend } from '../sim/weather';
import { World } from '../sim/world';
import { AudioEngine } from './AudioEngine';
import { FakeAudioContext } from './fakeAudio';
import {
  createScene,
  FollowerSteps,
  Footsteps,
  foxPan,
  stepDb,
  stingersFor,
  updateScene,
  windSwell,
  worldPan,
  type FollowerStepIn,
  type FollowerStepOut,
  type SceneInput,
  type Stinger,
} from './scene';
import type { SoundId, SoundParams } from './soundBank';
import { pendingRepin } from '../sim/pendingRepin.fixture';

/**
 * M9.97 audio parity (step 0). Drives the real audio engine on the fake context through every cue, the lifecycle, the
 * music bed and a seeded run's scene updates, and pins a hash per section of everything it asked of the graph: nodes
 * created, connections, parameter writes and schedules (values and times), source starts and stops, and the samples of
 * every buffer it filled. Moving a sound number into config must leave every hash alone. Never edit these hashes: if
 * one moves, a value or an order changed; find why.
 */

class Hash {
  private h = 0x811c9dc5;
  entries = 0;
  add(s: string): void {
    this.entries++;
    for (let i = 0; i < s.length; i++) {
      this.h ^= s.charCodeAt(i);
      this.h = Math.imul(this.h, 0x01000193) >>> 0;
    }
    this.h ^= 10;
    this.h = Math.imul(this.h, 0x01000193) >>> 0;
  }
  get hex(): string {
    return this.h.toString(16).padStart(8, '0');
  }
}

interface Rig {
  readonly engine: AudioEngine;
  ctx: FakeAudioContext | null;
  hash: Hash;
  advance(s: number, step?: number): void;
  buffers(): string;
}

/**
 * Decimal numbers in a trace line rounded to float32, as an `AudioParam` stores them. Transcendental maths (`Math.pow`,
 * `Math.cos`, `Math.log10`) can differ by an ulp between V8 builds (arm64 vs x64), which a hash of full doubles sees.
 */
const f32 = (line: string): string => line.replace(/-?\d+\.\d+(?:e[-+]?\d+)?|-?\d+e[-+]?\d+/g, (m) => String(Math.fround(Number(m))));

function rig(): Rig {
  const r: Rig = {
    engine: new AudioEngine(() => {
      const ctx = new FakeAudioContext();
      ctx.trace = (e) => r.hash.add(f32(e));
      r.ctx = ctx;
      return ctx.asContext();
    }),
    ctx: null,
    hash: new Hash(),
    advance(s, step = 1 / 30) {
      for (let t = 0; t < s - 1e-9; t += step) {
        if (r.ctx) r.ctx.currentTime += step;
        r.engine.update(null, step);
      }
    },
    buffers() {
      const h = new Hash();
      for (const b of r.ctx?.buffers ?? []) {
        const d = b.getChannelData();
        h.add(`${b.id}:${d.length}`);
        h.add(Array.from(new Uint32Array(d.buffer, d.byteOffset, d.length)).join(','));
      }
      return h.hex;
    },
  };
  return r;
}

const SOUND_IDS: readonly SoundId[] = [
  'step',
  'stepHoof',
  'stepThump',
  'trample',
  'jump',
  'land',
  'landHard',
  'landWater',
  'landClean',
  'dash',
  'dashDenied',
  'emberPick',
  'emberOutWater',
  'emberOutExpired',
  'emberDrop',
  'emberDenied',
  'firebreak',
  'fireStopped',
  'spotFire',
  'join',
  'lineFull',
  'owletChirp',
  'owletFull',
  'swoop',
  'plop',
  'shelterChord',
  'banked',
  'failed',
  'scatter',
  'stoneScrape',
  'smoulderHiss',
  'heartbeat',
  'closeCall',
  'runOver',
  'objective',
  'uiHover',
  'uiClick',
  'uiToggleOn',
  'uiToggleOff',
  'uiSlider',
  'uiPause',
];

const VARIANTS: readonly SoundParams[] = [
  {},
  { surface: 'ash', i: 0.7, index: 3, protected: true, front: true, db: -4 },
  { surface: 'water', i: 1, index: 5, db: 2 },
  { surface: 'grass', i: 0.2, index: 1 },
  { i: 37, index: 0, front: false, protected: false },
];

describe('audio parity (M9.97 step 0)', () => {
  it('unlock builds the same graph and fills the same buffers', () => {
    const r = rig();
    r.engine.unlock();
    r.advance(1);
    expect({
      graph: r.hash.hex,
      entries: r.hash.entries,
      buffers: r.buffers(),
    }).toEqual({ graph: '4776060b', entries: 582, buffers: '7e5d2a8a' });
  });

  it('every cue, in every parameter variant, makes the same graph and schedules', () => {
    const out: Record<string, string> = {};
    for (const id of SOUND_IDS) {
      const r = rig();
      r.engine.setVolumes({ master: 80, effects: 90, ambience: 0, music: 0 });
      r.engine.unlock();
      r.advance(0.5);
      r.hash = new Hash();
      VARIANTS.forEach((p, i) => {
        r.engine.play(id, p, i % 2 ? -0.3 : 0.3, i * 0.05);
        r.advance(0.6);
      });
      r.advance(3);
      out[id] = `${r.hash.hex}/${r.hash.entries}`;
    }
    expect(out).toEqual({
      step: '9633504a/444',
      stepHoof: '36f264fd/357',
      stepThump: 'c6fa94f9/281',
      trample: '92726008/315',
      jump: '0fb718f1/562',
      land: 'f68290d1/532',
      landHard: '729a2692/883',
      landWater: '1c2ec987/435',
      landClean: '22e7c49f/255',
      dash: '3e8f747b/195',
      dashDenied: '3d4cd682/170',
      emberPick: '00efd077/1065',
      emberOutWater: 'ebcd5325/265',
      emberOutExpired: '968ccc67/170',
      emberDrop: '3eb6e2bd/1365',
      emberDenied: '31d2bf61/140',
      firebreak: '9319001c/904',
      fireStopped: '56d448f0/479',
      spotFire: 'b3b6d303/725',
      join: '8be712d6/265',
      lineFull: '1557353d/261',
      owletChirp: 'fd8e20b4/205',
      owletFull: '04267f7f/120',
      swoop: 'f55e26a3/490',
      plop: 'e667de4c/255',
      shelterChord: '3ee867bd/488',
      banked: '6d55c653/1708',
      failed: 'ba994dd7/320',
      scatter: '1384ea45/1020',
      stoneScrape: '461eb5c6/795',
      smoulderHiss: 'a92f965b/887',
      heartbeat: 'b4c9b7ce/340',
      closeCall: '348bfc6b/538',
      runOver: '98f36551/268',
      objective: 'e01a0560/744',
      uiHover: '1f7e98af/140',
      uiClick: '9fc77622/245',
      uiToggleOn: 'a53be26d/185',
      uiToggleOff: 'a84069f9/185',
      uiSlider: '85c2de82/110',
      uiPause: '9abab6b3/170',
    });
  });

  it('under voice pressure, the same voices are stolen, dropped and kept (priorities, caps, per-frame starts)', () => {
    const r = rig();
    const e = r.engine;
    e.setVolumes({ master: 100, effects: 100, ambience: 0, music: 0 });
    e.unlock();
    r.advance(0.5);
    r.hash = new Hash();
    for (let round = 0; round < 6; round++) {
      for (let k = 0; k < SOUND_IDS.length; k += 10) {
        for (const id of SOUND_IDS.slice(k, k + 10)) e.play(id, VARIANTS[round % VARIANTS.length], 0, 0);
        r.advance(0.06);
      }
    }
    for (const id of SOUND_IDS) {
      for (let k = 0; k < 4; k++) {
        e.play(id, VARIANTS[k], 0, 0);
        r.advance(0.06);
      }
    }
    r.advance(3);
    const { played, dropped, voices } = e.counters;
    expect({ played, dropped, voices, audio: `${r.hash.hex}/${r.hash.entries}` }).toEqual({ played: 331, dropped: 79, voices: 0, audio: '3a24522b/34696' });
  });

  it('footsteps keep the same gait across a speed sweep', () => {
    const r = rig();
    const e = r.engine;
    e.setVolumes({ master: 100, effects: 100, ambience: 0, music: 0 });
    e.unlock();
    r.advance(0.5);
    r.hash = new Hash();
    const steps = new Footsteps();
    const dt = 1 / 60;
    for (let v = -4; v <= 14; v += 0.05) {
      for (let f = 0; f < 6; f++) {
        const step = steps.update(v, f !== 5, dt);
        if (step !== 0) e.play('step', { surface: 'grass', front: step === 2, db: stepDb(v) }, foxPan());
        r.advance(dt, dt);
      }
    }
    expect(`${r.hash.hex}/${r.hash.entries}`).toBe('431d1123/14273');
  });

  it('the lifecycle (pause, previews, hidden, duck, run over, restart, mute, volumes, idle suspend) is unchanged', () => {
    const r = rig();
    const e = r.engine;
    e.unlock();
    r.advance(2);
    e.play('emberPick');
    e.duck(-6, 0.05, 0.3, 0.8);
    r.advance(0.5);
    e.duck(-3, 0.05, 0.2, 0.5);
    e.play('closeCall');
    r.advance(1);
    e.setPaused(true);
    e.play('uiPause');
    for (const k of ['master', 'effects', 'ambience', 'music'] as const) {
      e.preview(k, 60);
      r.advance(0.4);
    }
    e.setVolumes({ master: 50, effects: 70, ambience: 40, music: 30 });
    r.advance(1);
    e.setHidden(true);
    r.advance(1);
    e.setHidden(false);
    r.advance(1);
    r.advance(35, 0.25);
    e.play('uiClick');
    r.advance(1);
    e.setPaused(false);
    e.runOver();
    r.advance(2);
    e.startRun();
    r.advance(1);
    e.setEnabled(false);
    r.advance(1);
    e.setEnabled(true);
    r.advance(1);
    e.setVolumes({ master: 100, effects: 100, ambience: 100, music: 0 });
    r.advance(1);
    e.quit();
    r.advance(1);
    e.dispose();
    expect(`${r.hash.hex}/${r.hash.entries}`).toBe('e3c56146/2296');
  });

  it('the music bed makes the same notes over three minutes', () => {
    const r = rig();
    r.engine.setVolumes({ master: 100, effects: 0, ambience: 0, music: 100 });
    r.engine.unlock();
    r.advance(200);
    expect(`${r.hash.hex}/${r.hash.entries}`).toBe('9a4850e9/4132');
  });

  it.skipIf(pendingRepin('audioParity › seeded run'))('a seeded run (footsteps, follower foley, stingers, scene and ambience) is unchanged', () => {
    const r = rig();
    const e = r.engine;
    e.setVolumes({ master: 100, effects: 100, ambience: 100, music: 0 });
    e.unlock();
    const world = new World({
      seed: 20261225,
      completedObjectives: [],
      feel: true,
    });
    const pilot = new Autopilot({
      refuge: 0,
      backburnOffset: 12,
      mode: 'stay',
      holdS: 1,
    });
    const feel = new Feel();
    feel.reset(world.fox);
    e.startRun();
    const footsteps = new Footsteps();
    const followerSteps = new FollowerSteps();
    const stepIn: FollowerStepIn[] = [];
    const stepOut: FollowerStepOut[] = [];
    const stingers: Stinger[] = [];
    const scene = createScene();
    const sceneIn: SceneInput = {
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
    const STEPS = [2, 3, 2, 1];
    const events: GameEvent[] = [];
    let cues = 0;
    for (let frame = 0; frame < 2400 && !world.over; frame++) {
      const steps = STEPS[frame % STEPS.length] ?? 1;
      const dt = steps * SIM.DT;
      events.length = 0;
      for (let i = 0; i < steps; i++) {
        world.step(frame < 2300 ? pilot.next(world) : NO_INPUT);
        events.push(...world.drainEvents());
      }
      const f = feel.update(world, events, dt);
      for (const c of f.cues) {
        stingers.length = 0;
        stingersFor(c, world.fox.x, stingers);
        for (const s of stingers) e.play(s.id, s.params, s.x === null ? foxPan() : worldPan(s.x, world.fox.x), s.delay);
        cues++;
      }
      const fox = world.fox;
      const surface = surfaceAt(world, fox.x);
      const step = footsteps.update(fox.vx, fox.grounded, dt);
      if (step !== 0) e.play('step', { surface, front: step === 2, db: stepDb(fox.vx) }, foxPan());
      stepIn.length = 0;
      for (const a of world.followers.rabbits) {
        if (a.state !== 'following' && a.state !== 'committed') continue;
        stepIn.push({
          id: a.id,
          kind: a.kind,
          x: a.x,
          vx: a.vx,
          moving: Math.abs(a.x - a.prevX) > 1e-4,
          trampled: SPECIES[a.kind].trample !== null && world.fire.isTrampled(Math.floor(a.x)),
        });
      }
      followerSteps.update(stepIn, fox.x, dt, stepOut);
      for (const o of stepOut) e.play(o.id, { surface: surfaceAt(world, o.x), db: o.db }, worldPan(o.x, fox.x));
      let waterX: number | null = null;
      let best = Infinity;
      for (const q of world.refuges) {
        const cx = (q.def.x0 + q.def.x1) / 2;
        const d = Math.abs(cx - fox.x);
        if (d < best) {
          best = d;
          waterX = cx;
        }
      }
      const carried = world.embers.carried;
      Object.assign(sceneIn, {
        foxX: fox.x,
        foxVx: fox.vx,
        grounded: fox.grounded,
        inWater: fox.inWater,
        surface,
        fireGap: fox.x - world.frontX,
        exposure: fox.exposure,
        wind: world.wind,
        windSwell: windSwell(windTrend(world.weather)),
        waterX,
        carrying: carried !== null,
        emberLife: carried ? carried.life : 0,
        heatHigh: f.heatHigh,
        heat: fox.heat,
        speed: f.speed,
      });
      updateScene(sceneIn, scene);
      if (r.ctx) r.ctx.currentTime += dt;
      e.update(scene, dt);
    }
    expect({
      cues,
      steps: world.steps,
      audio: `${r.hash.hex}/${r.hash.entries}`,
    }).toEqual({ cues: 36, steps: 4800, audio: '8f2f9e47/131021' });
  });
});

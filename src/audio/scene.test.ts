import { PINE_PRESENTATION } from '../biomes/pine/presentation';
import { AUDIO } from '../config/sound/mix';
import { FOLLOWER_FOLEY, SOUND_SCENE } from '../config/sound/scene';
import type { FeelCue } from '../game/feel';
import { createScene, fireNearness, FollowerSteps, Footsteps, stepDb, stingersFor, updateScene, windSwell, worldPan, type FollowerStepIn, type FollowerStepOut, type SceneInput, type Stinger } from './scene';

const base: SceneInput = {
  foxX: 100,
  foxVx: 8,
  grounded: true,
  inWater: false,
  surface: 'grass',
  fireGap: 30,
  exposure: 0,
  wind: 2.5,
  windSwell: 0,
  waterX: null,
  carrying: false,
  emberLife: 0,
  heatHigh: false,
  heat: 0,
  speed: 0,
  ...PINE_PRESENTATION.ambience,
};

const scene = (patch: Partial<SceneInput>) => updateScene({ ...base, ...patch }, createScene());

function sounds(c: FeelCue): Stinger[] {
  const out: Stinger[] = [];
  stingersFor(c, 100, out);
  return out;
}

describe('audio scene', () => {
  it('makes fire nearness 1 at the fox and 0 beyond the silent distance', () => {
    expect(fireNearness(0, 0)).toBe(1);
    expect(fireNearness(AUDIO.FIRE_SILENT_M, 0)).toBe(0);
    expect(fireNearness(AUDIO.FIRE_SILENT_M, 0.6)).toBe(0.6);
  });

  it('raises the roar and crackle as the fire closes in, silencing them when far away', () => {
    const far = scene({ fireGap: AUDIO.FIRE_SILENT_M + 10 });
    const near = scene({ fireGap: 3 });
    expect(far.roar).toBe(0);
    expect(far.crackleSparse + far.crackleDense).toBe(0);
    expect(near.roar).toBeGreaterThan(0);
    expect(near.crackleDense).toBeGreaterThan(near.crackleSparse);
  });

  it('pans the fire from behind the fox toward centre as it nears', () => {
    expect(scene({ fireGap: 3 }).firePan).toBeGreaterThan(scene({ fireGap: 40 }).firePan);
  });

  it('never hard-pans a world sound', () => {
    expect(Math.abs(worldPan(-1000, 100))).toBeLessThanOrEqual(AUDIO.PAN_MAX);
    expect(Math.abs(worldPan(1000, 100))).toBeLessThanOrEqual(AUDIO.PAN_MAX);
    expect(worldPan(100 + SOUND_SCENE.VIEW_M * (0.5 - SOUND_SCENE.FOX_SX), 100)).toBeCloseTo(0);
  });

  it('plays the stream only when one is near, louder when the fox stands in it', () => {
    expect(scene({ waterX: null }).water).toBe(0);
    expect(scene({ waterX: 400 }).water).toBe(0);
    expect(scene({ waterX: 104, inWater: true }).water).toBeGreaterThan(scene({ waterX: 104 }).water);
  });

  it('starts the heartbeat and the heat tunnel only while heat is high', () => {
    expect(scene({ heatHigh: false, heat: 0.9 }).heartbeat).toBe(0);
    const hot = scene({ heatHigh: true, heat: 0.95 });
    expect(hot.heartbeat).toBeGreaterThanOrEqual(70);
    expect(hot.tunnel).toBeLessThan(createScene().tunnel);
  });

  it('dims the carried-ember hiss as the ember fades', () => {
    expect(scene({ carrying: false }).carried).toBe(0);
    expect(scene({ carrying: true, emberLife: 1 }).carried).toBeLessThan(scene({ carrying: true, emberLife: 12 }).carried);
  });

  it('triggers footsteps twice per gait cycle while running on the ground', () => {
    const f = new Footsteps();
    let back = 0;
    let front = 0;
    for (let i = 0; i < 600; i++) {
      const s = f.update(8, true, 1 / 60);
      if (s === 1) back++;
      if (s === 2) front++;
    }
    expect(back).toBeGreaterThan(10);
    expect(Math.abs(back - front)).toBeLessThanOrEqual(1);
  });

  it('plays no footsteps in the air or standing still', () => {
    const f = new Footsteps();
    let n = 0;
    for (let i = 0; i < 120; i++) n += f.update(8, false, 1 / 60) + f.update(0, true, 1 / 60);
    expect(n).toBe(0);
  });

  it('makes footsteps quieter at a walk than at a sprint', () => {
    expect(stepDb(1)).toBeLessThan(stepDb(12));
    expect(stepDb(20)).toBeLessThanOrEqual(2);
  });

  it('plays the water landing on water and the hard landing for a hard tier', () => {
    expect(sounds({ type: 'land', impact: 8, i: 0.5, tier: 'medium', surface: 'water', slope: 0, slopeBoost: false })[0]?.id).toBe('landWater');
    expect(sounds({ type: 'land', impact: 12, i: 0.9, tier: 'hard', surface: 'grass', slope: 0, slopeBoost: false })[0]?.id).toBe('landHard');
  });

  it('staggers one plop per sheltering rabbit (up to four) before the shelter chord', () => {
    const s = sounds({ type: 'sheltered', refugeId: 0, n: 3, x: 110 });
    expect(s.map((x) => x.id)).toEqual(['plop', 'plop', 'plop', 'shelterChord']);
    expect(s[3]?.delay).toBeGreaterThan(s[2]?.delay ?? 0);
  });

  it('scrapes stone when animals step onto a rock clearing, hisses on a burnt meadow and stays silent on a stream', () => {
    expect(sounds({ type: 'refugeEntered', refugeId: 1, kind: 'rock', x: 110 }).map((x) => x.id)).toEqual(['stoneScrape']);
    expect(sounds({ type: 'refugeEntered', refugeId: 2, kind: 'meadow', x: 110 }).map((x) => x.id)).toEqual(['smoulderHiss']);
    expect(sounds({ type: 'refugeEntered', refugeId: 0, kind: 'stream', x: 110 })).toHaveLength(0);
  });

  it('hisses at the meadow centre when a backburned span qualifies', () => {
    expect(sounds({ type: 'meadowQualified', refugeId: 100000, x: 130 })[0]).toMatchObject({ id: 'smoulderHiss', x: 130 });
  });

  it('skips spot-fire sizzles more than 40 m away', () => {
    expect(sounds({ type: 'spotFire', toX: 160 })).toHaveLength(0);
    expect(sounds({ type: 'spotFire', toX: 120 })[0]?.id).toBe('spotFire');
  });

  it("plays the firebreak swell at the strip and the fire-stopped sound only for the player's firebreak", () => {
    expect(sounds({ type: 'firebreak', x0: 80, x1: 84 })[0]).toMatchObject({ id: 'firebreak', x: 82 });
    expect(sounds({ type: 'fireStopped', x0: 80, x1: 90, firebreak: true, first: true, saved: true })[0]).toMatchObject({
      id: 'fireStopped',
      params: { protected: true },
    });
    expect(sounds({ type: 'fireStopped', x0: 80, x1: 90, firebreak: false, first: false, saved: false })).toHaveLength(0);
  });
});

describe('M4 wind swell', () => {
  it('swells the wind bed through a gust warning and quietens it for a lull', () => {
    const calm = scene({}).wind;
    const early = windSwell({ kind: 'gust', phase: 'warning', t: 0.5 });
    const late = windSwell({ kind: 'gust', phase: 'warning', t: 3.5 });
    expect(late).toBeGreaterThan(early);
    expect(scene({ windSwell: windSwell({ kind: 'gust', phase: 'active', t: 1 }) }).wind).toBeGreaterThan(calm * 2);
    expect(scene({ windSwell: windSwell({ kind: 'lull', phase: 'active', t: 1 }) }).wind).toBeLessThan(calm / 2);
    expect(windSwell(null)).toBe(0);
  });
});

describe('M4 follower sounds', () => {
  const play = (c: FeelCue, foxX = 0): Stinger[] => {
    const out: Stinger[] = [];
    stingersFor(c, foxX, out);
    return out;
  };

  it('plays a positional owlet chirp that softens with distance', () => {
    const near = play({ type: 'animalCall', id: 1, x: 5, species: 'owlet' });
    const far = play({ type: 'animalCall', id: 1, x: 50, species: 'owlet' });
    expect(near.map((s) => [s.id, s.x])).toEqual([['owletChirp', 5]]);
    expect(far[0]?.params.db ?? 0).toBeLessThan(near[0]?.params.db ?? 0);
  });

  it('peeps softly for a third owlet but keeps the line-full chime for a full line', () => {
    expect(play({ type: 'lineFull', species: 'owlet', cap: 'species' }).map((s) => s.id)).toEqual(['owletFull']);
    expect(play({ type: 'lineFull', species: 'owlet', cap: 'line' }).map((s) => s.id)).toEqual(['lineFull']);
    expect(play({ type: 'lineFull', species: 'deer', cap: 'species' }).map((s) => s.id)).toEqual(['lineFull']);
  });

  it('plays soft wingbeats where a parent fetches an owlet', () => {
    expect(play({ type: 'parentSwoop', x: 12 }).map((s) => [s.id, s.x])).toEqual([['swoop', 12]]);
  });
});

describe('S2 follower foley', () => {
  function run(kind: FollowerStepIn['kind'], trampled = false): FollowerStepOut[] {
    const steps = new FollowerSteps();
    const out: FollowerStepOut[] = [];
    const all: FollowerStepOut[] = [];
    let x = 10;
    for (let i = 0; i < 120; i++) {
      x += 6 / 60;
      steps.update([{ id: 1, kind, x, vx: 6, moving: true, trampled }], x, 1 / 60, out);
      all.push(...out);
    }
    return all;
  }

  it('gives rabbits a soft thump and deer a hoof click', () => {
    expect(new Set(run('rabbit').map((o) => o.id))).toEqual(new Set(['stepThump']));
    expect(new Set(run('deer').map((o) => o.id))).toEqual(new Set(['stepHoof']));
  });

  it('keeps owlets silent', () => {
    expect(run('owlet')).toHaveLength(0);
  });

  it('rustles when a deer pushes through trampled brush, throttled', () => {
    const n = run('deer', true).filter((o) => o.id === 'trample').length;
    expect(n).toBeGreaterThan(2);
    expect(n).toBeLessThanOrEqual(Math.ceil(2 / 0.35) + 1);
  });

  it('voices only the nearest followers and never restarts one voice inside the minimum gap', () => {
    const steps = new FollowerSteps();
    const out: FollowerStepOut[] = [];
    const herd: FollowerStepIn[] = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, kind: 'rabbit', x: 10 - i, vx: 6, moving: true, trampled: false }));
    const at: number[] = [];
    const xs = new Set<number>();
    for (let f = 0; f < 600; f++) {
      for (const a of herd) a.x += 6 / 60;
      steps.update(herd, herd[0]?.x ?? 0, 1 / 60, out);
      for (const o of out) {
        at.push(f / 60);
        xs.add(Math.round((herd[0]?.x ?? 0) - o.x));
      }
    }
    expect(at.length).toBeGreaterThan(10);
    for (let i = 1; i < at.length; i++) expect((at[i] ?? 0) - (at[i - 1] ?? 0)).toBeGreaterThanOrEqual(FOLLOWER_FOLEY.gapS - 1e-9);
    expect(Math.max(...xs)).toBeLessThan(FOLLOWER_FOLEY.voiced);
  });
});

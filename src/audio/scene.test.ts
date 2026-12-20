import { AUDIO } from '../config';
import type { FeelCue } from '../game/feel';
import { createScene, fireNearness, Footsteps, SCENE, stepDb, stingersFor, updateScene, worldPan, type SceneInput, type Stinger } from './scene';

const base: SceneInput = {
  foxX: 100,
  foxVx: 8,
  grounded: true,
  inWater: false,
  surface: 'grass',
  fireGap: 30,
  exposure: 0,
  wind: 2.5,
  waterX: null,
  carrying: false,
  emberLife: 0,
  heatHigh: false,
  heat: 0,
  speed: 0,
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
    expect(worldPan(100 + SCENE.VIEW_M * (0.5 - SCENE.FOX_SX), 100)).toBeCloseTo(0);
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

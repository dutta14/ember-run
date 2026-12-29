import { PINE_FIRE } from '../../biomes/pine/fire';
import { describe, expect, it } from 'vitest';
import { FIRE_ART } from '../../config/look/fire';
import { LAYER } from '../../config/rules/engine';
import { FireGrid } from '../../sim/fire';
import { createRng } from '../../kernel/rng';
import { flatTerrain } from '../../sim/testHelpers';
import { FlameFront, creepRampS, fadeStep, frontSpan, growRampS, preheatK, rampProgress, smoothNoise1, spotRamp, tailK } from './flameFront';

const F = FIRE_ART.FLAME.front;

describe('flame front ramps (M3.5 owner item 5: continuous front)', () => {
  it('ties the creep to the neighbour ignition interval, clamped', () => {
    expect(creepRampS(0.3)).toBeCloseTo(0.3);
    expect(creepRampS(0.01)).toBe(F.creepMin);
    expect(creepRampS(5)).toBe(F.creepMax);
    expect(creepRampS(null)).toBe(F.growMin);
  });

  it('keeps the height ramp within 0.4–0.8 s', () => {
    expect(growRampS(0.12)).toBe(0.4);
    expect(growRampS(0.6)).toBeCloseTo(0.6);
    expect(growRampS(2)).toBe(0.8);
  });

  it('advances progress linearly and clamps to 0..1', () => {
    expect(rampProgress(1, 2, 0.5)).toBe(0);
    expect(rampProgress(2.25, 2, 0.5)).toBeCloseTo(0.5);
    expect(rampProgress(9, 2, 0.5)).toBe(1);
  });

  it('grows the burning span from the side touching the burning neighbour', () => {
    const s: [number, number] = [0, 0];
    expect(frontSpan(0.25, -1, s)).toEqual([0, 0.25]);
    expect(frontSpan(0.25, 1, s)).toEqual([0.75, 1]);
    expect(frontSpan(0.5, 0, s)).toEqual([0.25, 0.75]);
    expect(frontSpan(0, 2, s)).toEqual([0, 1]);
  });

  it('shrinks flames over the last fuel and releases them gradually after burn-out', () => {
    expect(tailK(1)).toBe(1);
    expect(tailK(0)).toBeCloseTo(0.3);
    expect(tailK(F.tailFuel * 0.5)).toBeGreaterThan(0.3);
    expect(tailK(F.tailFuel * 0.5)).toBeLessThan(1);
    let v = 1;
    const dt = 1 / 60;
    let frames = 0;
    while (v > 0) {
      const next = fadeStep(v, false, dt);
      expect(v - next).toBeLessThanOrEqual(dt / F.fadeOut + 1e-9);
      v = next;
      frames++;
    }
    expect(frames).toBeGreaterThanOrEqual(Math.floor(F.fadeOut / dt));
    expect(fadeStep(0.2, true, dt)).toBe(1);
  });

  it('starts the pre-ignition glow only above the preheat ratio', () => {
    expect(preheatK(F.preheat * 0.5)).toBe(0);
    expect(preheatK(1)).toBe(1);
  });

  it('drives jitter with continuous noise, not per-step re-rolls', () => {
    let maxStep = 0;
    let prev = smoothNoise1(0, 3);
    for (let i = 1; i <= 2000; i++) {
      const v = smoothNoise1(i * 0.01, 3);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      maxStep = Math.max(maxStep, Math.abs(v - prev));
      prev = v;
    }
    expect(maxStep).toBeLessThan(0.02);
  });
});

describe('spot fires grow in (M3.7)', () => {
  const S = FIRE_ART.SPOT;
  it('starts small, flares briefly, then ramps up to full instead of popping in', () => {
    expect(spotRamp(0, false)).toBe(0);
    expect(spotRamp(S.flareS, false)).toBeCloseTo(S.flare, 5);
    expect(spotRamp(S.flareS + S.dipS, false)).toBeCloseTo(S.dip, 5);
    expect(spotRamp(S.flareS + S.dipS + S.rampS / 2, false)).toBeLessThan(0.9);
    expect(spotRamp(S.flareS + S.dipS + S.rampS, false)).toBeCloseTo(1, 5);
  });

  it('never flares under reduced flash: presence only rises', () => {
    let prev = 0;
    for (let t = 0; t <= 3; t += 1 / 60) {
      const v = spotRamp(t, true);
      expect(v).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = v;
    }
    expect(prev).toBeCloseTo(1, 5);
  });

  it('applies the ramp to a cell that ignites with no burning neighbour, and not to creeping cells', () => {
    const fire = new FireGrid(flatTerrain(1, 400, 0.45), PINE_FIRE);
    fire.setWindow(-60, 380);
    const front = new FlameFront();
    front.update(fire, 0, 0, 1 / 60);
    fire.ignite(100, LAYER.GROUND);
    front.update(fire, 0.1, 0, 1 / 60);
    const k = front.idx(fire, 100, LAYER.GROUND);
    expect(front.spot[k]).toBe(1);
    expect(front.growth(k)).toBeLessThan(S.flare + 0.01);
    fire.ignite(101, LAYER.GROUND);
    front.update(fire, 0.2, 0, 1 / 60);
    expect(front.spot[front.idx(fire, 101, LAYER.GROUND)]).toBe(0);
  });
});

describe('FlameFront over a real spreading fire', () => {
  it('moves the leading edge ≤ 0.1 m per 60 Hz frame while the sim ignites whole cells', () => {
    const fire = new FireGrid(flatTerrain(1, 400, 0.45), PINE_FIRE);
    fire.setWindow(-60, 380);
    fire.ignite(40, LAYER.GROUND);
    const front = new FlameFront();
    const rng = createRng(1);
    const dt = 1 / 60;
    let prev: number | null = null;
    let maxDx = 0;
    let t = 0;
    let lead0: number | null = null;
    let lag = 0;
    for (let i = 0; i < 60 * 12; i++) {
      fire.step(dt, 1, 1, rng, 0);
      t += dt;
      front.update(fire, t, 0, dt);
      const lead = front.leadX;
      // Measure from 3 s: the M4.9 wind-1 fire (3.35 m/s) needs about 3 s to settle into its ignition cadence.
      if (i === 60 * 3) lead0 = lead;
      if (i > 60 * 3 && prev !== null && lead !== null) {
        maxDx = Math.max(maxDx, lead - prev);
        lag = Math.max(lag, fire.frontX + 1 - lead);
      }
      prev = lead;
    }
    const speed = ((prev ?? 0) - (lead0 ?? 0)) / 9;
    expect(speed).toBeGreaterThan(0.5);
    expect(speed).toBeLessThanOrEqual(6);
    expect(maxDx).toBeLessThanOrEqual(0.1);
    // The visual edge never trails the sim's newest burning cell by much more than that cell.
    expect(lag).toBeLessThanOrEqual(1.5);
  });

  it("keeps every burning cell's ramp and presence when the fire grid grows mid-burn", () => {
    const terrain = flatTerrain(1, 120, 0.45);
    const fire = new FireGrid(terrain, PINE_FIRE);
    fire.setWindow(-60, 110);
    fire.ignite(40, LAYER.GROUND);
    const front = new FlameFront();
    const rng = createRng(1);
    const dt = 1 / 60;
    let t = 0;
    for (let i = 0; i < 60 * 3; i++) {
      fire.step(dt, 1, 1, rng, 0);
      t += dt;
      front.update(fire, t, 0, dt);
    }
    const cap0 = front.ignT.length;
    const snap = { ignT: front.ignT.slice(), start: front.start.slice(), creep: front.creep.slice(), grow: front.grow.slice(), vis: front.vis.slice(), side: front.side.slice() };
    const lead0 = front.leadX;
    expect(snap.vis.some((v) => v > 0)).toBe(true);
    // A new terrain chunk: the same grid appends columns.
    terrain.ensure(2400);
    fire.sync();
    front.update(fire, t, 0, 0);
    expect(front.ignT.length).toBeGreaterThan(cap0);
    for (const key of ['ignT', 'start', 'creep', 'grow', 'vis', 'side'] as const) {
      expect(Array.from(front[key].subarray(0, cap0))).toEqual(Array.from(snap[key]));
    }
    expect(front.leadX).toBe(lead0);
  });
});

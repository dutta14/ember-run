import type { BodyInput } from '../../kernel/body';
import type { BaseEvent } from '../../kernel/events';
import { Autopilot } from './autopilot';
import { Nightfall } from './night';
import { BASKET } from './tuning';
import { ForagerWorld, IDLE, type ForagerEvent } from './world';

const DT = 1 / 60;
const RUN_AND_JUMP: BodyInput = { ...IDLE, right: true, jumpHeld: true, jumpPressed: true };

/** Run the seeded autopilot until the run ends (or `cap` steps), keeping every event. */
function autopilotRun(seed: number, cap = 20_000): { w: ForagerWorld; events: ForagerEvent[] } {
  const w = new ForagerWorld(seed);
  const pilot = new Autopilot(seed);
  const events: ForagerEvent[] = [];
  while (!w.over && w.steps < cap) {
    w.step(pilot.next(w), DT);
    events.push(...w.events);
    w.events.length = 0;
  }
  return { w, events };
}

function fnv(h: number, s: string): number {
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

/** FNV-1a over the body, basket, score, night and camps every 60 steps, and over every event as it happens. */
function traceHash(seed: number): string {
  const w = new ForagerWorld(seed);
  const pilot = new Autopilot(seed);
  let h = 0x811c9dc5;
  while (!w.over) {
    w.step(pilot.next(w), DT);
    for (const e of w.events) h = fnv(h, `${w.steps}|${JSON.stringify(e)};`);
    w.events.length = 0;
    if (w.steps % 60 === 0 || w.over) {
      const { x, y, vx, vy, stamina } = w.body;
      h = fnv(h, `${w.steps}|${x},${y},${vx},${vy},${stamina}|${w.hand.carried}|${w.score}|${w.chill}`);
      h = fnv(h, `${w.night.front()}`);
      h = fnv(h, w.camps.map((c) => c.outcome[0]).join(''));
    }
  }
  return h.toString(16).padStart(8, '0');
}

/** Put the body at x on the ground, standing still. */
function placeAt(w: ForagerWorld, x: number): void {
  Object.assign(w.body, { x, prevX: x, y: w.ground.heightAt(x), vx: 0, vy: 0, grounded: true });
}

describe('forager (M9.5 proof game)', () => {
  it('declares its events over the kernel BaseEvent', () => {
    expectTypeOf<ForagerEvent>().toExtend<BaseEvent>();
  });

  it('gathers: the seeded autopilot fills the basket from a bush within 600 steps', () => {
    const w = new ForagerWorld(1);
    const pilot = new Autopilot(1);
    while (w.hand.carried === null && w.steps < 600) w.step(pilot.next(w), DT);
    expect(w.hand.carried).toBeGreaterThanOrEqual(BASKET.MIN);
    expect(w.events).toContainEqual({ type: 'picked', berries: w.hand.carried });
    expect(w.bushes.some((b) => b.berries === 0)).toBe(true);
  });

  it('carrying slows: a full basket covers less ground and jumps no higher, from the same state and input', () => {
    const empty = new ForagerWorld(5);
    const full = new ForagerWorld(5);
    full.hand.carried = BASKET.MAX;
    const y0 = empty.body.y;
    let apexEmpty = y0;
    let apexFull = y0;
    for (let i = 0; i < 120; i++) {
      empty.step(RUN_AND_JUMP, DT);
      full.step(RUN_AND_JUMP, DT);
      if (i < 40) {
        apexEmpty = Math.max(apexEmpty, empty.body.y);
        apexFull = Math.max(apexFull, full.body.y);
      }
    }
    expect(full.load.speed).toBeLessThan(1);
    expect(empty.load).toEqual({ speed: 1, jump: 1 });
    expect(full.body.x).toBeLessThan(empty.body.x);
    expect(apexFull).toBeLessThan(apexEmpty);
    expect(full.hand.carried).toBe(BASKET.MAX);
  });

  it('delivers for points: a basket inside a pending camp empties into it', () => {
    const w = new ForagerWorld(1);
    const camp = w.camps[0]!;
    w.hand.carried = 4;
    placeAt(w, camp.x0 + 1);
    w.step(IDLE, DT);
    expect(w.hand.carried).toBeNull();
    expect(w.score).toBe(4 * BASKET.POINTS);
    expect(camp.outcome).toBe('delivered');
    expect(w.events).toContainEqual({ type: 'delivered', berries: 4, points: 4 * BASKET.POINTS });
  });

  it('keeps the basket when it is carried outside every camp', () => {
    const w = new ForagerWorld(1);
    w.hand.carried = 3;
    placeAt(w, w.camps[0]!.x0 - 10);
    w.step(IDLE, DT);
    expect(w.hand.carried).toBe(3);
    expect(w.score).toBe(0);
    expect(w.camps.every((c) => c.outcome === 'pending')).toBe(true);
  });

  it('fails a camp the night reaches first, keeps the basket there and never delivers it afterwards', () => {
    const w = new ForagerWorld(1);
    const camp = w.camps[0]!;
    while (!w.night.activeInRange(camp.x0, camp.x1)) w.night.step(DT);
    w.hand.carried = 3;
    placeAt(w, camp.x0 + 1);
    w.step(IDLE, DT);
    expect(camp.outcome).toBe('failed');
    expect(w.events).toContainEqual({ type: 'campLost', x0: camp.x0 });
    placeAt(w, camp.x0 + 1);
    w.step(IDLE, DT);
    expect(camp.outcome).toBe('failed');
    expect(w.hand.carried).toBe(3);
    expect(w.score).toBe(0);
  });

  it('nightfall advances left to right, faster as it goes, and reads as a Hazard', () => {
    const night = new Nightfall();
    expect(night.front()).toBeNull();
    expect(night.activeInRange(0, 1000)).toBe(false);
    const fronts: number[] = [];
    for (let s = 1; s <= 60 * 40; s++) {
      night.step(DT);
      if (s >= 60 * 20 && s % (60 * 10) === 0) fronts.push(night.front() ?? -1);
    }
    const [a, b, c] = fronts as [number, number, number];
    expect(a).toBeGreaterThan(0);
    expect(c - b).toBeGreaterThan(b - a);
    expect(night.activeAt(c)).toBe(true);
    expect(night.activeAt(c + 1)).toBe(false);
    expect(night.activeAt(-1)).toBe(false);
    expect(night.intensityAt(c - 5)).toBe(1);
    expect(night.exposureAt(c + 3, 6, 0)).toBeGreaterThan(0);
    expect(night.exposureAt(c + 3, 6, 0)).toBeLessThan(1);
    expect(night.activeInRange(c + 1, c - 1)).toBe(false);
    expect(night.activeInRange(-10, 0)).toBe(true);
  });

  it('loses to nightfall: with no input the run ends in the dark within 4,000 steps', () => {
    const w = new ForagerWorld(1);
    while (!w.over && w.steps < 4000) w.step(IDLE, DT);
    expect(w.over).toBe(true);
    expect(w.events.at(-1)).toEqual({ type: 'runOver' });
    expect(w.score).toBe(0);
  });

  it('the seeded autopilot gathers, delivers and still loses to the night at a pinned step', () => {
    const { w, events } = autopilotRun(1);
    expect(w.over).toBe(true);
    expect(w.steps).toBe(3322);
    expect(w.score).toBe(120);
    expect(events.filter((e) => e.type === 'delivered')).toHaveLength(3);
    expect(events.at(-1)).toEqual({ type: 'runOver' });
  });

  it('is deterministic: the same seed and inputs give the pinned trace hash; another seed differs', () => {
    expect(traceHash(1)).toBe(traceHash(1));
    expect(traceHash(1)).toBe('cf70afcf');
    expect(traceHash(2)).not.toBe(traceHash(1));
  });
});

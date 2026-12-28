import { afterEach, describe, expect, it, vi } from 'vitest';
import { NO_INPUT } from '../sim/types';
import { World } from '../sim/world';
import { createAppStore } from '../ui/store';
import { FrameClock } from './frameClock';

function setup(): { clock: FrameClock; world: World } {
  const store = createAppStore();
  store[1]('screen', 'playing');
  const world = new World({ seed: 1 });
  const clock = new FrameClock(store, false, {
    viewReady: () => true,
    world: () => world,
    sample: () => NO_INPUT,
    onStep: () => undefined,
    idle: () => undefined,
    frame: () => undefined,
  });
  return { clock, world };
}

describe('FrameClock probe', () => {
  afterEach(() => vi.restoreAllMocks());

  it('reads no clock while no probe is installed', () => {
    const { clock, world } = setup();
    const now = vi.spyOn(performance, 'now');
    clock.tick(1000);
    clock.tick(1050);
    expect(world.steps).toBe(3);
    expect(now).not.toHaveBeenCalled();
  });

  it('times each step, then reports the frame and whether it was drawn', () => {
    const { clock } = setup();
    const calls: unknown[] = [];
    clock.probe = { step: (ms) => calls.push(ms), frame: (ms, drawn) => calls.push([ms, drawn]) };
    let t = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (t += 2));
    clock.tick(1000);
    clock.tick(1040);
    clock.tick(1060, false);
    expect(calls).toEqual([[0, true], 2, 2, [40, true], 2, [20, false]]);
  });

  it('reports every fast-forward chunk as an undrawn frame, with each of its steps timed', () => {
    const { clock, world } = setup();
    const frames: [number, boolean][] = [];
    let steps = 0;
    clock.probe = { step: () => steps++, frame: (ms, drawn) => frames.push([ms, drawn]) };
    clock.tick(1000);
    const r = clock.advance(1, undefined);
    expect(r.steps).toBeGreaterThan(0);
    expect(steps).toBe(world.steps);
    expect(frames.length).toBeGreaterThan(1);
    expect(frames.slice(1).every(([ms, drawn]) => ms > 0 && !drawn)).toBe(true);
  });
});

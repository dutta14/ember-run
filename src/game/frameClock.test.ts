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
});

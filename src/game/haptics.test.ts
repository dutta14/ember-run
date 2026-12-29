import { HAPTICS } from '../config/ui/haptics';
import type { FeelCue } from './feel';
import { Haptics, type HapticsEnv } from './haptics';

function setup(patch: Partial<HapticsEnv> = {}): { h: Haptics; calls: (number | number[])[]; clock: { t: number } } {
  const calls: (number | number[])[] = [];
  const clock = { t: 1000 };
  const env: HapticsEnv = {
    vibrate: (p) => {
      calls.push(p);
      return true;
    },
    coarse: true,
    visible: () => true,
    now: () => clock.t,
    ...patch,
  };
  return { h: new Haptics(env), calls, clock };
}

const hardLand: FeelCue = { type: 'land', impact: 14, i: 0.9, tier: 'hard', surface: 'grass', slope: 0, slopeBoost: false };

describe('haptics', () => {
  it('vibrates the hard-landing pattern on a touch device while playing', () => {
    const { h, calls } = setup();
    h.cue(hardLand, true);
    expect(calls).toEqual([[...HAPTICS.LAND_HARD]]);
  });

  it('never vibrates with a fine primary pointer, even when the API exists', () => {
    const { h, calls } = setup({ coarse: false });
    h.cue(hardLand, true);
    expect(calls).toEqual([]);
    expect(h.supported).toBe(false);
  });

  it('does nothing when the Vibration API is missing', () => {
    const { h } = setup({ vibrate: null });
    expect(() => h.cue(hardLand, true)).not.toThrow();
    expect(h.supported).toBe(false);
  });

  it('stays silent when the setting is off, the tab is hidden or the game is not playing', () => {
    const off = setup();
    off.h.enabled = false;
    off.h.cue(hardLand, true);
    const hidden = setup({ visible: () => false });
    hidden.h.cue(hardLand, true);
    const paused = setup();
    paused.h.cue(hardLand, false);
    expect([...off.calls, ...hidden.calls, ...paused.calls]).toEqual([]);
  });

  it('ignores soft landings and landings in water', () => {
    const { h, calls } = setup();
    h.cue({ ...hardLand, tier: 'medium' }, true);
    h.cue({ ...hardLand, surface: 'water' }, true);
    expect(calls).toEqual([]);
  });

  it('drops a lower-priority pattern inside the minimum gap but lets the banked pattern replace it', () => {
    const { h, calls, clock } = setup();
    h.cue({ type: 'dash' }, true);
    clock.t += 50;
    h.cue({ type: 'emberPicked', source: 'fire' }, true);
    h.cue({ type: 'refugeBanked', refugeId: 0, protected: false, x: 0 }, true);
    expect(calls).toEqual([[...HAPTICS.DASH], [...HAPTICS.BANKED]]);
  });

  it('plays again once the minimum gap has passed', () => {
    const { h, calls, clock } = setup();
    h.cue({ type: 'dash' }, true);
    clock.t += HAPTICS.MIN_GAP_MS;
    h.cue({ type: 'dash' }, true);
    expect(calls).toHaveLength(2);
  });

  it('disables itself for the session when vibrate throws or refuses', () => {
    let n = 0;
    const { h } = setup({
      vibrate: () => {
        n++;
        throw new Error('blocked');
      },
    });
    h.cue(hardLand, true);
    h.cue({ type: 'refugeBanked', refugeId: 0, protected: false, x: 0 }, true);
    expect(n).toBe(1);
  });

  it('cancels any running pattern on stop', () => {
    const { h, calls } = setup();
    h.stop();
    expect(calls).toEqual([0]);
  });
});

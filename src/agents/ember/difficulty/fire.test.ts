import { FIRE } from '../../../config/rules/fire';
import { FOX } from '../../../config/rules/fox';
import { FireSampler, spreadOf } from './fire';
import { heatBin, HeatSampler } from './heat';
import { stepsAt } from './stage';

const PER_S = stepsAt(1);

/** Feeds steps 1..n: head at `front(step)`, fox 50 m ahead of it unless `fox` says otherwise. */
function feed(s: FireSampler, n: number, front: (step: number) => number, extra: (step: number) => { spots?: number; bands?: number; fox?: number } = () => ({})): void {
  let bands = 0;
  for (let step = 1; step <= n; step++) {
    const e = extra(step);
    bands += e.bands ?? 0;
    s.see(step, front(step), e.fox ?? front(step) + 50, e.spots ?? 0, bands);
  }
}

describe('FireSampler (PM criteria 16–19)', () => {
  it('measures spread per whole second, never counting second 0', () => {
    const s = new FireSampler();
    feed(s, 12 * PER_S, (step) => (step * 4) / PER_S);
    const f = s.finish()[0];
    expect(f?.spreadSeconds).toBe(11);
    expect(spreadOf(f!)).toBeCloseTo(4);
  });

  it('excludes a second with a spot fire, a rubber band, or an advance above ROS_CAP, and counts it as a jump', () => {
    const s = new FireSampler();
    const jumpAt = 3 * PER_S + 10;
    feed(
      s,
      15 * PER_S,
      (step) => (step * 4) / PER_S + (step >= 8 * PER_S + 1 ? FIRE.ROS_CAP : 0),
      (step) => ({ spots: step === jumpAt ? 1 : 0, bands: step === 5 * PER_S + 30 ? 1 : 0 }),
    );
    const f = s.finish()[0]!;
    expect(f.jumpSeconds).toBe(3);
    expect(f.spreadSeconds).toBe(11);
    expect(spreadOf(f)).toBeCloseTo(4);
    expect(f.spots).toBe(1);
    expect(f.rubberBands).toBe(1);
  });

  it('excludes and counts a second with no wild fire at either end, and leaves the gap undefined there', () => {
    const s = new FireSampler();
    feed(s, 12 * PER_S, (step) => (step > 4 * PER_S && step <= 5 * PER_S ? -Infinity : step / PER_S));
    const f = s.finish()[0]!;
    expect(f.noFireSeconds).toBe(2);
    expect(f.gapUndefinedSteps).toBe(PER_S);
    expect(f.spreadSeconds).toBe(9);
  });

  it('gives no spread below the minimum counted seconds', () => {
    const s = new FireSampler();
    feed(s, 5 * PER_S, (step) => step / PER_S);
    expect(spreadOf(s.finish()[0]!)).toBeNull();
  });

  it('takes chase from the stage’s first and last lived steps, and only over at least 10 s with the fox advancing', () => {
    const run = (seconds: number, foxSpeed: number): ReturnType<FireSampler['finish']>[number] => {
      const s = new FireSampler();
      feed(s, seconds * PER_S, (step) => (step * 6) / PER_S, (step) => ({ fox: 100 + (step * foxSpeed) / PER_S }));
      return s.finish()[0]!;
    };
    const ok = run(20, 8);
    expect(ok.chaseRatio).toBeCloseTo(0.75);
    expect(ok.chaseSpeed).toBeCloseTo(6);
    expect(run(9, 8).chaseRatio).toBeNull();
    expect(run(20, 0).chaseRatio).toBeNull();
  });

  it('reads the fire gap per step as a median and p10 per run', () => {
    const s = new FireSampler();
    for (let step = 1; step <= 10; step++) s.see(step, 0, step, 0, 0);
    const f = s.finish()[0]!;
    expect(f.gapMedian).toBe(5.5);
    expect(f.gapP10).toBeCloseTo(1.9);
  });

  it('files readings by stage, so a step at 60 s starts the second stage', () => {
    const s = new FireSampler();
    feed(s, stepsAt(60), (step) => step / PER_S, (step) => ({ spots: step === stepsAt(60) ? 1 : 0 }));
    const [a, b] = s.finish();
    expect(a?.spots).toBe(0);
    expect(b?.spots).toBe(1);
  });
});

describe('HeatSampler (PM criterion 20)', () => {
  it('pools sums, steps and warnings per stage and bins readings to 0.001', () => {
    const h = new HeatSampler();
    h.see(1, 0.1004);
    h.see(2, FOX.HEAT_WARN);
    h.see(stepsAt(60), 0.5);
    const [a, b] = h.finish();
    expect(a).toEqual({ sum: 0.1004 + FOX.HEAT_WARN, steps: 2, warn: 1, hist: [[heatBin(0.1), 1], [heatBin(FOX.HEAT_WARN), 1]] });
    expect(b?.steps).toBe(1);
    expect(b?.warn).toBe(0);
  });
});

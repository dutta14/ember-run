import { describe, expect, it } from 'vitest';
import { budgetText } from './budgetView';
import { FrameBudget } from './frameBudget';

const HIGH = { kind: '3d', tier: 'high', drawCalls: 54, triangles: 171_000, particles: 120, lights: 4 } as const;

function frames(b: FrameBudget, times: readonly number[]): void {
  for (const ms of times) b.frame(ms, true);
}

describe('FrameBudget', () => {
  it('reports frame p50 and p95 over the last 120 frames only', () => {
    const b = new FrameBudget();
    frames(b, Array.from({ length: 50 }, () => 500));
    frames(b, Array.from({ length: 120 }, (_, i) => i + 1));
    expect(b.read(null).frame).toMatchObject({ p50: 61, p95: 115, target: 16.7, state: 'over' });
  });

  it('keeps a frame that hit its vsync ok on a whole-ms clock, and calls missed ones over', () => {
    const hit = new FrameBudget();
    frames(hit, [16, 17, 17, 16, 17]);
    expect(hit.read(null).frame.state).toBe('ok');
    const missed = new FrameBudget();
    frames(missed, [17, 17, 33, 33]);
    expect(missed.read(null).frame.state).toBe('over');
  });

  it('sums the sim steps of a frame, and ignores frames that did not step or draw through the renderer', () => {
    const b = new FrameBudget();
    b.step(1);
    b.step(2);
    b.render(4);
    b.frame(33, true);
    b.frame(16, true);
    const r = b.read(null);
    expect(r.sim).toEqual({ p50: 3, p95: 3, target: null, state: 'no-target' });
    expect(r.render).toMatchObject({ p50: 4, p95: 4 });
  });

  it('leaves out fast-forwarded frames, the frame after them, and the zero-length frame after a clock restart', () => {
    const b = new FrameBudget();
    b.step(50);
    b.frame(250, false);
    b.step(9);
    b.frame(900, true);
    b.frame(0, true);
    expect(b.read(null)).toMatchObject({ frame: { p50: null, state: 'no-target' }, sim: { p50: null } });
    b.step(1);
    b.frame(16, true);
    expect(b.read(null)).toMatchObject({ frame: { p95: 16, state: 'ok' }, sim: { p95: 1 } });
  });

  it('compares counts with the target of the drawn tier: at it is ok, past it is over', () => {
    const b = new FrameBudget();
    const target = b.read(HIGH).drawCalls.target;
    if (target === null) throw new Error('High has a draw-call target');
    expect(b.read({ ...HIGH, drawCalls: target }).drawCalls.state).toBe('ok');
    expect(b.read({ ...HIGH, drawCalls: target + 1 }).drawCalls.state).toBe('over');
    expect(b.read({ ...HIGH, tier: 'low' }).drawCalls.state).toBe('over');
  });

  it('shows a count nobody has measured without a target', () => {
    expect(new FrameBudget().read(HIGH).lights).toEqual({ value: 4, target: null, state: 'no-target' });
  });
});

describe('budgetText', () => {
  it('lists every field with its target and state on a 3D tier', () => {
    const b = new FrameBudget();
    b.step(0.31);
    b.render(2.26);
    b.frame(40, true);
    expect(budgetText(b.read(HIGH), HIGH).split('\n')).toEqual([
      'budget high (provisional,',
      'M12 replaces)',
      'ms       p50    p95  target',
      'frame   40.0   40.0    16.7  OVER',
      'sim      0.3    0.3       -',
      'render   2.3    2.3       -',
      'draws            54      84  ok',
      'tris         171.0k  285.6k  ok',
      'parts           120       -',
      'lights            4       -',
    ]);
  });

  it('marks what the 2D view does not report as n/a', () => {
    const info = { kind: '2d', particles: 7 } as const;
    const text = budgetText(new FrameBudget().read(info), info);
    expect(text).toMatch(/^budget 2d /);
    expect(text).toMatch(/draws +n\/a +-\ntris +n\/a +-\nparts +7 +-\nlights +n\/a +-$/);
  });
});

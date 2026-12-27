import { describe, expect, it } from 'vitest';
import { RIGHT } from './testHelpers';
import { World } from './world';

describe('World systems', () => {
  it('runs the step as this exact system list (M9.5 §3.3)', () => {
    expect(new World({ seed: 1 }).systems.map((s) => s.id)).toEqual([
      'terrain',
      'fireSync',
      'refugeSync',
      'move',
      'pressure',
      'weather',
      'fire',
      'smoke',
      'exposure',
      'embers',
      'meadows',
      'commit',
      'followers',
      'trample',
      'owlets',
      'refuges',
      'escapes',
      'director',
      'tally',
      'objectives',
    ]);
  });

  it('keeps one system list and one ctx for the whole run, with the latest input assigned', () => {
    const w = new World({ seed: 7 });
    const { systems, ctx } = w;
    for (let i = 0; i < 1000 && !w.over; i++) w.step(RIGHT);
    expect(w.systems).toBe(systems);
    expect(w.ctx).toBe(ctx);
    expect(ctx.w).toBe(w);
    expect(ctx.input).toBe(RIGHT);
  });
});

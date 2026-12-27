import { describe, expect, it } from 'vitest';
import { inZone, stepZones, type DropZone, type ZoneOutcome, type ZoneRule } from './zone';

interface Camp extends DropZone {
  readonly id: number;
  next: ZoneOutcome;
}

const camp = (id: number, next: ZoneOutcome): Camp => ({ id, x0: id * 10, x1: id * 10 + 4, next });

function recorder(): { rule: ZoneRule<Camp, string[]>; log: string[] } {
  const log: string[] = [];
  const rule: ZoneRule<Camp, string[]> = {
    resolve: (z, ctx, dt) => {
      ctx.push(`resolve ${z.id} ${dt}`);
      return z.next;
    },
    settle: (z, outcome, ctx) => void ctx.push(`settle ${z.id} ${outcome}`),
  };
  return { rule, log };
}

describe('DropZone', () => {
  it('spans [x0, x1): x0 inside, x1 outside', () => {
    const z: DropZone = { x0: 3, x1: 6 };
    expect([2.999, 3, 5.999, 6].map((x) => inZone(z, x))).toEqual([false, true, true, false]);
  });
});

describe('stepZones', () => {
  it('resolves each zone once in array order and settles only the outcomes that are not pending', () => {
    const { rule, log } = recorder();
    stepZones([camp(1, 'pending'), camp(2, 'delivered'), camp(3, 'failed')], rule, log, 0.5);
    expect(log).toEqual(['resolve 1 0.5', 'resolve 2 0.5', 'settle 2 delivered', 'resolve 3 0.5', 'settle 3 failed']);
  });

  it('is a no-op for an empty zone list', () => {
    const { rule, log } = recorder();
    stepZones([], rule, log, 0.5);
    expect(log).toEqual([]);
  });
});

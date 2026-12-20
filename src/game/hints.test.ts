import { describe, expect, it, vi } from 'vitest';
import { t } from '../copy';
import { Hints, type HintContext } from './hints';

const ctx = (patch: Partial<HintContext> = {}): HintContext => ({
  runTime: 1,
  mode: 'kbd',
  jumped: false,
  dashed: false,
  following: 0,
  idleRabbitAhead: null,
  driftAhead: null,
  emberInReach: false,
  carrying: false,
  refugeAhead: null,
  sheltering: false,
  followerInDanger: false,
  bankedThisRun: false,
  ...patch,
});

describe('Hints', () => {
  it('shows the jump hint in the current input mode wording', () => {
    const h = new Hints(new Set(), () => {});
    expect(h.update(ctx({ mode: 'touch' }), 0)?.text).toBe(t('hint.jump.touch'));
  });

  it('hides a hint as soon as its action is done and never shows it again', () => {
    const onShown = vi.fn();
    const h = new Hints(new Set(), onShown);
    h.update(ctx(), 0);
    expect(h.update(ctx({ jumped: true }), 100)).toBeNull();
    expect(onShown).toHaveBeenCalledTimes(1);
  });

  it('skips hints already seen on earlier visits', () => {
    const h = new Hints(new Set(['jump']), () => {});
    expect(h.update(ctx(), 0)).toBeNull();
  });

  it('expires a hint after its display time', () => {
    const h = new Hints(new Set(), () => {});
    h.update(ctx(), 0);
    expect(h.update(ctx(), 10_000)).toBeNull();
  });

  it("says the fire won't stop once a refuge has banked and the fox has moved on", () => {
    const h = new Hints(new Set(['jump']), () => {});
    expect(h.update(ctx({ bankedThisRun: true, runTime: 0.1 }), 0)?.text).toBe(t('hint.fireEndless'));
  });
});
